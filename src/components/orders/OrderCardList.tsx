import React, { useId, useState } from "react";
import type { ReactNode } from "react";
import OrderStatusBadge from "./OrderStatusBadge";
import PaymentStatusBadge from "./PaymentStatusBadge";
import Badge from "../common/Badge";
import Button from "../common/Button";
import { ChevronDownIcon } from "../icons";
import { formatMoney } from "../../utils/money";
import { formatDueDate } from "../../utils/dates";
import { computeOrderTotal, getPaymentStatus, hasShortfall } from "../../utils/orders";
import type { MenuItemStock, Order, PosProduct } from "../../types/domain";

interface OrderCardListProps {
  orders: Order[];
  stockItems: MenuItemStock[];
  menuItems: PosProduct[];
  getClientName: (order: Order) => string;
  onView: (order: Order) => void;
  emptyState: ReactNode;
}

/** Tablet/narrow-laptop card list inside the parent @container: 1-up on phones, 2-up from 640px to 1042px, each card expanding in place. */
export default function OrderCardList({
  orders,
  stockItems,
  menuItems,
  getClientName,
  onView,
  emptyState,
}: OrderCardListProps) {
  const [expandedCardId, setExpandedCardId] = useState<string | null>(null);

  return (
    <div className="hidden grid-cols-1 items-start gap-3 @min-[640px]:grid-cols-2 @max-[1042px]:grid">
      {orders.length === 0 ? (
        <div className="rounded-lg border border-gray-200 bg-white shadow-sm @min-[640px]:col-span-2">
          {emptyState}
        </div>
      ) : (
        orders.map((order) => (
          <OrderCard
            key={order.id}
            order={order}
            clientName={getClientName(order)}
            stockItems={stockItems}
            menuItems={menuItems}
            expanded={expandedCardId === order.id}
            onToggle={() => setExpandedCardId(expandedCardId === order.id ? null : order.id)}
            onView={onView}
          />
        ))
      )}
    </div>
  );
}

interface OrderCardProps {
  order: Order;
  clientName: string;
  stockItems: MenuItemStock[];
  menuItems: PosProduct[];
  expanded: boolean;
  onToggle: () => void;
  onView: (order: Order) => void;
}

function OrderCard({ order, clientName, stockItems, menuItems, expanded, onToggle, onView }: OrderCardProps) {
  const panelId = useId();
  const shortfall = order.status !== "Delivered" && hasShortfall(order, stockItems);
  return (
    <div className="rounded-lg border border-gray-200 bg-white shadow-sm overflow-hidden">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={expanded}
        aria-controls={panelId}
        className="w-full rounded-t-lg px-4 py-3.5 text-left transition-colors hover:bg-gray-50/50 active:bg-gray-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-strong"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="font-semibold text-ink truncate" title={clientName}>
              {clientName}
            </p>
            <p className="mt-0.5 font-mono text-xs text-gray-500">{order.id}</p>
          </div>
          <p className="shrink-0 text-lg font-bold text-ink tabular-nums">
            {formatMoney(computeOrderTotal(order))}
          </p>
        </div>
        <div className="mt-2.5 flex flex-wrap items-center gap-2">
          <OrderStatusBadge status={order.status} />
          <PaymentStatusBadge status={getPaymentStatus(order)} />
          {shortfall && (
            <Badge family="micro" size="xs" tone="danger">
              Shortfall
            </Badge>
          )}
          <span className="ml-auto inline-flex items-center gap-1 whitespace-nowrap text-xs text-gray-500">
            Requested {formatDueDate(order.requestedDate)}
            <ChevronDownIcon
              className={`h-4 w-4 transition-transform duration-200 ${expanded ? "rotate-180" : ""}`}
            />
          </span>
        </div>
      </button>

      {expanded && (
        <div id={panelId} className="border-t border-gray-100 bg-gray-50/50 px-4 py-3">
          <dl className="divide-y divide-gray-100 text-sm">
            <div>
              <dt className="text-gray-500">Items ({order.items.length})</dt>
              <dd className="mt-1.5">
                <ul className="space-y-1.5">
                  {order.items.map((item, i) => {
                    const name =
                      item.name || menuItems.find((m) => m.id === item.menuItemId)?.name || item.menuItemId;
                    return (
                      <li key={`${item.menuItemId}-${i}`} className="flex items-baseline justify-between gap-3">
                        <span className="min-w-0 break-words text-gray-800">{name}</span>
                        <span className="shrink-0 whitespace-nowrap text-gray-600 tabular-nums">
                          {item.qty} × {formatMoney(item.unitPrice)}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </dd>
            </div>
            <div className="flex items-baseline justify-between gap-4 py-2.5 first:pt-0 last:pb-0">
              <dt className="text-gray-500">Amount paid</dt>
              <dd className="text-gray-800 tabular-nums">{formatMoney(order.amountPaid || 0)}</dd>
            </div>
            {order.deliveryDate && (
              <div className="flex items-baseline justify-between gap-4 py-2.5 first:pt-0 last:pb-0">
                <dt className="text-gray-500">Delivery</dt>
                <dd className="text-gray-800">{formatDueDate(order.deliveryDate)}</dd>
              </div>
            )}
            {order.assignedTo && (
              <div className="flex items-baseline justify-between gap-4 py-2.5 first:pt-0 last:pb-0">
                <dt className="text-gray-500">Assigned to</dt>
                <dd className="text-right text-gray-800">{order.assignedTo}</dd>
              </div>
            )}
            {order.notes && (
              <div>
                <dt className="text-gray-500">Notes</dt>
                <dd className="mt-1 whitespace-pre-line break-words text-gray-800">{order.notes}</dd>
              </div>
            )}
          </dl>
          <Button
            size="md"
            onClick={() => onView(order)}
            className="mt-3 min-h-[2.75rem] w-full"
          >
            Manage order
          </Button>
        </div>
      )}
    </div>
  );
}
