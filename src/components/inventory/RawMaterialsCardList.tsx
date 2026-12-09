import React from "react";
import StockStatusBadge from "./StockStatusBadge";
import EmptyState from "../common/EmptyState";
import Button from "../common/Button";
import { ChevronDownIcon } from "../icons";
import { formatMoney } from "../../utils/money";
import { STOCK_STATUS_LABELS } from "../../utils/status";
import type { IngredientStock, StockStatus } from "../../types/domain";

interface RawMaterialsCardListProps {
  groups: Array<{ status: StockStatus; items: IngredientStock[] }>;
  statusFilter: "all" | StockStatus;
  search: string;
  onClearSearch: () => void;
  onRestock: (itemId: string) => void;
  onEdit: (item: IngredientStock) => void;
  onAdd: () => void;
}

/**
 * Compact (≤768px viewport) representation of the raw-materials table:
 * the face carries identity, stock and supplier; the native details toggle
 * reveals the reorder threshold, unit cost and the row actions.
 */
export default function RawMaterialsCardList({
  groups,
  statusFilter,
  search,
  onClearSearch,
  onRestock,
  onEdit,
  onAdd,
}: RawMaterialsCardListProps) {
  return (
    <div className="hidden max-[769px]:grid gap-3 mb-6 md:mb-8">
      {groups.length === 0 ? (
        <div className="bg-white rounded-lg border border-gray-200">
          <EmptyState
            title={search ? "No ingredients match your search." : "No raw materials in this view."}
            hint={search ? undefined : "Add an ingredient to track its stock, cost and supplier."}
            action={
              search ? (
                <Button size="sm" variant="ghostBrand" onClick={onClearSearch}>
                  Clear search
                </Button>
              ) : (
                <Button size="sm" onClick={onAdd}>
                  + Add Ingredient
                </Button>
              )
            }
          />
        </div>
      ) : (
        groups.map((group) => (
          <div key={group.status} className="grid gap-3">
            {statusFilter === "all" && (
              <p className="px-1 pt-1 text-xs font-bold uppercase tracking-wider text-gray-700">
                {STOCK_STATUS_LABELS[group.status]} ({group.items.length})
              </p>
            )}
            {group.items.map((item) => (
              <details
                key={item.id}
                className="group bg-white rounded-lg border border-gray-200 shadow-sm overflow-hidden"
              >
                <summary className="list-none [&::-webkit-details-marker]:hidden cursor-pointer block px-4 pt-3.5 pb-2 active:bg-gray-50 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-strong">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-semibold text-ink truncate" title={item.name}>
                        {item.name}
                      </p>
                      <p className="text-xs text-gray-500 font-mono mt-0.5">{item.id}</p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-lg font-bold text-ink leading-tight tabular-nums">
                        {item.qty}{" "}
                        <span className="text-xs font-medium text-gray-500">{item.unit}</span>
                      </p>
                      <p className="text-xs font-medium text-gray-500">in stock</p>
                    </div>
                  </div>
                  <div className="flex items-center flex-wrap gap-2 mt-2.5">
                    <StockStatusBadge item={item} />
                    <span className="text-xs text-gray-600 truncate min-w-0">
                      {item.supplier || "—"}
                    </span>
                    <ChevronDownIcon className="w-4 h-4 text-gray-500 ml-auto shrink-0 transition-transform group-open:rotate-180" />
                  </div>
                </summary>

                <div className="px-4 pb-4 pt-1 border-t border-gray-100 bg-gray-50/50">
                  <dl className="text-sm divide-y divide-gray-100">
                    <div className="flex justify-between gap-4 py-2">
                      <dt className="text-gray-500">Reorder threshold</dt>
                      <dd className="text-gray-800 font-medium text-right tabular-nums">
                        {item.target} {item.unit}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-4 py-2">
                      <dt className="text-gray-500">Unit cost</dt>
                      <dd className="text-gray-800 font-medium text-right tabular-nums">
                        {formatMoney(Number(item.unitCost || 0))}
                      </dd>
                    </div>
                  </dl>
                  <div className="flex gap-3 mt-3">
                    <Button
                      size="md"
                      variant="secondary"
                      onClick={() => onEdit(item)}
                      aria-label={`Edit ${item.name}`}
                      className="flex-1 min-h-[2.75rem]"
                    >
                      Edit
                    </Button>
                    <Button
                      size="md"
                      variant="cta"
                      onClick={() => onRestock(item.id)}
                      aria-label={`Restock ${item.name}`}
                      className="flex-1 min-h-[2.75rem]"
                    >
                      + Restock
                    </Button>
                  </div>
                </div>
              </details>
            ))}
          </div>
        ))
      )}
    </div>
  );
}
