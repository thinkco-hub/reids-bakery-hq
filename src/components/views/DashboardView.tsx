import React from "react";
import { Link } from "react-router";
import OrderStatusBadge from "../orders/OrderStatusBadge";
import StatCard from "../common/StatCard";
import EmptyState from "../common/EmptyState";
import Button from "../common/Button";
import Table, { TableHead } from "../common/Table";
import { Alert02Icon, Calendar03Icon, CheckIcon, ChevronRightIcon } from "../icons";
import { orderPath } from "../../routes";
import { addDaysISO, formatDate, toISODate } from "../../utils/dates";
import { formatMoney } from "../../utils/money";
import { computeOrderTotal } from "../../utils/orders";
import { getRevenueByDay } from "../../utils/sales";
import type {
  Client,
  NavTabId,
  Order,
  Quantity,
  Sale,
  StockItemType,
} from "../../types/domain";

export interface LowStockAlert {
  id: string;
  name: string;
  qty: Quantity;
  target: Quantity;
  type: StockItemType;
  unit?: string;
}

interface DashboardViewProps {
  orders: Order[];
  clients: Client[];
  /** The Sale ledger projected for reporting, so Today's Revenue matches Reports. */
  reportSales: Sale[];
  /** Merged finished-goods and raw-material stock below target. */
  lowStockAlerts: LowStockAlert[];
  pendingOrdersCount: number;
  readyOrdersCount: number;
  onNavClick: (tab: NavTabId) => void;
  /** Opens the Inventory restock flow for the clicked alert; omitted when the role cannot open Inventory. */
  onRestockAlert?: (item: LowStockAlert) => void;
}

const LIST_LIMIT = 10;

export default function DashboardView({
  orders,
  clients,
  reportSales,
  lowStockAlerts,
  pendingOrdersCount,
  readyOrdersCount,
  onNavClick,
  onRestockAlert,
}: DashboardViewProps) {
  const recentOrdersHeadingId = React.useId();
  const today = new Date();
  const todayLabel = formatDate(today);
  const todayKey = toISODate(today);
  const yesterdayKey = addDaysISO(todayKey, -1);
  const revenueByDay = getRevenueByDay(reportSales);
  const revenueOn = (date: string) =>
    revenueByDay.find((entry) => entry.date === date)?.revenue ?? 0;
  const todayRevenue = revenueOn(todayKey);
  const yesterdayRevenue = revenueOn(yesterdayKey);
  // No previous day to compare against means no percentage, not 0%.
  const revenueChangePercent =
    yesterdayRevenue > 0 ? ((todayRevenue - yesterdayRevenue) / yesterdayRevenue) * 100 : null;
  const clientName = (order: Order) =>
    clients.find((c) => c.id === order.clientId)?.name || order.customerName || "—";

  return (
    <div className="mx-auto flex w-full max-w-6xl animate-fadeIn flex-col pb-10 lg:min-h-full">
      <header className="mb-6 flex flex-col gap-3 md:mb-8 md:flex-row md:items-end md:justify-between">
        <div>
          <h2 className="text-3xl font-bold text-ink">Dashboard</h2>
          <p className="mt-1 text-gray-500">Today's revenue, orders and stock</p>
        </div>
        <p className="flex items-center gap-2 text-sm text-gray-500 tabular-nums">
          <Calendar03Icon className="h-4 w-4" />
          {todayLabel}
        </p>
      </header>

      <div className="mb-6 grid grid-cols-2 gap-3 md:mb-8 md:gap-4 lg:grid-cols-4">
        <StatCard
          label="Today's revenue"
          value={formatMoney(todayRevenue)}
          sub={
            revenueChangePercent !== null ? (
              <span className="flex flex-wrap items-baseline gap-x-1.5">
                <span
                  className={`font-medium tabular-nums ${
                    revenueChangePercent >= 0 ? "text-green-700" : "text-red-700"
                  }`}
                >
                  {revenueChangePercent >= 0 ? "+" : ""}
                  {revenueChangePercent.toFixed(1)}%
                </span>
                <span>vs yesterday</span>
              </span>
            ) : undefined
          }
        />
        <StatCard label="Pending orders" value={pendingOrdersCount} />
        <StatCard
          label="Stock alerts"
          value={lowStockAlerts.length}
          accent={lowStockAlerts.length > 0 ? "text-brand-strong" : undefined}
          sub={lowStockAlerts.length > 0 ? "Below target" : undefined}
        />
        <StatCard label="Ready for dispatch" value={readyOrdersCount} />
      </div>

      <div className="grid grid-cols-1 gap-4 md:gap-6 lg:flex-1 lg:grid-cols-3">
        <div className="flex flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm lg:col-span-2">
          <div className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-gray-100 px-4 md:h-16 md:px-5">
            <h3 id={recentOrdersHeadingId} className="text-lg font-bold text-ink">
              Recent orders
            </h3>
            <Button
              size="sm"
              variant="ghostBrand"
              onClick={() => onNavClick("orders")}
              className="-mr-2 min-h-[2.75rem] md:min-h-0"
            >
              View all
            </Button>
          </div>
          <div className="flex flex-1 flex-col [&>div]:flex-1 [&_table]:h-full">
            <Table label="Recent orders" labelledBy={recentOrdersHeadingId} bare>
              <TableHead>
                <th scope="col" className="px-4 py-3 md:px-5">Order #</th>
                <th scope="col" className="hidden px-4 py-3 md:table-cell md:px-5">Client</th>
                <th scope="col" className="px-4 py-3 md:px-5">Status</th>
                <th scope="col" className="px-4 py-3 text-right md:px-5">Total</th>
              </TableHead>
              <tbody className="divide-y divide-gray-100 text-sm">
                {orders.slice(0, LIST_LIMIT).map((order) => {
                  const name = clientName(order);
                  return (
                    <tr key={order.id} className="transition-colors hover:bg-gray-50/50">
                      <th scope="row" className="px-4 py-3 text-left font-medium text-ink md:px-5">
                        <Link
                          to={orderPath(order.id)}
                          className="-my-3 inline-flex min-h-[2.75rem] items-center rounded hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-strong focus-visible:ring-offset-1"
                        >
                          {order.id}
                        </Link>
                        <span className="mt-0.5 block text-xs font-normal text-gray-500 md:hidden">
                          {name}
                        </span>
                      </th>
                      <td className="hidden px-4 py-3 text-gray-800 md:table-cell md:px-5">{name}</td>
                      <td className="px-4 py-3 md:px-5">
                        <OrderStatusBadge status={order.status} />
                      </td>
                      <td className="px-4 py-3 text-right font-medium tabular-nums text-ink md:px-5">
                        {formatMoney(computeOrderTotal(order))}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
          </div>
        </div>

        <div className="flex flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
          <div className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-gray-100 px-4 md:h-16 md:px-5">
            <h3 className="text-lg font-bold text-ink">Inventory alerts</h3>
            <span className="text-sm font-medium text-gray-500 tabular-nums">
              {lowStockAlerts.length}
            </span>
          </div>
          {lowStockAlerts.length === 0 ? (
            <div className="flex flex-1 items-center justify-center">
              <EmptyState
                icon={<CheckIcon className="h-6 w-6" />}
                title="All stock levels are optimal"
                hint="Items below target will appear here"
              />
            </div>
          ) : (
            <ul className="flex flex-1 flex-col divide-y divide-gray-100">
              {lowStockAlerts.slice(0, LIST_LIMIT).map((item) => {
                const isOut = item.qty <= 0;
                const fillPct = Math.min(100, Math.max(0, (item.qty / item.target) * 100));
                const unitSuffix = item.unit ? ` ${item.unit}` : "";
                const content = (
                  <>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-ink" title={item.name}>
                        {item.name}
                      </p>
                      <p className="mt-0.5 truncate text-xs text-gray-500">
                        {item.id} · {item.type}
                      </p>
                    </div>
                    <div className="w-28 shrink-0">
                      <p className="whitespace-nowrap text-right text-sm tabular-nums">
                        <span
                          className={`font-semibold ${isOut ? "text-red-700" : "text-brand-strong"}`}
                        >
                          {item.qty}
                        </span>
                        <span className="text-gray-500">
                          {" / "}
                          {item.target}
                          {unitSuffix}
                        </span>
                      </p>
                      {isOut ? (
                        <p className="mt-1 flex items-center justify-end gap-1 text-xs font-semibold text-red-700">
                          <Alert02Icon className="h-3.5 w-3.5 shrink-0" />
                          Out of stock
                        </p>
                      ) : (
                        <div
                          className="mt-1.5 h-2 overflow-hidden rounded-sm bg-gray-100"
                          aria-hidden="true"
                        >
                          <div
                            className="h-full rounded-sm bg-brand"
                            style={{ width: `${fillPct}%` }}
                          />
                        </div>
                      )}
                    </div>
                    {onRestockAlert && (
                      <ChevronRightIcon className="h-4 w-4 shrink-0 text-gray-400 transition-colors group-hover:text-brand-strong" />
                    )}
                  </>
                );
                return (
                  <li key={item.id} className="flex flex-1">
                    {onRestockAlert ? (
                      <button
                        type="button"
                        onClick={() => onRestockAlert(item)}
                        aria-label={`Restock ${item.name}`}
                        className="group flex w-full flex-1 items-center gap-4 px-4 py-3 text-left transition-colors hover:bg-orange-50/60 active:bg-orange-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-strong md:px-5"
                      >
                        {content}
                      </button>
                    ) : (
                      <div className="flex w-full flex-1 items-center gap-4 px-4 py-3 md:px-5">
                        {content}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
