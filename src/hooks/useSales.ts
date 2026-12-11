import { useMemo, useState } from "react";
import { recordAuditEvent } from "../utils/auditLog";
import { buildSaleEdit, linkedSaleView } from "../utils/checkout";
import { nextRecordId } from "../utils/ids";
import { formatMoney } from "../utils/money";
import type { EditSaleInput, Order, Sale, SaleId, User } from "../types/domain";

interface UseSalesOptions {
  currentUser: User | null;
  /** The Order collection the reporting view borrows from. */
  orders: Order[];
  /** Seeded sales; a test fixture replaces the empty ledger. */
  sales?: Sale[];
}

/**
 * Owns the Sale ledger: the recorded money events, the reporting view that
 * follows a linked Order, walk-in edits and the receipt. The POS ticket stays
 * in usePos; this module records the sale the ticket produces.
 */
export function useSales({ currentUser, orders, sales: seededSales }: UseSalesOptions) {
  const [sales, setSales] = useState<Sale[]>(seededSales ?? []);
  const [receipt, setReceipt] = useState<Sale | null>(null);

  // One memoized slice object for the ledger, its reporting view and the receipt.
  return useMemo(() => {
    const logSale = (
      action: "sale.completed" | "sale.edited",
      saleId: SaleId,
      details: string
    ) => {
      if (!currentUser) return;
      recordAuditEvent({
        userId: currentUser.id,
        userName: currentUser.name,
        userRole: currentUser.role,
        action,
        entityType: "Sale",
        entityId: saleId,
        details,
      });
    };

    /** The number the next receipt prints, derived from the recorded ledger. */
    const nextSaleId = (): SaleId =>
      nextRecordId(
        "SALE",
        sales.map((sale) => sale.id),
        { width: 4 }
      );

    const recordSale = (sale: Sale) => {
      setSales((prev) => [sale, ...prev]);
      logSale(
        "sale.completed",
        sale.id,
        `${sale.type} sale ${sale.id} completed (${sale.items.length} line${sale.items.length === 1 ? "" : "s"}, ${formatMoney(sale.total)}, ${sale.paymentMethod})`
      );
    };

    const editSale = (id: SaleId, input: EditSaleInput) => {
      const sale = sales.find((s) => s.id === id);
      if (!sale) return;
      const result = buildSaleEdit(sale, input, currentUser?.name || "Unknown");
      if (!result) return;

      setSales((prev) => prev.map((s) => (s.id === id ? result.sale : s)));
      logSale(
        "sale.edited",
        id,
        `Edited sale ${id}: ${result.changes.map((c) => `${c.label} "${c.from}" -> "${c.to}"`).join("; ")}`
      );
    };

    // A walk-in reports as recorded; an Order sale reports as its linked Order
    // currently stands. The raw ledger stays private to this module.
    const reportSales = sales.map((sale) => linkedSaleView(sale, orders));

    return { reportSales, nextSaleId, recordSale, editSale, receipt, setReceipt };
  }, [sales, receipt, orders, currentUser]);
}
