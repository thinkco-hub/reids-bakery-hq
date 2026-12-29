import React, { useState } from "react";
import Button from "../common/Button";
import FinishedGoodsTable from "../inventory/FinishedGoodsTable";
import RawMaterialsTable from "../inventory/RawMaterialsTable";
import RestockChoiceModal from "../inventory/RestockChoiceModal";
import RestockReminders from "../inventory/RestockReminders";
import type {
  IngredientFormData,
  IngredientStock,
  MenuItemStock,
  NavTabId,
  RestockCategory,
  RestockReminder,
  RestockReminderData,
  RestockTarget,
} from "../../types/domain";

interface InventoryViewProps {
  menuInventory: MenuItemStock[];
  ingredients: IngredientStock[];
  restockReminders: RestockReminder[];
  /** Whether the signed-in role may see the Raw Materials (Ingredients) table and the stock toggle. */
  canViewIngredients: boolean;
  /** A stock alert click from the Dashboard: opens the matching restock flow on mount. */
  restockTarget?: RestockTarget;
  onNavClick: (tab: NavTabId) => void;
  onOpenRestock: (category: RestockCategory, itemId?: string) => void;
  onScheduleRun: () => void;
  onAddIngredient: (data: IngredientFormData) => void;
  onUpdateIngredient: (id: string, data: Partial<IngredientStock>) => void;
  onAddReminder: (data: RestockReminderData) => void;
  onToggleReminderDone: (id: string) => void;
}

/** Which stock collection the combined Inventory view is showing. */
type StockView = "menu" | "raw";

export default function InventoryView({
  menuInventory,
  ingredients,
  restockReminders,
  canViewIngredients,
  restockTarget,
  onNavClick,
  onOpenRestock,
  onScheduleRun,
  onAddIngredient,
  onUpdateIngredient,
  onAddReminder,
  onToggleReminderDone,
}: InventoryViewProps) {
  // Menu Items / Raw Materials toggle (combined main Inventory view)
  const [stockView, setStockView] = useState<StockView>(
    restockTarget?.category === "ingredient" && canViewIngredients ? "raw" : "menu"
  );
  // The finished-goods + Restock button opens a choice first: bake it (a run
  // consumes ingredients) or record stock that arrived outside a run.
  const [restockChoice, setRestockChoice] = useState<MenuItemStock | null>(() =>
    restockTarget?.category === "menu"
      ? menuInventory.find((item) => item.id === restockTarget.itemId) ?? null
      : null
  );

  return (
    <div className="space-y-6">
      {/* Header: Menu Items / Raw Materials toggle + Closing Count button */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        {canViewIngredients && (
          <div className="self-center sm:self-auto inline-flex rounded-xl bg-espresso-well p-1 shadow-inner">
            <button
              onClick={() => setStockView("menu")}
              aria-pressed={stockView === "menu"}
              className={`px-4 py-2 text-sm font-bold rounded-lg transition-colors ${
                stockView === "menu"
                  ? "bg-brand-strong text-white shadow-md"
                  : "text-cream/70 hover:text-white"
              }`}
            >
              Menu Items
            </button>
            <button
              onClick={() => setStockView("raw")}
              aria-pressed={stockView === "raw"}
              className={`px-4 py-2 text-sm font-bold rounded-lg transition-colors ${
                stockView === "raw"
                  ? "bg-brand-strong text-white shadow-md"
                  : "text-cream/70 hover:text-white"
              }`}
            >
              Raw Materials
            </button>
          </div>
        )}

        <Button
          variant="cta"
          className="sm:ml-auto"
          onClick={() => onNavClick("inventory-closing-count")}
        >
          Closing Count
        </Button>
      </div>

      {/* Combined stock tables — Menu Items and Raw Materials are toggleable */}
      {stockView === "menu" ? (
        <FinishedGoodsTable
          menuInventory={menuInventory}
          onRestock={(id: string) =>
            setRestockChoice(menuInventory.find((m) => m.id === id) ?? null)
          }
        />
      ) : (
        <RawMaterialsTable
          ingredients={ingredients}
          onRestock={(id: string) => onOpenRestock("ingredient", id)}
          onAdd={onAddIngredient}
          onUpdate={onUpdateIngredient}
        />
      )}

      {restockChoice && (
        <RestockChoiceModal
          itemName={restockChoice.name}
          onDirectRestock={() => {
            const id = restockChoice.id;
            setRestockChoice(null);
            onOpenRestock("menu", id);
          }}
          onScheduleRun={() => {
            setRestockChoice(null);
            onScheduleRun();
          }}
          onClose={() => setRestockChoice(null)}
        />
      )}

      {/* Restock Reminders name raw materials and offer an ingredient picker,
          so they follow the same grant as the table above. */}
      {canViewIngredients && (
        <RestockReminders
          ingredients={ingredients}
          reminders={restockReminders}
          onAdd={onAddReminder}
          onToggleDone={onToggleReminderDone}
        />
      )}
    </div>
  );
}
