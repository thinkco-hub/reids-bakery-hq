import { describe, expect, it } from "vitest";
import { addDaysISO, todayISO } from "./dates";
import {
  buildOrderEdit,
  getOrderShortfalls,
  isOrderEditUnchanged,
  isValidOrderItemQty,
  isValidDeliveryDate,
  validateOrderEdit,
} from "./orders";
import type { EditOrderInput, MenuItemStock, Order } from "../types/domain";

const order = (overrides: Partial<Order> = {}): Order => ({
  id: "#2000",
  clientId: null,
  customerName: "Ana Reyes",
  customerContact: "09171234567",
  items: [{ menuItemId: "p1", name: "Butter Croissant", qty: 1, unitPrice: 120 }],
  requestedDate: "2026-11-01",
  status: "Pending",
  notes: "",
  deliveryDate: null,
  assignedTo: null,
  createdAt: "2026-11-01",
  deliveredAt: null,
  paymentMethod: null,
  amountPaid: 0,
  ...overrides,
});

const draftOf = (current: Order, overrides: Partial<EditOrderInput> = {}): EditOrderInput => ({
  customerName: current.customerName ?? "",
  customerContact: current.customerContact ?? "",
  items: current.items.map((line) => ({ ...line })),
  ...overrides,
});

const editInput = (overrides: Partial<EditOrderInput> = {}): EditOrderInput => ({
  customerName: "Ana R.",
  customerContact: "09171234567",
  items: [{ menuItemId: "p1", name: "Butter Croissant", qty: 2, unitPrice: 120 }],
  ...overrides,
});

const trackedStock: MenuItemStock[] = [
  { id: "B-101", name: "Butter Croissants", qty: 10, target: 20, shelfLife: "24 Hours", type: "Menu Item", price: 120 },
  { id: "M-201", name: "Blueberry Muffins", qty: 4, target: 10, shelfLife: "36 Hours", type: "Menu Item", price: 95 },
];

describe("isValidDeliveryDate", () => {
  const clock = new Date(2026, 9, 23, 10);
  const today = todayISO(clock);

  it("accepts a date after the clock's day", () => {
    expect(isValidDeliveryDate(addDaysISO(today, 1), clock)).toBe(true);
  });

  it("refuses today and earlier dates", () => {
    expect(isValidDeliveryDate(today, clock)).toBe(false);
    expect(isValidDeliveryDate(addDaysISO(today, -1), clock)).toBe(false);
  });

  it("refuses an empty value", () => {
    expect(isValidDeliveryDate("", clock)).toBe(false);
  });
});

describe("isValidOrderItemQty", () => {
  it.each([
    { qty: 1, valid: true },
    { qty: 2, valid: true },
    { qty: 1.5, valid: false },
    { qty: 0, valid: false },
    { qty: -1, valid: false },
    { qty: Number.NaN, valid: false },
  ])("evaluates qty $qty to $valid", ({ qty, valid }) => {
    expect(isValidOrderItemQty(qty)).toBe(valid);
  });
});

describe("validateOrderEdit", () => {
  it("accepts a changed walk-in edit with a name, a full contact and whole-number lines", () => {
    expect(validateOrderEdit(order(), editInput())).toEqual({ ok: true });
  });

  it("refuses a delivered order", () => {
    expect(validateOrderEdit(order({ status: "Delivered" }), editInput())).toEqual({
      ok: false,
      reason: "Delivered orders can no longer be edited",
    });
  });

  it("refuses a blank name or an incomplete contact on a walk-in", () => {
    expect(validateOrderEdit(order(), editInput({ customerName: "  " })).ok).toBe(false);
    expect(validateOrderEdit(order(), editInput({ customerContact: "0917000" }))).toEqual({
      ok: false,
      reason: "Enter the full 11-digit contact number",
    });
  });

  it("checks only the items on a client order", () => {
    const clientOrder = order({ clientId: "c1", customerName: undefined, customerContact: undefined });
    expect(validateOrderEdit(clientOrder, { ...editInput(), customerName: "", customerContact: "" })).toEqual({ ok: true });
    expect(validateOrderEdit(clientOrder, { ...editInput(), items: [] })).toEqual({
      ok: false,
      reason: "Add at least one item",
    });
  });

  it("refuses an edit with no items even when customer details are valid", () => {
    expect(validateOrderEdit(order(), editInput({ items: [] }))).toEqual({
      ok: false,
      reason: "Add at least one item",
    });
  });

  it("refuses any fractional or below-one item quantity instead of dropping that item", () => {
    for (const qty of [0, 1.5, -2, Number.NaN]) {
      const items = [
        { menuItemId: "p1", name: "Butter Croissant", qty: 2, unitPrice: 120 },
        { menuItemId: "p2", name: "Baguette", qty, unitPrice: 110 },
      ];
      expect(validateOrderEdit(order(), editInput({ items }))).toEqual({
        ok: false,
        reason: "Item quantities must be whole numbers of 1 or more",
      });
    }
  });

  it("refuses a row with no Menu Item selected", () => {
    expect(
      validateOrderEdit(
        order(),
        editInput({ items: [{ menuItemId: "", name: "", qty: 2, unitPrice: 0 }] })
      )
    ).toEqual({ ok: false, reason: "Select a Menu Item for each row" });
  });

  it("refuses a draft that changes nothing with reason 'No changes to save'", () => {
    expect(validateOrderEdit(order(), draftOf(order()))).toEqual({
      ok: false,
      reason: "No changes to save",
    });
  });

  it("does not block Save merely because two rows share a Menu Item", () => {
    const items = [
      { menuItemId: "B-101", name: "Butter Croissants", qty: 1, unitPrice: 120 },
      { menuItemId: "B-101", name: "Butter Croissants", qty: 2, unitPrice: 115 },
    ];
    expect(validateOrderEdit(order(), editInput({ items }))).toEqual({ ok: true });
  });
});

describe("getOrderShortfalls", () => {
  it("sums duplicate rows of the same tracked Menu Item before comparing to stock", () => {
    const current = order({
      items: [
        { menuItemId: "B-101", qty: 6, unitPrice: 120 },
        { menuItemId: "B-101", qty: 6, unitPrice: 120 },
      ],
    });
    expect(getOrderShortfalls(current, trackedStock)).toEqual([
      { menuItemId: "B-101", name: "Butter Croissants", requestedQty: 12, available: 10, shortfall: 2 },
    ]);
  });

  it("sums distinct-price rows of one Menu Item for stock while keeping rows separate", () => {
    const current = order({
      items: [
        { menuItemId: "M-201", qty: 3, unitPrice: 95 },
        { menuItemId: "M-201", qty: 4, unitPrice: 85 },
      ],
    });
    expect(getOrderShortfalls(current, trackedStock)).toEqual([
      { menuItemId: "M-201", name: "Blueberry Muffins", requestedQty: 7, available: 4, shortfall: 3 },
    ]);
    expect(current.items.map((line) => line.unitPrice)).toEqual([95, 85]);
  });

  it("never reports a shortfall for a Menu Item outside tracked stock", () => {
    const current = order({
      items: [{ menuItemId: "p10", name: "Americano", qty: 50, unitPrice: 110 }],
    });
    expect(getOrderShortfalls(current, trackedStock)).toEqual([]);
  });
});

describe("isOrderEditUnchanged", () => {
  it("is true when a deep-equal draft matches every editable Order field", () => {
    const current = order();
    const draft = draftOf(current);
    expect(draft.items).not.toBe(current.items);
    expect(isOrderEditUnchanged(current, draft)).toBe(true);
  });

  it("is false when only unitPrice changes", () => {
    const current = order();
    const draft = draftOf(current, {
      items: [{ menuItemId: "p1", name: "Butter Croissant", qty: 1, unitPrice: 135 }],
    });
    expect(isOrderEditUnchanged(current, draft)).toBe(false);
  });

  it("is false when only customer name changes, true on client orders where customer fields are not edited", () => {
    const current = order();
    expect(isOrderEditUnchanged(current, draftOf(current, { customerName: "Ana R." }))).toBe(false);
    const clientOrder = order({ clientId: "c1" });
    expect(isOrderEditUnchanged(clientOrder, draftOf(clientOrder, { customerName: "Ana R." }))).toBe(true);
  });
});

describe("buildOrderEdit", () => {
  it("patches the order, appends its history and names every changed field", () => {
    const result = buildOrderEdit(order(), editInput(), "Ana Cashier");

    expect(result?.order.customerName).toBe("Ana R.");
    expect(result?.order.items[0].qty).toBe(2);
    expect(result?.changes.map((change) => change.label)).toEqual([
      "Customer name",
      "Ordered items",
    ]);
    expect(result?.order.editHistory).toHaveLength(1);
    expect(result?.order.editHistory?.[0].userName).toBe("Ana Cashier");
  });

  it("describes item lines with quantity, stored name or id, and unit price", () => {
    const result = buildOrderEdit(order(), editInput(), "Ana Cashier");

    expect(result?.changes.find((change) => change.field === "items")).toEqual({
      field: "items",
      label: "Ordered items",
      from: "1 × Butter Croissant @ ₱120.00",
      to: "2 × Butter Croissant @ ₱120.00",
    });

    const unnamedBefore = order({ items: [{ menuItemId: "B-101", qty: 1, unitPrice: 120 }] });
    const unnamedResult = buildOrderEdit(
      unnamedBefore,
      { customerName: "Ana Reyes", customerContact: "09171234567", items: [{ menuItemId: "B-101", qty: 3, unitPrice: 120 }] },
      "Ana Cashier"
    );
    expect(unnamedResult?.changes.find((change) => change.field === "items")).toMatchObject({
      from: "1 × B-101 @ ₱120.00",
      to: "3 × B-101 @ ₱120.00",
    });
  });

  it("returns a non-null diff for a price-only change with old and new prices in its details", () => {
    const priceOnly = editInput({
      customerName: "Ana Reyes",
      items: [{ menuItemId: "p1", name: "Butter Croissant", qty: 1, unitPrice: 135 }],
    });
    const result = buildOrderEdit(order(), priceOnly, "Ana Cashier");

    expect(result).not.toBeNull();
    expect(result?.order.items[0].unitPrice).toBe(135);
    expect(result?.changes).toEqual([
      {
        field: "items",
        label: "Ordered items",
        from: "1 × Butter Croissant @ ₱120.00",
        to: "1 × Butter Croissant @ ₱135.00",
      },
    ]);
  });

  it("does not count a filled-in item display name as an item change", () => {
    const current = order({ items: [{ menuItemId: "B-101", qty: 1, unitPrice: 120 }] });
    const result = buildOrderEdit(
      current,
      {
        customerName: "Ana R.",
        customerContact: "09171234567",
        items: [{ menuItemId: "B-101", name: "Butter Croissants", qty: 1, unitPrice: 120 }],
      },
      "Ana Cashier"
    );
    expect(result?.changes.map((change) => change.label)).toEqual(["Customer name"]);
  });

  it("keeps client-order customer details untouched", () => {
    const clientOrder = order({
      clientId: "c1",
      customerName: undefined,
      customerContact: undefined,
    });
    const result = buildOrderEdit(
      clientOrder,
      editInput({ customerName: "Ignored", customerContact: "09170000000" }),
      "Ana Cashier"
    );

    expect(result?.order.customerName).toBeUndefined();
    expect(result?.changes.map((change) => change.label)).toEqual(["Ordered items"]);
  });

  it("records a quantity-only change", () => {
    const current = order();
    const result = buildOrderEdit(
      current,
      draftOf(current, { items: [{ ...current.items[0], qty: 2 }] }),
      "Ana Cashier"
    );

    expect(result?.changes.map((change) => change.label)).toEqual(["Ordered items"]);
    expect(result?.order.items[0].qty).toBe(2);
  });

  it("returns nothing when the edit changes no field", () => {
    const current = order();
    expect(buildOrderEdit(current, draftOf(current), "Ana Cashier")).toBeNull();
  });

  it("returns nothing for a delivered order, no items or invalid item quantities", () => {
    expect(buildOrderEdit(order({ status: "Delivered" }), editInput(), "Ana Cashier")).toBeNull();
    expect(buildOrderEdit(order(), editInput({ items: [] }), "Ana Cashier")).toBeNull();
    expect(
      buildOrderEdit(order(), editInput({ items: [{ menuItemId: "p1", qty: 0, unitPrice: 120 }] }), "Ana Cashier")
    ).toBeNull();
    expect(
      buildOrderEdit(order(), editInput({ items: [{ menuItemId: "p1", qty: 1.5, unitPrice: 120 }] }), "Ana Cashier")
    ).toBeNull();
  });
});
