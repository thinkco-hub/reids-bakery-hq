import React from "react";
import StockStatusBadge from "./StockStatusBadge";
import EmptyState from "../common/EmptyState";
import Button from "../common/Button";
import { STOCK_STATUS_LABELS } from "../../utils/status";
import type { MenuItemStock, StockStatus } from "../../types/domain";

interface FinishedGoodsCardListProps {
  groups: Array<{ status: StockStatus; items: MenuItemStock[] }>;
  statusFilter: "all" | StockStatus;
  search: string;
  onClearSearch: () => void;
  onRestock: (itemId: string) => void;
}

/**
 * Compact (≤768px viewport) representation of the finished-goods table.
 * Every field sits on the card face — the table hides nothing — so the one
 * action stays inline instead of an accordion.
 */
export default function FinishedGoodsCardList({
  groups,
  statusFilter,
  search,
  onClearSearch,
  onRestock,
}: FinishedGoodsCardListProps) {
  return (
    <div className="hidden max-[769px]:grid gap-3 mb-6 md:mb-8">
      {groups.length === 0 ? (
        <div className="bg-white rounded-lg border border-gray-200">
          <EmptyState
            title={search ? "No items match your search." : "No menu items in this view."}
            hint={search ? undefined : "Items without stock in the selected status are hidden."}
            action={
              search ? (
                <Button size="sm" variant="ghostBrand" onClick={onClearSearch}>
                  Clear search
                </Button>
              ) : undefined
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
              <article
                key={item.id}
                className="bg-white rounded-lg border border-gray-200 shadow-sm px-4 py-3.5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-semibold text-ink truncate" title={item.name}>
                      {item.name}
                    </p>
                    <p className="text-xs text-gray-500 font-mono mt-0.5">{item.id}</p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-lg font-bold text-ink leading-tight tabular-nums">{item.qty}</p>
                    <p className="text-xs font-medium text-gray-500">ready</p>
                  </div>
                </div>
                <div className="flex items-center flex-wrap gap-2 mt-2.5">
                  <StockStatusBadge item={item} />
                  {item.shelfLife && (
                    <span className="text-xs text-gray-600">Shelf life {item.shelfLife}</span>
                  )}
                  <Button
                    size="sm"
                    variant="ghostBrand"
                    onClick={() => onRestock(item.id)}
                    aria-label={`Restock ${item.name}`}
                    className="ml-auto min-h-[2.75rem]"
                  >
                    + Restock
                  </Button>
                </div>
              </article>
            ))}
          </div>
        ))
      )}
    </div>
  );
}
