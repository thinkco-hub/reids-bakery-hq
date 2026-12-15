import React, { useId, useRef } from "react";
import Modal from "../common/Modal";
import Button from "../common/Button";
import { computeRequiredIngredients, runsShortAfterCompletion } from "../../utils/production";
import type { IngredientStock, ProductionRun, Recipe } from "../../types/domain";

interface CompleteRunDialogProps {
  run: ProductionRun;
  recipe: Recipe;
  /** Every run and recipe, so the dialog can name what the deduction breaks. */
  runs: ProductionRun[];
  recipes: Recipe[];
  ingredients: IngredientStock[];
  onConfirm: () => void;
  onCancel: () => void;
}

/** Confirmation for the one irreversible production action: deducting stock. */
export default function CompleteRunDialog({
  run,
  recipe,
  runs,
  recipes,
  ingredients,
  onConfirm,
  onCancel,
}: CompleteRunDialogProps) {
  const headingId = useId();
  const messageId = useId();
  const cancelRef = useRef<HTMLButtonElement>(null);
  const required = computeRequiredIngredients(run, recipe, ingredients);
  const goesShort = runsShortAfterCompletion(run, recipe, runs, recipes, ingredients);

  return (
    <Modal
      role="alertdialog"
      labelledBy={headingId}
      describedBy={messageId}
      onClose={onCancel}
      initialFocusRef={cancelRef}
      // z-[110] keeps this above the z-[100] run detail card it opens from.
      overlayClassName="z-[110] bg-black/50 backdrop-blur-sm p-4"
      className="bg-white rounded-2xl shadow-2xl w-full max-w-md p-6 md:p-7 animate-fadeIn"
    >
      <h2 id={headingId} className="text-xl font-bold text-ink">
        Complete this run?
      </h2>
      <p id={messageId} className="mt-2 text-sm leading-relaxed text-gray-500">
        Completing {recipe.name} deducts these ingredients from stock now. A completed run cannot be deleted.
      </p>
      <ul className="mt-4 divide-y divide-gray-100 rounded-lg border border-gray-200 text-sm">
        {required.map((line) => (
          <li key={line.ingredientId} className="flex items-baseline justify-between gap-3 px-3 py-2">
            <span className="text-gray-700">{line.name}</span>
            <span className="shrink-0 tabular-nums text-gray-700">
              −{line.requiredQty} {line.unit}
            </span>
          </li>
        ))}
      </ul>
      {goesShort.length > 0 ? (
        <div className="mt-4">
          <p className="text-sm font-medium text-red-700">
            {goesShort.length === 1
              ? "1 other scheduled run will become Insufficient Stock"
              : `${goesShort.length} other scheduled runs will become Insufficient Stock`}
          </p>
          <ul className="mt-1 text-sm text-gray-600">
            {goesShort.map((other) => {
              const otherRecipe = recipes.find((candidate) => candidate.id === other.recipeId);
              return (
                <li key={other.id}>
                  {otherRecipe ? otherRecipe.name : other.recipeId} ({other.plannedDate})
                </li>
              );
            })}
          </ul>
        </div>
      ) : (
        <p className="mt-4 text-sm text-gray-500">No other scheduled run is affected.</p>
      )}
      <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Button ref={cancelRef} variant="secondary" size="lg" className="w-full sm:w-auto" onClick={onCancel}>
          Cancel
        </Button>
        <Button size="lg" className="w-full sm:w-auto" onClick={onConfirm}>
          Complete run
        </Button>
      </div>
    </Modal>
  );
}
