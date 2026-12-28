import type { CatalogueItem, PosProduct, RecipeInput } from "../types/domain";

/** Swatch for a recipe created from the editor, which has no POS colour of its own. */
export const DEFAULT_POS_COLOR = "bg-amber-400";

/** Parses a numeric form field; blank or non-finite text is null, never 0. */
export function parseFormNumber(value: string | number): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  const trimmed = value.trim();
  if (trimmed === "") return null;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
}

/**
 * The save invariant every recipe write must meet: the editor's presence rules
 * plus finite, non-negative numbers and positive yields and ingredient
 * quantities. The editor mirrors it on raw form strings; the hook owns it.
 */
export function isValidRecipe(recipe: RecipeInput): boolean {
  if (!recipe.name || !recipe.shelfLife) return false;
  const hasBom = recipe.ingredients.length > 0;
  if (hasBom && (!recipe.yieldUnit || recipe.yieldQty === undefined)) return false;
  const nonNegative = (value: number) => Number.isFinite(value) && value >= 0;
  if (!nonNegative(recipe.price) || !nonNegative(recipe.qty) || !nonNegative(recipe.target)) {
    return false;
  }
  if (recipe.yieldQty !== undefined && !(Number.isFinite(recipe.yieldQty) && recipe.yieldQty > 0)) {
    return false;
  }
  return recipe.ingredients.every(
    (line) => !!line.ingredientId && Number.isFinite(line.qty) && line.qty > 0
  );
}

/** POS card projection: identity, price, category and swatch only. */
export function toPosProducts(catalogue: CatalogueItem[]): PosProduct[] {
  return catalogue.map(({ id, name, price, category, color }) => ({
    id,
    name,
    price,
    category,
    color,
  }));
}

/** Finished-goods projection: stock screens never see an untracked item. */
export function trackedItems(catalogue: CatalogueItem[]): CatalogueItem[] {
  return catalogue.filter((item) => item.trackedStock);
}
