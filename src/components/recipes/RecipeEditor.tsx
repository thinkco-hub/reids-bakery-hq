import React, { useEffect, useId, useRef, useState } from "react";
import SelectField from "../common/SelectField";
import Button from "../common/Button";
import DeleteConfirmDialog from "../common/DeleteConfirmDialog";
import { Cancel01Icon } from "../icons";
import { parseFormNumber } from "../../utils/catalogue";
import { formatMoney } from "../../utils/money";
import { computeRecipeCost, suggestedPrice } from "../../utils/pricing";
import type { FormEvent } from "react";
import type {
  IngredientStock,
  PosItemCategory,
  PricingRules,
  Recipe,
  RecipeInput,
} from "../../types/domain";

let nextRowKey = 1;
const emptyLine = () => ({
  key: `line-${nextRowKey++}`,
  ingredientId: "",
  qty: "",
  unit: "",
});

const clampMargin = (value: number) => Math.min(Math.max(value, 0), 95);

const TIER_LABELS = ["Conservative", "Standard", "Premium"];

const CATEGORY_OPTIONS: PosItemCategory[] = ["Pastries", "Bread", "Cakes", "Drinks"];

interface RecipeEditorProps {
  recipe: Recipe | null;
  ingredients: IngredientStock[];
  /** The bill of materials needs an ingredient's identity, not its cost, so the cost panel is gated separately. */
  canViewIngredientCosts: boolean;
  pricingRules: PricingRules;
  onCancel: () => void;
  onSave: (recipe: RecipeInput) => void;
}

/** Editor form state: numeric fields are raw strings while typing. */
type RecipeEditorForm = Omit<RecipeInput, "yieldQty" | "ingredients" | "price" | "qty" | "target"> & {
  yieldQty: string | number;
  price: string | number;
  qty: string | number;
  target: string | number;
  ingredients: Array<{ key: string; ingredientId: string; qty: string | number; unit: string }>;
};

/** The same required set gates the Save button and explains a blocked submit. */
const missingFields = (
  form: RecipeEditorForm,
  hasBom: boolean,
  ingredients: IngredientStock[]
) => {
  const missing: Array<{ key: string; label: string }> = [];
  if (!form.name) missing.push({ key: "name", label: "a recipe name" });
  const price = parseFormNumber(form.price);
  if (form.price === "") missing.push({ key: "price", label: "a price" });
  else if (price === null || price < 0)
    missing.push({ key: "price", label: "a price of 0 or more" });
  const qty = parseFormNumber(form.qty);
  if (form.qty === "") missing.push({ key: "qty", label: "an initial quantity" });
  else if (qty === null || qty < 0)
    missing.push({ key: "qty", label: "an initial quantity of 0 or more" });
  const target = parseFormNumber(form.target);
  if (form.target === "") missing.push({ key: "target", label: "a target stock" });
  else if (target === null || target < 0)
    missing.push({ key: "target", label: "a target stock of 0 or more" });
  if (!form.shelfLife) missing.push({ key: "shelfLife", label: "a shelf life" });
  const yieldQty = parseFormNumber(form.yieldQty);
  if (hasBom && form.yieldQty === "") {
    missing.push({ key: "yieldQty", label: "a yield quantity" });
  } else if (form.yieldQty !== "" && (yieldQty === null || yieldQty <= 0)) {
    missing.push({ key: "yieldQty", label: "a yield quantity greater than 0" });
  }
  if (hasBom && !form.yieldUnit) missing.push({ key: "yieldUnit", label: "a yield unit" });
  form.ingredients.forEach((line) => {
    const name = ingredients.find((i) => i.id === line.ingredientId)?.name;
    if (line.ingredientId && line.qty === "") {
      missing.push({
        key: `qty-${line.key}`,
        label: name ? `a quantity for ${name}` : "a quantity for every ingredient",
      });
    } else if (line.ingredientId) {
      const lineQty = parseFormNumber(line.qty);
      if (lineQty === null || lineQty <= 0) {
        missing.push({
          key: `qty-${line.key}`,
          label: name
            ? `a quantity greater than 0 for ${name}`
            : "a quantity greater than 0 for every ingredient",
        });
      }
    } else if (line.qty !== "") {
      missing.push({ key: `ingredient-${line.key}`, label: "an ingredient for every quantity" });
    }
  });
  return missing;
};

export default function RecipeEditor({
  recipe,
  ingredients,
  canViewIngredientCosts,
  pricingRules,
  onCancel,
  onSave,
}: RecipeEditorProps) {
  const isNew = !recipe;
  const nameFieldId = useId();
  const categoryFieldId = useId();
  const priceFieldId = useId();
  const qtyFieldId = useId();
  const targetFieldId = useId();
  const shelfLifeFieldId = useId();
  const yieldQtyFieldId = useId();
  const yieldUnitFieldId = useId();
  const [form, setForm] = useState<RecipeEditorForm>(() =>
    recipe
      ? {
          ...recipe,
          ingredients: recipe.ingredients.map((line) => ({
            ...line,
            key: `line-${nextRowKey++}`,
          })),
          yieldQty: recipe.yieldQty ?? "",
          yieldUnit: recipe.yieldUnit ?? "pcs",
        }
      : {
          id: null,
          name: "",
          type: "Menu Item",
          category: "Pastries",
          price: "",
          qty: "",
          target: "",
          shelfLife: "",
          yieldQty: "",
          yieldUnit: "pcs",
          ingredients: [],
        }
  );
  const [formError, setFormError] = useState<{ message: string; fields: string[] } | null>(
    null
  );
  const formErrorId = useId();
  const missingId = useId();
  const formErrorRef = useRef<HTMLParagraphElement>(null);
  const initialForm = useRef(JSON.stringify(form));
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  // A yield is required exactly while the recipe has a bill of materials.
  const hasBom = form.ingredients.some((line) => line.ingredientId && line.qty !== "");
  const missing = missingFields(form, hasBom, ingredients);

  const requestCancel = () => {
    if (JSON.stringify(form) === initialForm.current) onCancel();
    else setConfirmDiscard(true);
  };

  useEffect(() => {
    if (!formError) return;
    formErrorRef.current?.scrollIntoView({ block: "center" });
    formErrorRef.current?.focus();
  }, [formError]);

  const [marginTiers, setMarginTiers] = useState<Array<number | "">>(() => {
    const base = Number(pricingRules.targetMarginPercent) || 40;
    return [clampMargin(base - 10), clampMargin(base), clampMargin(base + 10)];
  });

  const updateMarginTier = (idx: number, value: string) => {
    setMarginTiers((prev) =>
      prev.map((m, i) => (i === idx ? (value === "" ? "" : clampMargin(parseFloat(value) || 0)) : m))
    );
  };

  const updateField = (
    field: "name" | "price" | "qty" | "target" | "shelfLife" | "yieldUnit" | "yieldQty",
    value: string
  ) => setForm((prev) => ({ ...prev, [field]: value }));

  const updateCategory = (value: PosItemCategory) =>
    setForm((prev) => ({ ...prev, category: value }));

  const updateLine = (idx: number, field: "ingredientId" | "qty" | "unit", value: string) => {
    setForm((prev) => ({
      ...prev,
      ingredients: prev.ingredients.map((line, i) =>
        i === idx ? { ...line, [field]: value } : line
      ),
    }));
  };

  const addLine = () =>
    setForm((prev) => ({ ...prev, ingredients: [...prev.ingredients, emptyLine()] }));

  const removeLine = (idx: number) =>
    setForm((prev) => ({ ...prev, ingredients: prev.ingredients.filter((_, i) => i !== idx) }));

  const normalizedForCalc = {
    ...form,
    id: form.id || "",
    yieldQty: parseFloat(String(form.yieldQty)) || 0,
    ingredients: form.ingredients
      .filter((l) => l.ingredientId)
      .map((l) => ({
        ingredientId: l.ingredientId,
        qty: parseFloat(String(l.qty)) || 0,
        unit: l.unit,
      })),
  } as Recipe;
  const { totalCost, costPerUnit } = computeRecipeCost(normalizedForCalc, ingredients);

  const joinLabels = (labels: string[]) =>
    labels.length === 1 ? labels[0] : `${labels.slice(0, -1).join(", ")} and ${labels[labels.length - 1]}`;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleanIngredients = form.ingredients
      .filter((l) => l.ingredientId && l.qty !== "")
      .map((l) => ({
        ingredientId: l.ingredientId,
        qty: parseFormNumber(l.qty) ?? 0,
        unit: l.unit,
      }));
    if (missing.length > 0) {
      setFormError({
        message: `Recipe not saved — add ${joinLabels(missing.map((m) => m.label))}.`,
        fields: missing.map((m) => m.key),
      });
      return;
    }
    setFormError(null);
    const hasYield = form.yieldQty !== "" && !!form.yieldUnit;

    onSave({
      id: form.id,
      name: form.name,
      type: "Menu Item",
      category: form.category,
      price: parseFormNumber(form.price) ?? 0,
      qty: parseFormNumber(form.qty) ?? 0,
      target: parseFormNumber(form.target) ?? 0,
      shelfLife: form.shelfLife,
      yieldQty: hasYield ? parseFormNumber(form.yieldQty) ?? 0 : undefined,
      yieldUnit: hasYield ? form.yieldUnit : undefined,
      ingredients: cleanIngredients,
    });
  };

  const invalidField = (key: string) => formError?.fields.includes(key) || undefined;
  const describedBy = formError ? formErrorId : undefined;

  return (
    <div className="max-w-6xl mx-auto animate-fadeIn pb-40 lg:pb-10 w-full">
      <nav aria-label="Breadcrumb" className="mb-6">
        <ol className="flex items-center text-[0.9375rem] text-gray-500 font-medium tracking-wide">
          <li>
            <button
              onClick={requestCancel}
              className="-my-2 py-2 hover:text-brand-strong transition-colors"
            >
              Recipes
            </button>
          </li>
          <li aria-hidden="true" className="mx-2 text-gray-500">&gt;</li>
          <li aria-current="page" className="text-ink font-bold">{isNew ? "New Recipe" : "Edit Recipe"}</li>
        </ol>
      </nav>

      <form onSubmit={handleSubmit} noValidate>
        {formError && (
          <p
            id={formErrorId}
            ref={formErrorRef}
            tabIndex={-1}
            role="alert"
            className="mb-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700"
          >
            {formError.message}
          </p>
        )}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-6">
            <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6">
              <h2 className="text-lg font-bold text-ink mb-4">Recipe Details</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label htmlFor={nameFieldId} className="block text-sm font-semibold text-gray-700 mb-1">Recipe Name</label>
                  <input
                    id={nameFieldId}
                    type="text"
                    value={form.name}
                    onChange={(e) => updateField("name", e.target.value)}
                    aria-invalid={invalidField("name")}
                    aria-describedby={describedBy}
                    className="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-brand-strong focus:border-brand-strong outline-none text-gray-800"
                    required
                  />
                </div>
                <div>
                  <label htmlFor={categoryFieldId} className="block text-sm font-semibold text-gray-700 mb-1">Category</label>
                  <SelectField
                    id={categoryFieldId}
                    value={form.category}
                    onChange={(e) => updateCategory(e.target.value as PosItemCategory)}
                    className="w-full pl-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-brand-strong focus:border-brand-strong outline-none text-gray-800"
                  >
                    {CATEGORY_OPTIONS.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </SelectField>
                </div>
                <div>
                  <label htmlFor={priceFieldId} className="block text-sm font-semibold text-gray-700 mb-1">Price</label>
                  <input
                    id={priceFieldId}
                    type="number"
                    min="0"
                    step="any"
                    value={form.price}
                    onChange={(e) => updateField("price", e.target.value)}
                    aria-invalid={invalidField("price")}
                    aria-describedby={describedBy}
                    className="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-brand-strong focus:border-brand-strong outline-none text-gray-800"
                    required
                  />
                  {canViewIngredientCosts && (
                    <p className="mt-1 text-xs text-gray-500">
                      {hasBom ? (
                        <>
                          Cost/unit {formatMoney(costPerUnit)} · Suggested{" "}
                          <span className="font-bold text-brand-strong">
                            {formatMoney(suggestedPrice(costPerUnit, pricingRules.targetMarginPercent))}
                          </span>
                        </>
                      ) : (
                        "Not costed yet — add ingredients."
                      )}
                    </p>
                  )}
                </div>
                <div>
                  <label htmlFor={qtyFieldId} className="block text-sm font-semibold text-gray-700 mb-1">Initial Qty on Hand</label>
                  <input
                    id={qtyFieldId}
                    type="number"
                    min="0"
                    step="any"
                    value={form.qty}
                    onChange={(e) => updateField("qty", e.target.value)}
                    aria-invalid={invalidField("qty")}
                    aria-describedby={describedBy}
                    className="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-brand-strong focus:border-brand-strong outline-none text-gray-800"
                    required
                  />
                </div>
                <div>
                  <label htmlFor={targetFieldId} className="block text-sm font-semibold text-gray-700 mb-1">Target Stock</label>
                  <input
                    id={targetFieldId}
                    type="number"
                    min="0"
                    step="any"
                    value={form.target}
                    onChange={(e) => updateField("target", e.target.value)}
                    aria-invalid={invalidField("target")}
                    aria-describedby={describedBy}
                    className="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-brand-strong focus:border-brand-strong outline-none text-gray-800"
                    required
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor={shelfLifeFieldId} className="block text-sm font-semibold text-gray-700 mb-1">Shelf Life</label>
                  <input
                    id={shelfLifeFieldId}
                    type="text"
                    placeholder="e.g. 24 Hours"
                    value={form.shelfLife}
                    onChange={(e) => updateField("shelfLife", e.target.value)}
                    aria-invalid={invalidField("shelfLife")}
                    aria-describedby={describedBy}
                    className="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-brand-strong focus:border-brand-strong outline-none text-gray-800"
                    required
                  />
                </div>
                <div className="sm:col-span-2 grid grid-cols-2 gap-4">
                  <div>
                    <label htmlFor={yieldQtyFieldId} className="block text-sm font-semibold text-gray-700 mb-1">
                      Yield Qty <span className="text-gray-500 font-normal">(if made in batches)</span>
                    </label>
                    <input
                      id={yieldQtyFieldId}
                      type="number"
                      min="0"
                      step="any"
                      value={form.yieldQty}
                      onChange={(e) => updateField("yieldQty", e.target.value)}
                      aria-invalid={invalidField("yieldQty")}
                      aria-describedby={describedBy}
                      required={hasBom}
                      className="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-brand-strong focus:border-brand-strong outline-none text-gray-800"
                    />
                  </div>
                  <div>
                    <label htmlFor={yieldUnitFieldId} className="block text-sm font-semibold text-gray-700 mb-1">Yield Unit</label>
                    <input
                      id={yieldUnitFieldId}
                      type="text"
                      value={form.yieldUnit}
                      onChange={(e) => updateField("yieldUnit", e.target.value)}
                      aria-invalid={invalidField("yieldUnit")}
                      aria-describedby={describedBy}
                      required={hasBom}
                      className="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-brand-strong focus:border-brand-strong outline-none text-gray-800"
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6">
              <div className="flex justify-between items-center mb-4">
                <div>
                  <h3 className="text-lg font-bold text-ink">Ingredients (per batch)</h3>
                  <p className="text-xs text-gray-500 font-medium mt-0.5">
                    Optional — leave empty for simple items with no BOM.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={addLine}
                  className="-my-2 py-2 text-sm font-bold text-brand-strong hover:underline"
                >
                  + Add Ingredient
                </button>
              </div>
              <div className="space-y-3">
                {form.ingredients.map((line, idx) => {
                  const ingredient = ingredients.find((i) => i.id === line.ingredientId);
                  return (
                    <div key={line.key} className="flex flex-col gap-3 sm:flex-row sm:items-center">
                      <SelectField
                        value={line.ingredientId}
                        onChange={(e) => {
                          const selected = ingredients.find((i) => i.id === e.target.value);
                          updateLine(idx, "ingredientId", e.target.value);
                          if (selected) updateLine(idx, "unit", selected.unit);
                        }}
                        aria-label={`Ingredient ${idx + 1}`}
                        wrapperClassName="flex-1 w-full"
                        className="w-full pl-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-brand-strong focus:border-brand-strong outline-none text-gray-800"
                      >
                        <option value="">Select ingredient...</option>
                        {ingredients.map((i) => (
                          <option key={i.id} value={i.id}>
                            {i.name}
                          </option>
                        ))}
                      </SelectField>
                      <div className="flex items-center gap-2 sm:flex-none">
                        <input
                          type="number"
                          min="0"
                          step="any"
                          placeholder="Qty"
                          aria-label={`Quantity for ingredient ${idx + 1}`}
                          value={line.qty}
                          onChange={(e) => updateLine(idx, "qty", e.target.value)}
                          className="w-full flex-1 sm:w-28 sm:flex-none px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-brand-strong focus:border-brand-strong outline-none text-gray-800"
                        />
                        <span className="w-12 shrink-0 text-sm text-gray-500 font-medium sm:w-16">
                          {ingredient?.unit || line.unit || ""}
                        </span>
                        <button
                          type="button"
                          onClick={() => removeLine(idx)}
                          className="ml-auto inline-flex min-h-11 min-w-11 items-center justify-center text-gray-500 hover:text-red-500 p-2 transition-colors sm:ml-0"
                          title="Remove"
                          aria-label={`Remove ingredient ${idx + 1}`}
                        >
                          <Cancel01Icon className="w-5 h-5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="lg:col-span-1 flex flex-col gap-6 lg:sticky lg:top-4 lg:max-h-[calc(100dvh-2rem)]">
            {/* Both figures in this card come from ingredient unit costs. */}
            {canViewIngredientCosts && (
              <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6 lg:min-h-0 lg:overflow-y-auto">
                <h3 className="text-lg font-bold text-ink mb-4">Live Cost Summary</h3>
                {hasBom ? (
                  <>
                    <div className="space-y-3 text-sm">
                  <div className="flex justify-between text-gray-600 font-medium">
                    <span>Total Batch Cost</span>
                    <span className="text-ink">{formatMoney(totalCost)}</span>
                  </div>
                  <div className="flex justify-between text-gray-600 font-medium border-b border-gray-200 pb-3">
                    <span>Cost per Unit</span>
                    <span className="text-ink">{formatMoney(costPerUnit)}</span>
                  </div>
                </div>

                <div className="mt-5 pt-5 border-t border-gray-200">
                  <h4 className="text-sm font-bold text-ink mb-3">
                    Suggested Prices <span className="text-gray-500 font-normal">(customizable margin)</span>
                  </h4>
                  <div className="space-y-3">
                    {marginTiers.map((margin, idx) => {
                      const tierPrice = suggestedPrice(costPerUnit, margin);
                      return (
                        <div
                          key={idx}
                          className="flex items-center justify-between gap-3 bg-cream border border-caramel/60 rounded-lg px-3 py-2.5"
                        >
                          <div>
                            <p className="text-xs font-bold text-espresso/70 uppercase tracking-wide">
                              {TIER_LABELS[idx]}
                            </p>
                            <div className="flex items-center gap-1 mt-1">
                              <input
                                type="number"
                                min="0"
                                max="95"
                                aria-label={`${TIER_LABELS[idx]} margin percent`}
                                value={margin}
                                onChange={(e) => updateMarginTier(idx, e.target.value)}
                                className="w-14 px-1.5 py-1 border border-gray-300 rounded text-xs font-bold text-gray-800 text-right focus:ring-2 focus:ring-brand-strong focus:border-brand-strong outline-none"
                              />
                              <span className="text-xs text-gray-500 font-medium">% margin</span>
                            </div>
                          </div>
                          <span className="text-lg font-bold text-brand-strong">{formatMoney(tierPrice)}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
                  </>
                ) : (
                  <p className="text-sm text-gray-500">
                    Not costed yet — add ingredients to calculate.
                  </p>
                )}
              </div>
            )}

            <div className="fixed inset-x-0 bottom-0 z-10 border-t border-gray-200 bg-cream/95 px-4 py-3 backdrop-blur-sm md:px-8 lg:static lg:z-auto lg:shrink-0 lg:border-0 lg:bg-transparent lg:p-0 lg:backdrop-blur-none">
              {missing.length > 0 && (
                <p id={missingId} className="mb-2 text-xs font-medium text-gray-600">
                  Add {joinLabels(missing.map((m) => m.label))} to save.
                </p>
              )}
              <div className="flex gap-3">
                <Button
                  type="button"
                  variant="secondary"
                  size="lg"
                  className="flex-1"
                  onClick={requestCancel}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  size="lg"
                  className="flex-1"
                  disabled={missing.length > 0}
                  aria-describedby={missing.length > 0 ? missingId : undefined}
                >
                  Save Recipe
                </Button>
              </div>
            </div>
          </div>
        </div>
      </form>

      {confirmDiscard && (
        <DeleteConfirmDialog
          title="Discard changes?"
          message="Your edits to this recipe will be lost."
          confirmLabel="Discard"
          onConfirm={onCancel}
          onCancel={() => setConfirmDiscard(false)}
        />
      )}
    </div>
  );
}
