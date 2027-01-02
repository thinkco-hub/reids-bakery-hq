import { useCallback, useMemo, useState } from "react";
import { initialCatalogue } from "../data/initialCatalogue";
import {
  initialIngredients,
  initialRestockReminders,
} from "../data/initialInventory";
import { recordAuditEvent } from "../utils/auditLog";
import { DEFAULT_POS_COLOR, isValidRecipe, toPosProducts, trackedItems } from "../utils/catalogue";
import { nextRecordId } from "../utils/ids";
import type {
  CatalogueItem,
  IngredientFormData,
  IngredientStock,
  InventoryCount,
  InventoryItemCategory,
  MenuItemId,
  OrderItem,
  PricingRuleInput,
  PricingRules,
  Quantity,
  Recipe,
  RecipeIngredientLine,
  RecipeInput,
  RestockCategory,
  RestockReminder,
  RestockReminderData,
  User,
} from "../types/domain";

interface UseCatalogueOptions {
  currentUser: User | null;
  /** Seeded collections; a test fixture replaces the values from src/data. */
  catalogue?: CatalogueItem[];
  ingredients?: IngredientStock[];
  restockReminders?: RestockReminder[];
}

/** Owns the menu catalogue and raw-material stock: one record per menu item carries recipe
 *  detail, POS presentation and stock; stock movements target catalogue ids and skip untracked items. */
export function useCatalogue({
  currentUser,
  catalogue: seededCatalogue,
  ingredients: seededIngredients,
  restockReminders: seededRestockReminders,
}: UseCatalogueOptions) {
  const [catalogue, setCatalogue] = useState<CatalogueItem[]>(
    seededCatalogue ?? initialCatalogue
  );
  const [pricingRules, setPricingRules] = useState<PricingRules>({
    targetMarginPercent: 40,
  });
  const [ingredients, setIngredients] = useState<IngredientStock[]>(
    seededIngredients ?? initialIngredients
  );
  const [restockReminders, setRestockReminders] = useState<RestockReminder[]>(
    seededRestockReminders ?? initialRestockReminders
  );

  // Projections live on their own memo: an ingredient-only write must not hand
  // the dependent slices a new stock or POS array.
  const stockItems = useMemo(() => trackedItems(catalogue), [catalogue]);
  const posProducts = useMemo(() => toPosProducts(catalogue), [catalogue]);

  const logInventoryEvent = useCallback(
    (
      action: "inventory.ingredient_added" | "inventory.ingredient_updated" | "inventory.restocked",
      entityId: string,
      details: string
    ) => {
      if (!currentUser) return;
      recordAuditEvent({
        userId: currentUser.id,
        userName: currentUser.name,
        userRole: currentUser.role,
        action,
        entityType: "Inventory",
        entityId,
        details,
      });
    },
    [currentUser]
  );

  // Commands are built once per session; functional updaters keep their identities stable across catalogue writes.
  const commands = useMemo(() => {
    const setMenuQty = (id: string, qty: (prev: Quantity) => Quantity) => {
      setCatalogue((prev) =>
        prev.map((item) =>
          item.id === id && item.trackedStock ? { ...item, qty: qty(item.qty) } : item
        )
      );
    };

    const setIngredientQty = (id: string, qty: (prev: Quantity) => Quantity) => {
      setIngredients((prev) =>
        prev.map((item) => (item.id === id ? { ...item, qty: qty(item.qty) } : item))
      );
    };

    // Deducts the menu items of a delivered order (FR-8). Untracked items have no
    // stock row to move.
    const deductOrderLines = (lines: OrderItem[]) => {
      setCatalogue((prev) => {
        const qtyByItem = new Map<string, number>();
        for (const line of lines) {
          qtyByItem.set(line.menuItemId, (qtyByItem.get(line.menuItemId) ?? 0) + line.qty);
        }
        return prev.map((item) => {
          if (!item.trackedStock) return item;
          const qty = qtyByItem.get(item.id);
          if (qty === undefined) return item;
          return { ...item, qty: Math.max(0, item.qty - qty) };
        });
      });
    };

    // Deducts the ingredients consumed by the batches of a completed run (FR-8).
    const deductRecipeLines = (lines: RecipeIngredientLine[], batches: number) => {
      setIngredients((prev) =>
        prev.map((item) => {
          const line = lines.find((l) => l.ingredientId === item.id);
          if (!line) return item;
          return { ...item, qty: Math.max(0, item.qty - line.qty * batches) };
        })
      );
    };

    // Adds completed production yield to a menu item's stock (FR-8).
    const addMenuStock = (menuItemId: MenuItemId, amount: number) => {
      setMenuQty(menuItemId, (qty) => qty + amount);
    };

    // Applies a resolved count to system stock (FR-4.5).
    const applyCountedQty = (
      itemType: InventoryItemCategory,
      itemId: string,
      countedQty: number
    ) => {
      if (itemType === "menu") {
        setMenuQty(itemId, () => countedQty);
      } else {
        setIngredientQty(itemId, () => countedQty);
      }
    };

    // Bulk-applies pending reconciliation counts (FR-4.5).
    const applyPendingCounts = (pending: InventoryCount[]) => {
      const menuCounts = pending.filter((count) => count.itemType === "menu");
      if (menuCounts.length > 0) {
        setCatalogue((prev) =>
          prev.map((item) => {
            if (!item.trackedStock) return item;
            const count = menuCounts.find((c) => c.itemId === item.id);
            return count ? { ...item, qty: count.countedQty } : item;
          })
        );
      }

      const ingredientCounts = pending.filter((count) => count.itemType === "ingredient");
      if (ingredientCounts.length > 0) {
        setIngredients((prev) =>
          prev.map((item) => {
            const count = ingredientCounts.find((c) => c.itemId === item.id);
            return count ? { ...item, qty: count.countedQty } : item;
          })
        );
      }
    };

    // Adds received stock and its audit entry (FR-1.2).
    const restockItem = (category: RestockCategory, itemId: string, amount: number) => {
      if (!Number.isFinite(amount) || amount <= 0) return;
      const setQty = category === "menu" ? setMenuQty : setIngredientQty;
      setQty(itemId, (qty) => qty + amount);
      logInventoryEvent(
        "inventory.restocked",
        itemId,
        `Restocked ${itemId} (${category}) by ${amount}`
      );
    };

    return {
      deductOrderLines,
      deductRecipeLines,
      addMenuStock,
      applyCountedQty,
      applyPendingCounts,
      restockItem,
    };
  }, [logInventoryEvent]);

  // One memoized slice object; the commands above and both projections keep
  // their identities across unrelated catalogue writes.
  return useMemo(() => {
    // Recipes (FR-1.1, FR-2.x)
    const saveRecipe = (recipe: RecipeInput) => {
      if (!isValidRecipe(recipe)) return;
      const existing = catalogue.find((item) => item.id === recipe.id);
      const savedId = existing
        ? (recipe.id as string)
        : nextRecordId("REC", catalogue.map((item) => item.id), { width: 2 });

      setCatalogue((prev) => {
        if (existing) {
          // A recipe edit rewrites the catalogue record in place; the POS swatch
          // and stock participation belong to the record, not the editor form.
          return prev.map((item) =>
            item.id === recipe.id
              ? {
                  ...(recipe as Recipe),
                  id: item.id,
                  color: item.color,
                  trackedStock: item.trackedStock,
                }
              : item
          );
        }
        return [
          ...prev,
          { ...(recipe as Recipe), id: savedId, color: DEFAULT_POS_COLOR, trackedStock: true },
        ];
      });

      if (currentUser) {
        recordAuditEvent({
          userId: currentUser.id,
          userName: currentUser.name,
          userRole: currentUser.role,
          action: "recipe.saved",
          entityType: "Recipe",
          entityId: savedId,
          details: `${existing ? "Updated" : "Created"} recipe ${savedId} (${recipe.name})`,
        });
      }
    };

    const updatePricingRule = (data: PricingRuleInput) => {
      setPricingRules((prev) => ({
        ...prev,
        targetMarginPercent:
          data.targetMarginPercent === "" ? "" : parseFloat(data.targetMarginPercent) || 0,
      }));
    };

    // Ingredients and restock reminders (FR-1.2)
    const addIngredient = (data: IngredientFormData) => {
      const id = nextRecordId("ING", ingredients.map((item) => item.id), { width: 2 });
      setIngredients((prev) => [...prev, { id, type: "Ingredient", ...data }]);
      logInventoryEvent("inventory.ingredient_added", id, `Added ingredient ${id} (${data.name})`);
    };

    const updateIngredient = (id: string, data: Partial<IngredientStock>) => {
      setIngredients((prev) =>
        prev.map((item) => (item.id === id ? { ...item, ...data } : item))
      );
      logInventoryEvent("inventory.ingredient_updated", id, `Updated ingredient ${id}`);
    };

    const addRestockReminder = (data: RestockReminderData) => {
      setRestockReminders((prev) => [
        ...prev,
        {
          id: nextRecordId("RR", restockReminders.map((reminder) => reminder.id), { width: 3 }),
          done: false,
          ...data,
        },
      ]);
    };

    const toggleReminderDone = (id: string) => {
      setRestockReminders((prev) =>
        prev.map((r) => (r.id === id ? { ...r, done: !r.done } : r))
      );
    };

    return {
      catalogue,
      stockItems,
      posProducts,
      pricingRules,
      saveRecipe,
      updatePricingRule,
      ingredients,
      restockReminders,
      addIngredient,
      updateIngredient,
      addRestockReminder,
      toggleReminderDone,
      ...commands,
    };
  }, [
    catalogue,
    stockItems,
    posProducts,
    pricingRules,
    ingredients,
    restockReminders,
    currentUser,
    logInventoryEvent,
    commands,
  ]);
}
