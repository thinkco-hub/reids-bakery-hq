import { describe, expect, it } from "vitest";
import { runsShortAfterCompletion } from "./production";
import type { IngredientStock, ProductionRun, Recipe } from "../types/domain";

const recipe = (id: string, qtyPerBatch: number): Recipe => ({
  id,
  name: id,
  qty: 0,
  target: 0,
  shelfLife: "",
  type: "Menu Item",
  price: 0,
  category: "Pastries",
  yieldQty: 10,
  yieldUnit: "pcs",
  ingredients: [{ ingredientId: "I-1", qty: qtyPerBatch, unit: "kg" }],
});

const stock: IngredientStock = {
  id: "I-1",
  name: "Flour",
  qty: 10,
  target: 10,
  unit: "kg",
  type: "Ingredient",
  supplier: "",
  unitCost: 0,
};

const run = (
  id: string,
  recipeId: string,
  status: ProductionRun["status"] = "scheduled"
): ProductionRun => ({
  id,
  recipeId,
  plannedQty: 10,
  plannedDate: "2026-12-15",
  notes: "",
  status,
  completedDate: null,
});

describe("runsShortAfterCompletion", () => {
  it("lists only the scheduled runs that stock covers today and would not after", () => {
    const recipes = [recipe("A", 2), recipe("B", 9)];
    const completing = run("PR-001", "A");
    const goesShort = run("PR-002", "B");
    const runs = [
      completing,
      goesShort,
      run("PR-003", "B", "completed"),
      run("PR-004", "A"),
    ];

    expect(runsShortAfterCompletion(completing, recipes[0], runs, recipes, [stock])).toEqual([
      goesShort,
    ]);
  });
});
