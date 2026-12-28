import { useMemo, useState } from "react";
import { computeDiscrepancy, flaggedPendingCounts } from "../utils/counts";
import { computeDailyClosing, isValidClosingDate } from "../utils/closing";
import { isPayableAmount } from "../utils/orders";
import { initialInventoryCounts } from "../data/initialInventory";
import { recordAuditEvent } from "../utils/auditLog";
import { nextRecordId } from "../utils/ids";
import type {
  ClosingCountSubmission,
  CountResolutionAction,
  DayClosing,
  DayClosingData,
  Expense,
  ExpenseData,
  ExpenseId,
  InventoryCount,
  InventoryCountId,
  InventoryItemCategory,
  Sale,
  User,
} from "../types/domain";

interface UseClosingOptions {
  /**
   * Catalogue-owned stock corrections for reconciled counts. Injected by the
   * app shell so stock updates stay with their one owner.
   */
  applyCountedQty: (itemType: InventoryItemCategory, itemId: string, countedQty: number) => void;
  applyPendingCounts: (pending: InventoryCount[]) => void;
  currentUser: User | null;
  /** Sales the closing report is computed from; closeDay never trusts caller totals. */
  reportSales: Sale[];
  /** Seeded counts; a test fixture replaces the value from src/data. */
  inventoryCounts?: InventoryCount[];
}

/**
 * Owns the closing feature: inventory reconciliation counts, expenses and
 * end-of-day closings.
 */
export function useClosing({
  applyCountedQty,
  applyPendingCounts,
  currentUser,
  reportSales,
  inventoryCounts: seededInventoryCounts,
}: UseClosingOptions) {
  const [inventoryCounts, setInventoryCounts] = useState<InventoryCount[]>(
    seededInventoryCounts ?? initialInventoryCounts
  );
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [dayClosings, setDayClosings] = useState<DayClosing[]>([]);

  // One memoized slice object: consumers re-render only when closing state or
  // an injected stock correction changes.
  return useMemo(() => {
    const logClosingEvent = (
      action:
        | "inventory.count_submitted"
        | "inventory.count_resolved"
        | "inventory.reconciliation_applied"
        | "closing.expense_added"
        | "closing.expense_deleted"
        | "closing.day_closed",
      entityType: string,
      entityId: string,
      details: string
    ) => {
      if (!currentUser) return;
      recordAuditEvent({
        userId: currentUser.id,
        userName: currentUser.name,
        userRole: currentUser.role,
        action,
        entityType,
        entityId,
        details,
      });
    };

    // --- INVENTORY RECONCILIATION (FR-4.4, FR-4.5) ---
    const submitClosingCount = ({ date, entries }: ClosingCountSubmission) => {
      setInventoryCounts((prev) => {
        const ids = prev.map((count) => count.id);
        return [
          ...entries.map((entry): InventoryCount => {
            const id = nextRecordId("IC", ids, { width: 3 });
            ids.push(id);
            const discrepancy = computeDiscrepancy(entry.countedQty, entry.systemQty);
            return {
              id,
              itemId: entry.itemId,
              itemType: entry.itemType,
              date,
              systemQty: entry.systemQty,
              countedQty: entry.countedQty,
              discrepancy,
              status: discrepancy === 0 ? "resolved" : "pending",
              resolution: discrepancy === 0 ? "match" : undefined,
            };
          }),
          ...prev,
        ];
      });
      logClosingEvent(
        "inventory.count_submitted",
        "ClosingCount",
        date,
        `Submitted ${entries.length} inventory count${entries.length === 1 ? "" : "s"} for ${date}`
      );
    };

    const resolveInventoryCount = (id: InventoryCountId, action: CountResolutionAction) => {
      const record = inventoryCounts.find((c) => c.id === id);
      if (!record) return;

      if (action === "apply") {
        applyCountedQty(record.itemType, record.itemId, record.countedQty);
      }

      setInventoryCounts((prev) =>
        prev.map((c) =>
          c.id === id
            ? { ...c, status: "resolved", resolution: action === "apply" ? "applied" : "dismissed" }
            : c
        )
      );
      logClosingEvent(
        "inventory.count_resolved",
        "InventoryCount",
        id,
        `Resolved count ${id} (${record.itemId}) as ${action === "apply" ? "applied" : "dismissed"}`
      );
    };

    const applyAllPendingCounts = () => {
      const pending = flaggedPendingCounts(inventoryCounts);
      if (pending.length === 0) return;

      applyPendingCounts(pending);

      const pendingIds = new Set(pending.map((c) => c.id));
      setInventoryCounts((prev) =>
        prev.map((c) =>
          pendingIds.has(c.id)
            ? { ...c, status: "resolved", resolution: "applied" }
            : c
        )
      );
      logClosingEvent(
        "inventory.reconciliation_applied",
        "InventoryCount",
        "bulk",
        `Applied ${pending.length} pending reconciliation count${pending.length === 1 ? "" : "s"}`
      );
    };

    // --- EXPENSES & END-OF-DAY CLOSING (FR-8.1) ---
    const isDayClosed = (date: string) =>
      dayClosings.some((closing) => closing.date === date);

    const addExpense = (data: ExpenseData) => {
      // The bound lives here, not in the form: the closing totals and the audit
      // entry below both take the amount as given.
      if (
        !isValidClosingDate(data.date) ||
        isDayClosed(data.date) ||
        !isPayableAmount(data.amount)
      ) {
        return;
      }
      const id: ExpenseId = nextRecordId(
        "EXP",
        expenses.map((expense) => expense.id),
        { width: 4 }
      );
      setExpenses((prev) => [...prev, { id, ...data }]);
      logClosingEvent("closing.expense_added", "Expense", id, `Added expense ${id} (${data.description}: ${data.amount})`);
    };

    const deleteExpense = (id: ExpenseId) => {
      const expense = expenses.find((e) => e.id === id);
      if (!expense || isDayClosed(expense.date)) return;
      setExpenses((prev) => prev.filter((e) => e.id !== id));
      logClosingEvent("closing.expense_deleted", "Expense", id, `Deleted expense ${id}`);
    };

    const closeDay = (data: DayClosingData) => {
      if (!isValidClosingDate(data.date) || isDayClosed(data.date)) return;
      const { grossSales, totalExpenses, netProfit } = computeDailyClosing(
        data.date,
        reportSales,
        expenses
      );
      const id = nextRecordId(
        "EOD",
        dayClosings.map((closing) => closing.id),
        { width: 4 }
      );
      setDayClosings((prev) => [
        ...prev,
        {
          id,
          closedAt: new Date().toISOString(),
          date: data.date,
          grossSales,
          totalExpenses,
          netProfit,
        },
      ]);
      logClosingEvent("closing.day_closed", "DayClosing", id, `Closed day ${data.date}`);
    };

    return {
      inventoryCounts,
      expenses,
      dayClosings,
      submitClosingCount,
      resolveInventoryCount,
      applyAllPendingCounts,
      addExpense,
      deleteExpense,
      closeDay,
    };
  }, [
    inventoryCounts,
    expenses,
    dayClosings,
    reportSales,
    currentUser,
    applyCountedQty,
    applyPendingCounts,
  ]);
}
