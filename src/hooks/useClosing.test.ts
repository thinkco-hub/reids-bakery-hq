import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { initialUsers } from "../data/initialUsers";
import { getAuditLog } from "../utils/auditLog";
import { useClosing } from "./useClosing";

const cashier = initialUsers.find((u) => u.email === "cashier@rbc.test") ?? initialUsers[0];

function mountClosing() {
  const view = renderHook(() =>
    useClosing({
      applyCountedQty: vi.fn(),
      applyPendingCounts: vi.fn(),
      currentUser: cashier,
    })
  );

  return {
    expenses: () => view.result.current.expenses,
    add: (amount: number, date = "2026-10-23") =>
      act(() =>
        view.result.current.addExpense({
          date,
          description: "Flour delivery",
          amount,
        })
      ),
    remove: (id: string) => act(() => view.result.current.deleteExpense(id)),
    close: (date = "2026-10-23") =>
      act(() =>
        view.result.current.closeDay({
          date,
          grossSales: 0,
          totalExpenses: 0,
          netProfit: 0,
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
