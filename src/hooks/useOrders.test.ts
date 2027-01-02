import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { initialUsers } from "../data/initialUsers";
import { initialOrders } from "../data/initialOrders";
import { getAuditLog } from "../utils/auditLog";
import { addDaysISO, todayISO } from "../utils/dates";
import { computeAmountDue, computeOrderTotal, type OrderEditOutcome } from "../utils/orders";
import { useOrders } from "./useOrders";
import type { EditOrderInput, Order, OrderId, Sale } from "../types/domain";
const cashier = initialUsers.find((u) => u.email === "cashier@rbc.test") ?? initialUsers[0];

/** Seeded #1042 is a pending order nobody has paid on yet. */
const TARGET: OrderId = "#1042";

function mountOrders() {
  const view = renderHook(() =>
    useOrders({ deductOrderLines: vi.fn(), currentUser: cashier })
  );

  const orderOf = () => {
    const order = view.result.current.orders.find((o) => o.id === TARGET);
    if (!order) throw new Error(`Seed data no longer has order ${TARGET}`);
    return order;
  };

  return {
    orderOf,
    amountPaid: () => orderOf().amountPaid,
    pay: (amount: number) =>
      act(() =>
        view.result.current.recordOrderPayment(TARGET, { method: "Cash", amount })
      ),
    schedule: (deliveryDate: string) =>
      act(() =>
        view.result.current.scheduleOrderDelivery(TARGET, {
          deliveryDate,
          assignedTo: "Ana Rider",
        })
      ),
  };
}

/** The audit log is the durable store the falsified figure would have reached. */
const paymentEvents = () =>
  getAuditLog().filter((entry) => entry.action === "order.payment_recorded");

describe("recordOrderPayment amount bound", () => {
  it("records the outstanding balance and settles the order at its total", () => {
    const { orderOf, amountPaid, pay } = mountOrders();
    pay(computeAmountDue(orderOf()));
    expect(amountPaid()).toBe(computeOrderTotal(orderOf()));
  });

  it("refuses an amount above the outstanding balance", () => {
    const { orderOf, amountPaid, pay } = mountOrders();
    const total = computeOrderTotal(orderOf());
    pay(total + 0.01);
    expect(amountPaid()).toBe(0);
    expect(paymentEvents()).toHaveLength(0);
  });

  it("refuses any payment onto a settled order", () => {
    const { orderOf, amountPaid, pay } = mountOrders();
    pay(computeAmountDue(orderOf()));
    pay(1);
    expect(amountPaid()).toBe(computeOrderTotal(orderOf()));
    expect(paymentEvents()).toHaveLength(1);
  });

  it("splits a second payment across the remaining balance only", () => {
    const { orderOf, amountPaid, pay } = mountOrders();
    const total = computeOrderTotal(orderOf());
    pay(total / 2);
    expect(amountPaid()).toBe(total / 2);
    pay(total);
    expect(amountPaid()).toBe(total / 2);
    pay(total / 2);
    expect(amountPaid()).toBe(total);
  });

  it("refuses zero, negative and non-finite amounts", () => {
    const { amountPaid, pay } = mountOrders();
    for (const amount of [0, -500, Number.NaN, Number.POSITIVE_INFINITY]) pay(amount);
    expect(amountPaid()).toBe(0);
    expect(paymentEvents()).toHaveLength(0);
  });
});

describe("editOrder", () => {
  const editEvents = () =>
    getAuditLog().filter((entry) => entry.action === "order.edited" && entry.entityId === TARGET);

  function runEdit(view: { result: { current: { editOrder: (id: OrderId, input: EditOrderInput) => OrderEditOutcome } } }, input: EditOrderInput, id: OrderId = TARGET) {
    let outcome: OrderEditOutcome = { ok: true };
    act(() => {
      outcome = view.result.current.editOrder(id, input);
    });
    return outcome;
  }

  it("applies an accepted edit, returns { ok: true } and audits it once", () => {
    const view = renderHook(() => useOrders({ deductOrderLines: vi.fn(), currentUser: cashier }));

    const outcome = runEdit(view, {
      customerName: "",
      customerContact: "",
      items: [{ menuItemId: "B-101", name: "Croissant", qty: 99, unitPrice: 120 }],
    });

    expect(outcome).toEqual({ ok: true });
    const order = view.result.current.orders.find((o) => o.id === TARGET);
    expect(order?.items).toEqual([
      { menuItemId: "B-101", name: "Croissant", qty: 99, unitPrice: 120 },
    ]);
    expect(order?.editHistory).toHaveLength(1);
    expect(editEvents()).toHaveLength(1);
  });

  it("persists a price-only unitPrice edit, records the price change in Edit History and audits once", () => {
    const view = renderHook(() => useOrders({ deductOrderLines: vi.fn(), currentUser: cashier }));
    const items: EditOrderInput["items"] = [
      { menuItemId: "B-101", name: "Croissant", qty: 20, unitPrice: 135 },
      { menuItemId: "M-201", name: "Muffin", qty: 10, unitPrice: 95 },
    ];

    const outcome = runEdit(view, { customerName: "", customerContact: "", items });

    expect(outcome).toEqual({ ok: true });
    const order = view.result.current.orders.find((o) => o.id === TARGET);
    expect(order?.items).toEqual(items);
    expect(order?.items[0].unitPrice).toBe(135);
    expect(order?.editHistory).toHaveLength(1);
    expect(order?.editHistory?.[0].changes).toEqual([
      {
        field: "items",
        label: "Ordered items",
        from: "20 × Croissant @ ₱120.00, 10 × Muffin @ ₱95.00",
        to: "20 × Croissant @ ₱135.00, 10 × Muffin @ ₱95.00",
      },
    ]);
    expect(editEvents()).toHaveLength(1);
    expect(editEvents()[0].details).toBe(
      'Edited order #1042: Ordered items "20 × Croissant @ ₱120.00, 10 × Muffin @ ₱95.00" -> "20 × Croissant @ ₱135.00, 10 × Muffin @ ₱95.00"'
    );
  });

  it("refuses invalid item quantities with a reason and writes neither Order state nor audit", () => {
    const view = renderHook(() => useOrders({ deductOrderLines: vi.fn(), currentUser: cashier }));

    for (const qty of [0, 1.5, -1]) {
      const outcome = runEdit(view, {
        customerName: "",
        customerContact: "",
        items: [
          { menuItemId: "B-101", qty, unitPrice: 120 },
          { menuItemId: "M-201", qty: 50, unitPrice: 95 },
        ],
      });
      expect(outcome).toEqual({
        ok: false,
        reason: "Item quantities must be whole numbers of 1 or more",
      });
    }

    const order = view.result.current.orders.find((o) => o.id === TARGET);
    expect(order?.items).toEqual([
      { menuItemId: "B-101", qty: 20, unitPrice: 120 },
      { menuItemId: "M-201", qty: 10, unitPrice: 95 },
    ]);
    expect(order?.editHistory).toBeUndefined();
    expect(editEvents()).toHaveLength(0);
  });

  it("refuses an unchanged draft with 'No changes to save' and writes zero audit", () => {
    const view = renderHook(() => useOrders({ deductOrderLines: vi.fn(), currentUser: cashier }));
    const seed = initialOrders.find((o) => o.id === TARGET)!;

    const outcome = runEdit(view, {
      customerName: seed.customerName ?? "",
      customerContact: seed.customerContact ?? "",
      items: seed.items.map((line) => ({ ...line })),
    });

    expect(outcome).toEqual({ ok: false, reason: "No changes to save" });
    expect(view.result.current.orders.find((o) => o.id === TARGET)).toEqual(seed);
    expect(editEvents()).toHaveLength(0);
  });
});

const TOMORROW = addDaysISO(todayISO(), 1);

const deliveryEvents = () =>
  getAuditLog().filter((entry) => entry.action === "order.delivery_scheduled");

describe("scheduleOrderDelivery date rule", () => {
  it("refuses today and earlier dates", () => {
    const { orderOf, schedule } = mountOrders();

    schedule(todayISO());
    schedule(addDaysISO(todayISO(), -1));

    expect(orderOf().deliveryDate).toBeNull();
    expect(orderOf().assignedTo).toBeNull();
    expect(deliveryEvents()).toHaveLength(0);
  });

  it("schedules a date after today", () => {
    const { orderOf, schedule } = mountOrders();

    schedule(TOMORROW);

    expect(orderOf().deliveryDate).toBe(TOMORROW);
    expect(orderOf().assignedTo).toBe("Ana Rider");
    expect(deliveryEvents()).toHaveLength(1);
  });
});

const posSale: Sale = {
  id: "SALE-9001",
  type: "Order",
  customerName: "Ana Reyes",
  customerContact: "09171234567",
  paymentMethod: "Cash",
  items: [
    { id: "p1", name: "Butter Croissant", price: 120, category: "Pastries", color: "#F17D0C", qty: 2 },
  ],
  subtotal: 240,
  tax: 12,
  total: 252,
  deliveryDate: TOMORROW,
  notes: "Birthday",
  createdAt: new Date().toISOString(),
};

describe("createOrderFromSale", () => {
  function mountWithDeduction() {
    const deductOrderLines = vi.fn();
    const view = renderHook(() =>
      useOrders({ deductOrderLines, currentUser: cashier })
    );
    return { view, deductOrderLines };
  }

  it("creates the linked order and returns its id for the sale to store", () => {
    const { view, deductOrderLines } = mountWithDeduction();
    let orderId: OrderId = "";

    act(() => {
      orderId = view.result.current.createOrderFromSale(posSale);
    });

    const order = view.result.current.orders.find((o) => o.id === orderId);
    expect(order).toMatchObject({
      clientId: null,
      customerName: "Ana Reyes",
      customerContact: "09171234567",
      requestedDate: todayISO(),
      status: "Pending",
      deliveryDate: TOMORROW,
      paymentMethod: "Cash",
      amountPaid: 252,
      deliveredAt: null,
    });
    expect(order?.items).toEqual([
      { menuItemId: "p1", name: "Butter Croissant", qty: 2, unitPrice: 120 },
    ]);
    expect(deductOrderLines).not.toHaveBeenCalled();
  });

  it("deducts stock once when the linked order is delivered, not before", () => {
    const { view, deductOrderLines } = mountWithDeduction();
    let orderId: OrderId = "";

    act(() => {
      orderId = view.result.current.createOrderFromSale(posSale);
    });
    const order = view.result.current.orders.find((o) => o.id === orderId);

    act(() => view.result.current.markOrderDelivered(orderId));
    act(() => view.result.current.markOrderDelivered(orderId));

    expect(deductOrderLines).toHaveBeenCalledTimes(1);
    expect(deductOrderLines).toHaveBeenCalledWith(order?.items);
    expect(view.result.current.orders.find((o) => o.id === orderId)?.status).toBe("Delivered");
  });
});

const statusEvents = () =>
  getAuditLog().filter((entry) => entry.action === "order.status_advanced");
const deliveredEvents = () =>
  getAuditLog().filter((entry) => entry.action === "order.delivered");

describe("order status transitions", () => {
  function mount(orders?: Order[]) {
    const deductOrderLines = vi.fn();
    const view = renderHook(() =>
      useOrders({ deductOrderLines, currentUser: cashier, orders })
    );
    const orderOf = (id: OrderId) => {
      const order = view.result.current.orders.find((o) => o.id === id);
      if (!order) throw new Error(`No order ${id}`);
      return order;
    };
    return { view, deductOrderLines, orderOf };
  }

  it("advances one forward step and rejects skipped, same and backwards statuses", () => {
    const { view, orderOf } = mount();
    // Seed #1042 starts Pending.
    act(() => view.result.current.advanceOrderStatus("#1042", "Pending"));
    act(() => view.result.current.advanceOrderStatus("#1042", "Ready"));
    act(() => view.result.current.advanceOrderStatus("#1042", "Delivered"));
    expect(orderOf("#1042").status).toBe("Pending");
    expect(statusEvents()).toHaveLength(0);

    act(() => view.result.current.advanceOrderStatus("#1042", "In Production"));
    expect(orderOf("#1042").status).toBe("In Production");
    expect(statusEvents()).toHaveLength(1);

    act(() => view.result.current.advanceOrderStatus("#1042", "Pending"));
    expect(orderOf("#1042").status).toBe("In Production");
    expect(statusEvents()).toHaveLength(1);
  });

  it("refuses to advance into Delivered", () => {
    const { view, deductOrderLines, orderOf } = mount();
    // Seed #1043 is Ready, so its next step would be Delivered.
    act(() => view.result.current.advanceOrderStatus("#1043", "Delivered"));

    expect(orderOf("#1043").status).toBe("Ready");
    expect(orderOf("#1043").deliveredAt).toBeNull();
    expect(deductOrderLines).not.toHaveBeenCalled();
    expect(statusEvents()).toHaveLength(0);
  });

  it("delivers once and cannot be reset or re-deducted", () => {
    const { view, deductOrderLines, orderOf } = mount();
    // Seed #1043 is Ready without a delivery date.
    act(() =>
      view.result.current.scheduleOrderDelivery("#1043", {
        deliveryDate: TOMORROW,
        assignedTo: "Ana Rider",
      })
    );
    act(() => view.result.current.markOrderDelivered("#1043"));
    act(() => view.result.current.markOrderDelivered("#1043"));
    act(() => view.result.current.advanceOrderStatus("#1043", "Pending"));

    expect(orderOf("#1043").status).toBe("Delivered");
    expect(orderOf("#1043").deliveredAt).toBe(todayISO());
    expect(deductOrderLines).toHaveBeenCalledTimes(1);
    expect(deliveredEvents()).toHaveLength(1);
  });

  it("refuses delivery without a delivery date and delivers once one is scheduled", () => {
    const { view, deductOrderLines, orderOf } = mount();
    // Seed #1043 is Ready with deliveryDate null.
    act(() => view.result.current.markOrderDelivered("#1043"));

    expect(orderOf("#1043").status).toBe("Ready");
    expect(orderOf("#1043").deliveredAt).toBeNull();
    expect(deductOrderLines).not.toHaveBeenCalled();
    expect(deliveredEvents()).toHaveLength(0);

    act(() =>
      view.result.current.scheduleOrderDelivery("#1043", {
        deliveryDate: TOMORROW,
        assignedTo: "Ana Rider",
      })
    );
    act(() => view.result.current.markOrderDelivered("#1043"));

    expect(orderOf("#1043").status).toBe("Delivered");
    expect(deductOrderLines).toHaveBeenCalledTimes(1);
    expect(deliveredEvents()).toHaveLength(1);
  });

  it("allows delivery on the scheduled day itself", () => {
    const ready = initialOrders.find((o) => o.id === "#1043")!;
    const { view, orderOf } = mount([{ ...ready, deliveryDate: todayISO() }]);

    act(() => view.result.current.markOrderDelivered("#1043"));

    expect(orderOf("#1043").status).toBe("Delivered");
  });

  it("leaves an already delivered order untouched on repeated delivery", () => {
    const { view, deductOrderLines, orderOf } = mount();
    // Seed #1047 is Delivered with deliveredAt 2026-08-21.
    act(() => view.result.current.markOrderDelivered("#1047"));
    act(() => view.result.current.advanceOrderStatus("#1047", "Pending"));

    expect(orderOf("#1047").status).toBe("Delivered");
    expect(orderOf("#1047").deliveredAt).toBe("2026-08-21");
    expect(deductOrderLines).not.toHaveBeenCalled();
    expect(deliveredEvents()).toHaveLength(0);
  });
});
