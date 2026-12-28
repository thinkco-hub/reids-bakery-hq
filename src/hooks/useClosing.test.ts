import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { initialUsers } from "../data/initialUsers";
import { getAuditLog } from "../utils/auditLog";
import { isValidClosingDate } from "../utils/closing";
import { addDaysISO, todayISO } from "../utils/dates";
import { useClosing } from "./useClosing";
import type { Sale } from "../types/domain";

const cashier = initialUsers.find((u) => u.email === "cashier@rbc.test") ?? initialUsers[0];
const PAST = addDaysISO(todayISO(), -1);
const FUTURE = addDaysISO(todayISO(), 1);

function mountClosing(reportSales: Sale[] = []) {
  const view = renderHook(() =>
    useClosing({
      applyCountedQty: vi.fn(),
      applyPendingCounts: vi.fn(),
      currentUser: cashier,
      reportSales,
    })
  );

  return {
    expenses: () => view.result.current.expenses,
    dayClosings: () => view.result.current.dayClosings,
    add: (amount: number, date = PAST) =>
      act(() =>
        view.result.current.addExpense({
          date,
          description: "Flour delivery",
          amount,
        })
      ),
    remove: (id: string) => act(() => view.result.current.deleteExpense(id)),
    close: (date = PAST, totals = { grossSales: 0, totalExpenses: 0, netProfit: 0 }) =>
      act(() =>
        view.result.current.closeDay({
          date,
          ...totals,
        })
      ),
  };
}

const expenseEvents = () =>
  getAuditLog().filter((entry) => entry.action === "closing.expense_added");

const deleteEvents = () =>
  getAuditLog().filter((entry) => entry.action === "closing.expense_deleted");

describe("addExpense amount bound", () => {
  it("logs a positive expense", () => {
    const { expenses, add } = mountClosing();
    add(350);
    expect(expenses()).toHaveLength(1);
    expect(expenses()[0].amount).toBe(350);
    expect(expenseEvents()).toHaveLength(1);
  });

  it("refuses zero, negative and non-finite amounts", () => {
    const { expenses, add } = mountClosing();
    for (const amount of [0, -350, Number.NaN, Number.POSITIVE_INFINITY]) add(amount);
    expect(expenses()).toHaveLength(0);
    expect(expenseEvents()).toHaveLength(0);
  });

  it("does not give a live expense's number to a new one after a delete", () => {
    const { expenses, add, remove } = mountClosing();
    add(100);
    add(100);
    remove("EXP-0001");
    add(100);

    expect(expenses().map((expense) => expense.id)).toEqual(["EXP-0002", "EXP-0003"]);
  });
});

describe("closed-day guard", () => {
  it("refuses an expense added to a closed date", () => {
    const { expenses, add, close } = mountClosing();
    close();
    add(350);

    expect(expenses()).toHaveLength(0);
    expect(expenseEvents()).toHaveLength(0);
  });

  it("refuses deleting an expense after its date is closed", () => {
    const { expenses, add, remove, close } = mountClosing();
    add(350);
    const id = expenses()[0].id;
    close();
    remove(id);

    expect(expenses()).toHaveLength(1);
    expect(deleteEvents()).toHaveLength(0);
  });
});

const closingEvents = () =>
  getAuditLog().filter((entry) => entry.action === "closing.day_closed");

const saleOn = (date: string, total: number): Sale => ({
  id: `SALE-${date}`,
  type: "Walk-in",
  customerName: "Ana Reyes",
  customerContact: "09171234567",
  paymentMethod: "Cash",
  items: [],
  subtotal: total,
  tax: 0,
  total,
  deliveryDate: date,
  notes: "",
  createdAt: new Date(`${date}T12:00:00`).toISOString(),
});

describe("isValidClosingDate", () => {
  it("accepts a real past or today date and rejects invalid or future ones", () => {
    const clock = new Date(2026, 11, 28, 9, 0, 0);
    expect(isValidClosingDate("2026-12-28", clock)).toBe(true);
    expect(isValidClosingDate("2026-12-27", clock)).toBe(true);
    expect(isValidClosingDate("2026-12-29", clock)).toBe(false);
    expect(isValidClosingDate("2026-02-31", clock)).toBe(false);
    expect(isValidClosingDate("", clock)).toBe(false);
    expect(isValidClosingDate("2026-2-3", clock)).toBe(false);
  });
});

describe("closing date and totals", () => {
  it("refuses empty, future and impossible dates without recording a closing", () => {
    const { dayClosings, close } = mountClosing();

    for (const date of ["", FUTURE, "2026-02-31"]) close(date);

    expect(dayClosings()).toHaveLength(0);
    expect(closingEvents()).toHaveLength(0);
  });

  it("ignores caller-supplied totals and derives them from hook state", () => {
    const { dayClosings, add, close } = mountClosing([
      saleOn(PAST, 500),
      saleOn(FUTURE, 900),
    ]);
    add(100);
    close(PAST, { grossSales: 999, totalExpenses: 999, netProfit: 999 });

    expect(dayClosings()).toHaveLength(1);
    expect(dayClosings()[0]).toMatchObject({
      date: PAST,
      grossSales: 500,
      totalExpenses: 100,
      netProfit: 400,
    });
  });

  it("refuses an expense on an empty, future or impossible date", () => {
    const { expenses, add } = mountClosing();

    for (const date of ["", FUTURE, "2026-02-31"]) add(350, date);

    expect(expenses()).toHaveLength(0);
    expect(expenseEvents()).toHaveLength(0);
  });
});
