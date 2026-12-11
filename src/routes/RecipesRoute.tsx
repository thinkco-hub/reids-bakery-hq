import React from "react";
import { useLocation } from "react-router";
import RecipesList from "../components/recipes/RecipesList";
import { RequireTab } from "../components/RequireAccess";
import {
  useCanViewIngredientCosts,
  useCatalogueSlice,
  useVisibleIngredients,
} from "../store/slices";
import { PATH_BY_TAB } from "../routes";
import { useShell } from "./shell";

export default function RecipesRoute() {
  const { currentUser, openPath } = useShell();
  const { stockItems, pricingRules, updatePricingRule } = useCatalogueSlice();
  const ingredients = useVisibleIngredients();
  const canViewIngredientCosts = useCanViewIngredientCosts();
  const location = useLocation();
  const savedRecipeName = (
    location.state as { savedRecipeName?: string } | null
  )?.savedRecipeName;

  return (
    <RequireTab role={currentUser.role} tab="recipes">
      <RecipesList
        recipes={stockItems}
        ingredients={ingredients}
        canViewIngredientCosts={canViewIngredientCosts}
        pricingRules={pricingRules}
        onEditRule={updatePricingRule}
        onEdit={(recipe) => openPath(`${PATH_BY_TAB.recipes}/${recipe.id}`)}
        onCreate={() => openPath(`${PATH_BY_TAB.recipes}/new`)}
        savedMessage={savedRecipeName ? `${savedRecipeName} saved.` : undefined}
      />
    </RequireTab>
  );
}
