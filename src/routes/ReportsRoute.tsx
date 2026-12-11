import React from "react";
import ReceiptModal from "../components/pos/ReceiptModal";
import ReportsDashboard from "../components/reports/ReportsDashboard";
import { RequireTab } from "../components/RequireAccess";
import { useCatalogueSlice, useSalesSlice } from "../store/slices";
import { useShell } from "./shell";

export default function ReportsRoute() {
  const { currentUser } = useShell();
  const { reportSales, editSale, receipt, setReceipt } = useSalesSlice();
  const { posProducts } = useCatalogueSlice();

  return (
    <RequireTab role={currentUser.role} tab="reports-dashboard">
      <ReportsDashboard
        reportSales={reportSales}
        products={posProducts}
        onReprintSale={setReceipt}
        onSaveSaleEdit={editSale}
      />

      {/* Reprint is the second way into the receipt, so this route renders it too. */}
      {receipt && <ReceiptModal receipt={receipt} onClose={() => setReceipt(null)} />}
    </RequireTab>
  );
}
