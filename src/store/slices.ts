import { useContext } from "react";
import type { Context } from "react";
import {
  CatalogueContext,
  ClientsContext,
  ClosingContext,
  CurrentUserContext,
  OrdersContext,
  PosContext,
  ProductionContext,
  SalesContext,
} from "./BakeryProvider";
import { canAccessIngredients, canViewRecipeCosts } from "../utils/permissions";
import type {
  CatalogueSlice,
  ClientsSlice,
  ClosingSlice,
  OrdersSlice,
  PosSlice,
  ProductionSlice,
  SalesSlice,
} from "./BakeryProvider";
import type { IngredientStock, User } from "../types/domain";

export type {
  CatalogueSlice,
  ClientsSlice,
  ClosingSlice,
  OrdersSlice,
  PosSlice,
  ProductionSlice,
  SalesSlice,
};

/** A slice a component asked for outside the provider is a wiring bug, not a type. */
function useRequired<T>(context: Context<T | null>, name: string): T {
  const value = useContext(context);
  if (!value) throw new Error(`${name} must be used inside BakeryProvider`);
  return value;
}

export const useCurrentUser = (): User => useRequired(CurrentUserContext, "useCurrentUser");

export const useCatalogueSlice = (): CatalogueSlice =>
  useRequired(CatalogueContext, "useCatalogueSlice");
export const useClientsSlice = (): ClientsSlice => useRequired(ClientsContext, "useClientsSlice");
export const useProductionSlice = (): ProductionSlice =>
  useRequired(ProductionContext, "useProductionSlice");
export const useOrdersSlice = (): OrdersSlice => useRequired(OrdersContext, "useOrdersSlice");
export const useSalesSlice = (): SalesSlice => useRequired(SalesContext, "useSalesSlice");
export const useClosingSlice = (): ClosingSlice => useRequired(ClosingContext, "useClosingSlice");
export const usePosSlice = (): PosSlice => useRequired(PosContext, "usePosSlice");

export const useCanViewIngredients = (): boolean =>
  canAccessIngredients(useCurrentUser().role);

export const useCanViewIngredientCosts = (): boolean =>
  canViewRecipeCosts(useCurrentUser().role);

/** Raw-material stock projection: no rows unless the role may see ingredients, so a new screen cannot
 *  disclose costs; production/recipe tools read the full array with costs gated by useCanViewIngredientCosts. */
export function useVisibleIngredients(): IngredientStock[] {
  const ingredients = useCatalogueSlice().ingredients;
  return useCanViewIngredients() ? ingredients : [];
}
