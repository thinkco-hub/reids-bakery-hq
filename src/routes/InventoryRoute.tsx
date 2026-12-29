import React, { useState } from "react";
import { useLocation } from "react-router";
import InventoryView from "../components/views/InventoryView";
import RestockModal from "../components/inventory/RestockModal";
import Toast from "../components/common/Toast";
import { useAnnounce } from "../components/common/Announcer";
import { RequireTab } from "../components/RequireAccess";
import {
  useCanViewIngredients,
  useCatalogueSlice,
  useVisibleIngredients,
} from "../store/slices";
import { useShell } from "./shell";
import type { RestockCategory, RestockModalState, RestockTarget } from "../types/domain";

const EMPTY_RESTOCK_MODAL: RestockModalState = {
  isOpen: false,
  category: "menu",
  selectedItemId: "",
  amountToAdd: "",
};

export default function InventoryRoute() {
  const { currentUser, goToTab } = useShell();
  const {
    stockItems,
    restockReminders,
    restockItem,
    addIngredient,
    updateIngredient,
    addRestockReminder,
    toggleReminderDone,
  } = useCatalogueSlice();
  const canViewIngredients = useCanViewIngredients();
  const visibleIngredients = useVisibleIngredients();
  const announce = useAnnounce();
  const location = useLocation();
  const requestedTarget = (
    location.state as { restockTarget?: RestockTarget } | null
  )?.restockTarget;
  const restockTarget =
    requestedTarget?.category === "ingredient"
      ? visibleIngredients.some((item) => item.id === requestedTarget.itemId)
        ? requestedTarget
        : undefined
      : requestedTarget?.category === "menu"
        ? stockItems.some((item) => item.id === requestedTarget.itemId)
          ? requestedTarget
          : undefined
        : undefined;
  const [restockModal, setRestockModal] = useState<RestockModalState>(() =>
    restockTarget?.category === "ingredient"
      ? {
          isOpen: true,
          category: "ingredient",
          selectedItemId: restockTarget.itemId,
          amountToAdd: "",
        }
      : EMPTY_RESTOCK_MODAL
  );
  const [toast, setToast] = useState<string | null>(null);

  const restockItems = restockModal.category === "menu" ? stockItems : visibleIngredients;
  const isRestockConfirmDisabled =
    !restockModal.selectedItemId ||
    !restockModal.amountToAdd ||
    parseInt(restockModal.amountToAdd) <= 0;

  const openRestock = (category: RestockCategory, itemId = "") => {
    const items = category === "menu" ? stockItems : visibleIngredients;
    setRestockModal({
      isOpen: true,
      category,
      selectedItemId: itemId || items[0]?.id || "",
      amountToAdd: "",
    });
  };

  const handleRestockQuickAdd = (delta: number) => {
    setRestockModal((prev) => ({
      ...prev,
      amountToAdd: (parseInt(prev.amountToAdd || "0") + delta).toString(),
    }));
  };

  const closeRestockModal = () => setRestockModal(EMPTY_RESTOCK_MODAL);

  const confirmRestock = () => {
    const amount = parseInt(restockModal.amountToAdd);
    if (isNaN(amount) || amount <= 0) return;
    const item = restockItems.find((entry) => entry.id === restockModal.selectedItemId);
    restockItem(restockModal.category, restockModal.selectedItemId, amount);
    if (item) {
      const message = `Restocked ${item.name} by ${amount}.`;
      announce(message);
      setToast(message);
    }
    closeRestockModal();
  };

  return (
    <RequireTab role={currentUser.role} tab="inventory">
      <InventoryView
        menuInventory={stockItems}
        ingredients={visibleIngredients}
        restockReminders={restockReminders}
        canViewIngredients={canViewIngredients}
        restockTarget={restockTarget}
        onNavClick={goToTab}
        onOpenRestock={openRestock}
        onScheduleRun={() => goToTab("production-runs")}
        onAddIngredient={addIngredient}
        onUpdateIngredient={updateIngredient}
        onAddReminder={addRestockReminder}
        onToggleReminderDone={toggleReminderDone}
      />

      {restockModal.isOpen && (
        <RestockModal
          modal={restockModal}
          items={restockItems}
          onItemChange={(itemId) =>
            setRestockModal((prev) => ({ ...prev, selectedItemId: itemId }))
          }
          onAmountChange={(amount) =>
            setRestockModal((prev) => ({ ...prev, amountToAdd: amount }))
          }
          onQuickAdd={handleRestockQuickAdd}
          onClose={closeRestockModal}
          onConfirm={confirmRestock}
          disabled={isRestockConfirmDisabled}
        />
      )}

      {toast && <Toast message={toast} onClose={() => setToast(null)} />}
    </RequireTab>
  );
}
