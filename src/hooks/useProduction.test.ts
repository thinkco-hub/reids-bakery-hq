import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { initialUsers } from "../data/initialUsers";
import { useProduction } from "./useProduction";
import type { ProductionRun } from "../types/domain";

const admin = initialUsers.find((u) => u.email === "admin@rbc.test") ?? initialUsers[0];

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
