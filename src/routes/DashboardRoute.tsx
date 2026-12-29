import React from "react";
import { RequireTab } from "../components/RequireAccess";
import DashboardView from "../components/views/DashboardView";
import {
  useCatalogueSlice,
  useClientsSlice,
  useOrdersSlice,
  useSalesSlice,
  useVisibleIngredients,
} from "../store/slices";
import { PATH_BY_TAB } from "../routes";
import { canAccessTab } from "../utils/permissions";
import { useShell } from "./shell";

export default function DashboardRoute() {
  const { currentUser, goToTab, openPath } = useShell();
  const { orders } = useOrdersSlice();
  const { clients } = useClientsSlice();
  const { reportSales } = useSalesSlice();
  const { stockItems } = useCatalogueSlice();
  const ingredients = useVisibleIngredients();

  const pendingOrdersCount = orders.filter((o) => o.status === "Pending").length;
  const readyOrdersCount = orders.filter((o) => o.status === "Ready").length;
  const lowStockAlerts = [...stockItems, ...ingredients].filter(
    (item) => item.qty < item.target
  );
  const canRestock = canAccessTab(currentUser.role, "inventory");

  return (
    <RequireTab role={currentUser.role} tab="dashboard">
      <DashboardView
        orders={orders}
        clients={clients}
        reportSales={reportSales}
        lowStockAlerts={lowStockAlerts}
        pendingOrdersCount={pendingOrdersCount}
        readyOrdersCount={readyOrdersCount}
        onNavClick={goToTab}
        onRestockAlert={
          canRestock
            ? (item) =>
                openPath(PATH_BY_TAB.inventory, {
                  state: {
                    restockTarget: {
                      category: item.type === "Ingredient" ? "ingredient" : "menu",
                      itemId: item.id,
                    },
                  },
                })
            : undefined
        }
      />
    </RequireTab>
  );
}
