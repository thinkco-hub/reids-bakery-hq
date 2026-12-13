import { describe, expect, it } from "vitest";
import { addDaysISO, todayISO } from "./dates";
import { buildOrderEdit, canSaveOrderEdit, isValidDeliveryDate } from "./orders";
import type { EditOrderInput, Order, OrderItem } from "../types/domain";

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

const input = {
  customerName: "Ana Reyes",
  customerContact: "09171234567",
  itemCount: 1,
};

const editInput = (overrides: Partial<EditOrderInput> = {}): EditOrderInput => ({
  customerName: "Ana R.",
  customerContact: "09171234567",
  items: [{ menuItemId: "p1", name: "Butter Croissant", qty: 2, unitPrice: 120 }],
  ...overrides,
});

const itemName = (line: OrderItem) => line.name ?? line.menuItemId;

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

describe("canSaveOrderEdit", () => {
  it("accepts a walk-in edit with a name, a full contact and one line", () => {
    expect(canSaveOrderEdit(order(), input)).toBe(true);
  });

  it("refuses a delivered order", () => {
    expect(canSaveOrderEdit(order({ status: "Delivered" }), input)).toBe(false);
  });

  it("refuses a blank name or an incomplete contact on a walk-in", () => {
    expect(canSaveOrderEdit(order(), { ...input, customerName: "  " })).toBe(false);
    expect(canSaveOrderEdit(order(), { ...input, customerContact: "0917123456" })).toBe(false);
  });

  it("checks only the lines on a client order", () => {
    const clientOrder = order({ clientId: "c1", customerName: undefined, customerContact: undefined });
    expect(
      canSaveOrderEdit(clientOrder, { customerName: "", customerContact: "", itemCount: 1 })
    ).toBe(true);
    expect(canSaveOrderEdit(clientOrder, { ...input, itemCount: 0 })).toBe(false);
  });

  it("refuses an edit with no lines even when the customer details are valid", () => {
    expect(canSaveOrderEdit(order(), { ...input, itemCount: 0 })).toBe(false);
  });
});

describe("buildOrderEdit", () => {
  it("patches the order, appends its history and names every changed field", () => {
    const result = buildOrderEdit(order(), editInput(), "Ana Cashier", itemName);

    expect(result?.order.customerName).toBe("Ana R.");
    expect(result?.order.items[0].qty).toBe(2);
    expect(result?.changes.map((change) => change.label)).toEqual([
      "Customer name",
      "Ordered items",
    ]);
    expect(result?.order.editHistory).toHaveLength(1);
    expect(result?.order.editHistory?.[0].userName).toBe("Ana Cashier");
  });

  it("renders item summaries through the resolver the screen supplies", () => {
    const result = buildOrderEdit(order(), editInput(), "Ana Cashier", (line) =>
      (line.name ?? line.menuItemId).toUpperCase()
    );

    expect(result?.changes.find((change) => change.field === "items")).toMatchObject({
      from: "1 × BUTTER CROISSANT",
      to: "2 × BUTTER CROISSANT",
    });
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
      "Ana Cashier",
      itemName
    );

    expect(result?.order.customerName).toBeUndefined();
    expect(result?.changes.map((change) => change.label)).toEqual(["Ordered items"]);
  });

  it("records a quantity-only change through a name resolver", () => {
    const current = order();
    const result = buildOrderEdit(
      current,
      editInput({
        customerName: current.customerName ?? "",
        customerContact: current.customerContact ?? "",
        items: [{ ...current.items[0], qty: 2 }],
      }),
      "Ana Cashier",
      (line) => line.name ?? line.menuItemId
    );

    expect(result?.changes.map((change) => change.label)).toEqual(["Ordered items"]);
    expect(result?.order.items[0].qty).toBe(2);
  });

  it("returns nothing when the edit changes no field", () => {
    const current = order();
    const unchanged = editInput({
      customerName: current.customerName ?? "",
      customerContact: current.customerContact ?? "",
      items: current.items,
    });

    expect(buildOrderEdit(current, unchanged, "Ana Cashier", itemName)).toBeNull();
  });

  it("returns nothing for a delivered order or an empty line set", () => {
    expect(
      buildOrderEdit(order({ status: "Delivered" }), editInput(), "Ana Cashier", itemName)
    ).toBeNull();
    expect(
      buildOrderEdit(order(), editInput({ items: [] }), "Ana Cashier", itemName)
    ).toBeNull();
  });
});