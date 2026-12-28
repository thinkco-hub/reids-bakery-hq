import type {
  DailyClosingReport,
  Expense,
  ISODate,
  Sale,
} from "../types/domain";
import { todayISO } from "./dates";
import { saleDateKey } from "./sales";

/** A closing date is a real calendar YYYY-MM-DD that is not after today. */
export function isValidClosingDate(date: string, clock: Date = new Date()): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const [year, month, day] = date.split("-").map(Number);
  const parsed = new Date(year, month - 1, day);
  if (
    parsed.getFullYear() !== year ||
    parsed.getMonth() !== month - 1 ||
    parsed.getDate() !== day
  ) {
    return false;
  }
  return date <= todayISO(clock);
}

export function computeDailyClosing(
  date: ISODate,
  sales: Sale[],
  expenses: Expense[]
): DailyClosingReport {
  const daySales = sales.filter((s) => saleDateKey(s) === date);
  const dayExpenses = expenses.filter((e) => e.date === date);
  const grossSales = daySales.reduce((sum, s) => sum + s.total, 0);
  const totalExpenses = dayExpenses.reduce((sum, e) => sum + Number(e.amount || 0), 0);

  return {
    date,
    daySales,
    dayExpenses,
    grossSales,
    totalExpenses,
    netProfit: grossSales - totalExpenses,
  };
}