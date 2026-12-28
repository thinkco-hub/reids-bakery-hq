import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { initialUsers } from "../data/initialUsers";
import { getAuditLog } from "../utils/auditLog";
import { useProduction } from "./useProduction";
import type { ProductionRun, Recipe } from "../types/domain";

const admin = initialUsers.find((u) => u.email === "admin@rbc.test") ?? initialUsers[0];

const CROISSANT: Recipe = {
  id: "B-101",
  name: "Butter Croissants",
  type: "Menu Item",
  category: "Pastries",
  price: 120,
  qty: 10,
  target: 20,
  shelfLife: "24 Hours",
  yieldQty: 30,
  yieldUnit: "pcs",
  ingredients: [{ ingredientId: "ING-01", qty: 4, unit: "kg" }],
};

const seedRun = (id: string): ProductionRun => ({
  id,
  recipeId: "B-101",
  plannedQty: 30,
  plannedDate: "2026-11-01",
  notes: "",
  status: "scheduled",
  completedDate: null,
});

const RUN = {
  recipeId: "B-101",
  plannedQty: 30,
  plannedDate: "2026-11-02",
  notes: "",
};

describe("completeProductionRun idempotence", () => {
  it("completes a run once even when called twice", () => {
    const deductRecipeLines = vi.fn();
    const addMenuStock = vi.fn();
    const view = renderHook(() =>
      useProduction({
        recipes: [CROISSANT],
        deductRecipeLines,
        addMenuStock,
        currentUser: admin,
        productionRuns: [seedRun("PR-001")],
      })
    );

    act(() => view.result.current.completeProductionRun("PR-001"));
    act(() => view.result.current.completeProductionRun("PR-001"));

    expect(deductRecipeLines).toHaveBeenCalledTimes(1);
    expect(deductRecipeLines).toHaveBeenCalledWith(CROISSANT.ingredients, 1);
    expect(addMenuStock).toHaveBeenCalledTimes(1);
    expect(addMenuStock).toHaveBeenCalledWith("B-101", 30);
    expect(
      getAuditLog().filter((entry) => entry.action === "production.run_completed")
    ).toHaveLength(1);
    expect(view.result.current.productionRuns[0]).toMatchObject({
      status: "completed",
      batches: 1,
      actualYield: 30,
    });
  });
});

describe("scheduleProductionRun", () => {
  it("does not give a live run's number to a new run after a delete", () => {
    const view = renderHook(() =>
      useProduction({
        recipes: [],
        deductRecipeLines: vi.fn(),
        addMenuStock: vi.fn(),
        currentUser: admin,
        productionRuns: [seedRun("PR-001"), seedRun("PR-002")],
      })
    );

    act(() => view.result.current.scheduleProductionRun(RUN));
    expect(view.result.current.productionRuns.map((run) => run.id)).toEqual([
      "PR-001",
      "PR-002",
      "PR-003",
    ]);

    act(() => view.result.current.deleteProductionRun("PR-001"));
    act(() => view.result.current.scheduleProductionRun(RUN));

    expect(view.result.current.productionRuns.map((run) => run.id)).toEqual([
      "PR-002",
      "PR-003",
      "PR-004",
    ]);
  });
});
