import React, { createContext } from "react";
import { useCatalogue } from "../hooks/useCatalogue";
import { useClients } from "../hooks/useClients";
import { useClosing } from "../hooks/useClosing";
import { useOrders } from "../hooks/useOrders";
import { usePos } from "../hooks/usePos";
import { useProduction } from "../hooks/useProduction";
import { useSales } from "../hooks/useSales";
import type {
  CatalogueItem,
  Client,
  IngredientStock,
  InventoryCount,
  Order,
  ProductionRun,
  RestockReminder,
  Sale,
  User,
} from "../types/domain";

/** Collections a test fixture may replace; the app passes no seed so hooks start from src/data. */
export interface BakerySeed {
  catalogue?: CatalogueItem[];
  ingredients?: IngredientStock[];
  restockReminders?: RestockReminder[];
  clients?: Client[];
  productionRuns?: ProductionRun[];
  orders?: Order[];
  inventoryCounts?: InventoryCount[];
  sales?: Sale[];
}

export type CatalogueSlice = ReturnType<typeof useCatalogue>;
export type ClientsSlice = ReturnType<typeof useClients>;
export type ProductionSlice = ReturnType<typeof useProduction>;
export type OrdersSlice = ReturnType<typeof useOrders>;
export type SalesSlice = ReturnType<typeof useSales>;
export type ClosingSlice = ReturnType<typeof useClosing>;
export type PosSlice = ReturnType<typeof usePos>;

/** One context per slice (memoized hook value) so a POS search keystroke does not re-render inventory or orders screens. */
export const CurrentUserContext = createContext<User | null>(null);
export const CatalogueContext = createContext<CatalogueSlice | null>(null);
export const ClientsContext = createContext<ClientsSlice | null>(null);
export const ProductionContext = createContext<ProductionSlice | null>(null);
export const OrdersContext = createContext<OrdersSlice | null>(null);
export const SalesContext = createContext<SalesSlice | null>(null);
export const ClosingContext = createContext<ClosingSlice | null>(null);
export const PosContext = createContext<PosSlice | null>(null);

interface BakeryProviderProps {
  currentUser: User;
  seed?: BakerySeed;
  children: React.ReactNode;
}

/** Calls every feature hook once above the router outlet so route swaps preserve state; hook order follows
 *  dependencies: catalogue feeds orders/production/closing, orders feed sales, catalogue and sales feed POS. */
export function BakeryProvider({ currentUser, seed, children }: BakeryProviderProps) {
  const catalogue = useCatalogue({
    currentUser,
    catalogue: seed?.catalogue,
    ingredients: seed?.ingredients,
    restockReminders: seed?.restockReminders,
  });
  const clients = useClients({ currentUser, clients: seed?.clients });
  const production = useProduction({
    recipes: catalogue.stockItems,
    deductRecipeLines: catalogue.deductRecipeLines,
    addMenuStock: catalogue.addMenuStock,
    currentUser,
    productionRuns: seed?.productionRuns,
  });
  const orders = useOrders({
    deductOrderLines: catalogue.deductOrderLines,
    currentUser,
    orders: seed?.orders,
  });
  const sales = useSales({
    currentUser,
    orders: orders.orders,
    sales: seed?.sales,
  });
  const closing = useClosing({
    applyCountedQty: catalogue.applyCountedQty,
    applyPendingCounts: catalogue.applyPendingCounts,
    currentUser,
    reportSales: sales.reportSales,
    inventoryCounts: seed?.inventoryCounts,
  });
  const pos = usePos({
    posProducts: catalogue.posProducts,
    createOrderFromSale: orders.createOrderFromSale,
    deductOrderLines: catalogue.deductOrderLines,
    nextSaleId: sales.nextSaleId,
    recordSale: sales.recordSale,
    setReceipt: sales.setReceipt,
  });

  return (
    <CurrentUserContext.Provider value={currentUser}>
      <CatalogueContext.Provider value={catalogue}>
        <ClientsContext.Provider value={clients}>
          <ProductionContext.Provider value={production}>
            <OrdersContext.Provider value={orders}>
              <SalesContext.Provider value={sales}>
                <ClosingContext.Provider value={closing}>
                  <PosContext.Provider value={pos}>{children}</PosContext.Provider>
                </ClosingContext.Provider>
              </SalesContext.Provider>
            </OrdersContext.Provider>
          </ProductionContext.Provider>
        </ClientsContext.Provider>
      </CatalogueContext.Provider>
    </CurrentUserContext.Provider>
  );
}
