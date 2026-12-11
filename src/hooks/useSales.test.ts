import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { initialUsers } from "../data/initialUsers";
import { getAuditLog } from "../utils/auditLog";
import { addDaysISO, todayISO } from "../utils/dates";
import { useSales } from "./useSales";
import type { CartItem, Order, Sale } from "../types/domain";

const cashier = initialUsers.find((u) => u.email === "cashier@rbc.test") ?? initialUsers[0];
const TOMORROW = addDaysISO(todayISO(), 1);

const cartItem: CartItem = {
  id: "p1",
  name: "Butter Croissant",
  price: 120,
  category: "Pastries",
  color: "bg-amber-400",
  qty: 2,
};

const walkIn: Sale = {
  id: "SALE-0001",
  type: "Walk-in",
  clientId: null,
  customerName: "Ana Reyes",
  customerContact: "09171234567",
  paymentMethod: "Cash",
  items: [cartItem],
  subtotal: 240,
  tax: 12,
  total: 252,
  deliveryDate: todayISO(),
  notes: "",
  createdAt: new Date().toISOString(),
};

const linkedOrder: Order = {
  id: "#1042",
  clientId: null,
  customerName: "Cafe Luna",
  customerContact: "09170000000",
  items: [{ menuItemId: "p1", name: "Butter Croissant", qty: 3, unitPrice: 120 }],
  requestedDate: todayISO(),
  status: "Pending",
  notes: "",
  deliveryDate: TOMORROW,
  assignedTo: null,
  createdAt: todayISO(),
  deliveredAt: null,
  paymentMethod: "Cash",
  amountPaid: 378,
};

const linked: Sale = {
  ...walkIn,
  id: "SALE-0002",
  type: "Order",
  orderId: linkedOrder.id,
  customerName: "Old Name",
  customerContact: "09171111111",
  deliveryDate: TOMORROW,
};

describe("nextSaleId", () => {
  it("continues after the highest recorded sale number", () => {
    const { result } = renderHook(() =>
      useSales({ currentUser: cashier, orders: [], sales: [walkIn, linked] })
    );

    expect(result.current.nextSaleId()).toBe("SALE-0003");
  });
});

describe("recordSale", () => {
  it("appends the money event and audits sale.completed", () => {
    const { result } = renderHook(() => useSales({ currentUser: cashier, orders: [] }));

    act(() => result.current.recordSale(walkIn));

    expect(result.current.reportSales).toHaveLength(1);
    expect(result.current.reportSales[0]).toMatchObject({
      id: walkIn.id,
      total: walkIn.total,
      customerName: walkIn.customerName,
    });
    const events = getAuditLog().filter((entry) => entry.action === "sale.completed");
    expect(events).toHaveLength(1);
    expect(events[0].entityId).toBe(walkIn.id);
    expect(events[0].userName).toBe(cashier.name);
  });
});

describe("editSale", () => {
  it("edits a walk-in sale and audits the change", () => {
    const { result } = renderHook(() =>
      useSales({ currentUser: cashier, orders: [], sales: [walkIn] })
    );

    act(() =>
      result.current.editSale(walkIn.id, {
        customerName: "Ana R.",
        customerContact: walkIn.customerContact,
        items: walkIn.items,
      })
    );

    expect(result.current.reportSales[0].customerName).toBe("Ana R.");
    expect(result.current.reportSales[0].editHistory).toHaveLength(1);
    expect(getAuditLog().filter((entry) => entry.action === "sale.edited")).toHaveLength(1);
  });

  it("refuses a linked sale: its order is the only editor", () => {
    const { result } = renderHook(() =>
      useSales({ currentUser: cashier, orders: [linkedOrder], sales: [linked] })
    );

    act(() =>
      result.current.editSale(linked.id, {
        customerName: "Someone Else",
        customerContact: linked.customerContact,
        items: linked.items,
      })
    );

    expect(result.current.reportSales[0].editHistory).toBeUndefined();
    expect(getAuditLog().filter((entry) => entry.action === "sale.edited")).toHaveLength(0);
  });
});

describe("reportSales", () => {
  it("reports an Order sale as its linked Order currently stands", () => {
    const { result } = renderHook(() =>
      useSales({ currentUser: cashier, orders: [linkedOrder], sales: [linked] })
    );

    const view = result.current.reportSales[0];
    expect(view.orderId).toBe(linkedOrder.id);
    expect(view.customerName).toBe(linkedOrder.customerName);
    expect(view.customerContact).toBe(linkedOrder.customerContact);
    expect(view.items).toEqual([
      expect.objectContaining({ id: "p1", name: "Butter Croissant", qty: 3, price: 120 }),
    ]);
    expect(view.total).toBe(378);
  });
});
