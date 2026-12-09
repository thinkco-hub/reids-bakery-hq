import React from "react";
import Badge from "../common/Badge";
import Button from "../common/Button";
import EmptyState from "../common/EmptyState";
import { discrepancyLabel } from "../../utils/counts";
import {
  COUNT_RESOLUTION_LABELS,
  COUNT_STATUS_LABELS,
  COUNT_STATUS_TONES,
  TONE_TEXT,
  discrepancyTone,
} from "../../utils/status";
import type { CountResolutionAction, InventoryCount } from "../../types/domain";

interface ReconciliationCompactListProps {
  records: InventoryCount[];
  itemName: (count: InventoryCount) => string;
  flaggedPending: InventoryCount[];
  onResolve: (id: string, action: CountResolutionAction) => void;
  emptyTitle: string;
  emptyHint: string;
}

/**
 * Compact (≤768px viewport) representation of the reconciliation table:
 * one comparison card per record, with the signed discrepancy leading.
 */
export default function ReconciliationCompactList({
  records,
  itemName,
  flaggedPending,
  onResolve,
  emptyTitle,
  emptyHint,
}: ReconciliationCompactListProps) {
  if (records.length === 0) {
    return (
      <div className="hidden max-[769px]:block mb-6 md:mb-8">
        <div className="bg-white rounded-lg border border-gray-200">
          <EmptyState title={emptyTitle} hint={emptyHint} />
        </div>
      </div>
    );
  }

  return (
    <div className="hidden max-[769px]:grid gap-3 mb-6 md:mb-8">
      {records.map((c) => {
        const name = itemName(c);
        return (
          <article key={c.id} className="bg-white rounded-lg border border-gray-200 shadow-sm px-4 py-3.5">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="font-semibold text-ink truncate" title={name}>
                  {name}
                </p>
                <p className="text-xs text-gray-500 mt-0.5">
                  {c.date} · {c.itemType === "ingredient" ? "Raw Material" : "Menu Item"}
                </p>
              </div>
              <span
                className={`text-lg leading-tight font-bold tabular-nums whitespace-nowrap ${TONE_TEXT[discrepancyTone(c.discrepancy)]}`}
              >
                {discrepancyLabel(c.discrepancy)}
              </span>
            </div>
            <p className="text-sm text-gray-600 tabular-nums mt-2">
              System {c.systemQty} <span className="text-gray-400" aria-hidden="true">→</span> Counted{" "}
              {c.countedQty}
            </p>
            <div className="flex items-center justify-between gap-2 mt-2.5">
              {c.status === "pending" ? (
                <Badge family="stock" tone={COUNT_STATUS_TONES.pending}>
                  {COUNT_STATUS_LABELS.pending}
                </Badge>
              ) : (
                <Badge family="stock" tone={COUNT_STATUS_TONES.resolved}>
                  {c.resolution ? COUNT_RESOLUTION_LABELS[c.resolution] : COUNT_STATUS_LABELS.resolved}
                </Badge>
              )}
              {flaggedPending.includes(c) && (
                <div className="ml-auto flex items-center gap-1">
                  <Button
                    size="sm"
                    variant="ghostBrand"
                    onClick={() => onResolve(c.id, "apply")}
                    aria-label={`Apply counted quantity for ${name}`}
                    className="min-h-[2.75rem]"
                  >
                    Apply
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => onResolve(c.id, "dismiss")}
                    aria-label={`Dismiss count for ${name}`}
                    className="min-h-[2.75rem]"
                  >
                    Dismiss
                  </Button>
                </div>
              )}
            </div>
          </article>
        );
      })}
    </div>
  );
}
