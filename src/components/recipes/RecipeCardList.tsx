import React from "react";
import { formatMoney } from "../../utils/money";
import { recipePriceSummary } from "../../utils/pricing";
import EmptyState from "../common/EmptyState";
import Button from "../common/Button";
import type { IngredientStock, Recipe } from "../../types/domain";

interface RecipeCardListProps {
  /** Already filtered by the search field; empty means no rows to show. */
  recipes: Recipe[];
  ingredients: IngredientStock[];
  canViewIngredientCosts: boolean;
  targetMarginPercent: number | "";
  search: string;
  onClearSearch: () => void;
  onCreate: () => void;
  onEdit: (recipe: Recipe) => void;
}

/**
 * Compact (≤768px viewport) representation of the recipes table, mirroring the
 * inventory card lists. Every field sits on the card face, so the Edit action
 * never scrolls out of reach.
 */
export default function RecipeCardList({
  recipes,
  ingredients,
  canViewIngredientCosts,
  targetMarginPercent,
  search,
  onClearSearch,
  onCreate,
  onEdit,
}: RecipeCardListProps) {
  return (
    <div className="hidden max-[769px]:grid gap-3 mb-6">
      {recipes.length === 0 ? (
        <div className="bg-white rounded-lg border border-gray-200">
          <EmptyState
            title={search ? "No recipes match your search." : "No recipes yet."}
            hint={search ? undefined : "Create one to see live COGS and pricing."}
            action={
              search ? (
                <Button size="sm" variant="ghostBrand" onClick={onClearSearch}>
                  Clear search
                </Button>
              ) : (
                <Button size="sm" onClick={onCreate}>
                  + New Recipe
                </Button>
              )
            }
          />
        </div>
      ) : (
        recipes.map((recipe) => {
          const { hasBom, costPerUnit, suggested, delta } = recipePriceSummary(
            recipe,
            ingredients,
            targetMarginPercent
          );
          const ingredientCount = recipe.ingredients.length;
          return (
            <article
              key={recipe.id}
              className="bg-white rounded-lg border border-gray-200 shadow-sm px-4 py-3.5"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-semibold text-ink truncate" title={recipe.name}>
                    {recipe.name}
                  </p>
                  <p className="text-xs font-medium text-gray-500 mt-0.5">
                    Yield {recipe.yieldQty} {recipe.yieldUnit}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-lg font-bold text-ink leading-tight tabular-nums">
                    {formatMoney(recipe.price)}
                  </p>
                  <p className="text-xs font-medium text-gray-500">actual price</p>
                  {canViewIngredientCosts && hasBom && (
                    <p
                      className={`mt-1 text-xs font-bold tabular-nums ${
                        delta >= 0 ? "text-green-700" : "text-red-700"
                      }`}
                    >
                      {delta >= 0 ? "+" : ""}
                      {formatMoney(delta)} {delta >= 0 ? "over" : "under"} suggested
                    </p>
                  )}
                </div>
              </div>
              <div className="mt-2.5 flex flex-wrap items-center gap-2">
                <span className="text-xs text-gray-600">
                  {ingredientCount === 0
                    ? "No ingredients"
                    : `${ingredientCount} ingredient${ingredientCount === 1 ? "" : "s"}`}
                </span>
                {canViewIngredientCosts && hasBom && (
                  <>
                    <span className="text-xs text-gray-600">
                      Cost {formatMoney(costPerUnit)}
                    </span>
                    <span className="text-xs text-gray-600">
                      Suggested{" "}
                      <span className="font-bold text-brand-strong">
                        {formatMoney(suggested)}
                      </span>
                    </span>
                  </>
                )}
                <Button
                  size="sm"
                  variant="ghostBrand"
                  onClick={() => onEdit(recipe)}
                  aria-label={`Edit ${recipe.name}`}
                  className="ml-auto min-h-[2.75rem]"
                >
                  Edit
                </Button>
              </div>
            </article>
          );
        })
      )}
    </div>
  );
}
