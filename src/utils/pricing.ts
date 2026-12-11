import type { IngredientStock, Recipe, RecipeCost } from "../types/domain";

export function computeRecipeCost(
  recipe: Recipe,
  ingredients: IngredientStock[]
): RecipeCost {
  const totalCost = recipe.ingredients.reduce((sum, line) => {
    const ingredient = ingredients.find((i) => i.id === line.ingredientId);
    const unitCost = ingredient ? Number(ingredient.unitCost || 0) : 0;
    return sum + unitCost * Number(line.qty || 0);
  }, 0);
  const yieldQty = Number(recipe.yieldQty) || 1;
  return { totalCost, costPerUnit: totalCost / yieldQty };
}

export function suggestedPrice(
  costPerUnit: number,
  targetMarginPercent: number | ""
): number {
  const margin = Math.min(Math.max(Number(targetMarginPercent) || 0, 0), 95) / 100;
  if (margin >= 1) return costPerUnit;
  return costPerUnit / (1 - margin);
}

/** The Pricing Rule input clamps to the same 0–95 range the price formula honours. */
export function clampMarginPercent(value: string | number): number {
  return Math.min(Math.max(parseFloat(String(value)) || 0, 0), 95);
}

export interface RecipePriceSummary {
  /** False when the recipe has no bill of materials, so cost and suggested price are unknown. */
  hasBom: boolean;
  costPerUnit: number;
  suggested: number;
  delta: number;
}

/** One reading of a recipe's cost position, shared by the list table and the compact cards. */
export function recipePriceSummary(
  recipe: Recipe,
  ingredients: IngredientStock[],
  targetMarginPercent: number | ""
): RecipePriceSummary {
  const hasBom = recipe.ingredients.length > 0;
  const { costPerUnit } = computeRecipeCost(recipe, ingredients);
  const suggested = suggestedPrice(costPerUnit, targetMarginPercent);
  return { hasBom, costPerUnit, suggested, delta: Number(recipe.price) - suggested };
}
