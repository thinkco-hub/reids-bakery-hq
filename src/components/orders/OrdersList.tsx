import React, { useId, useState } from "react";
import OrderCardList from "./OrderCardList";
import OrderStatusBadge from "./OrderStatusBadge";
import PaymentStatusBadge from "./PaymentStatusBadge";
import SearchField from "../common/SearchField";
import SelectField from "../common/SelectField";
import Table, { TableHead } from "../common/Table";
import EmptyState from "../common/EmptyState";
import Button from "../common/Button";
import Badge from "../common/Badge";
import { Cancel01Icon } from "../icons";
import { formatMoney } from "../../utils/money";
import { computeOrderTotal, getPaymentStatus, hasShortfall, ORDER_STATUSES } from "../../utils/orders";
import type { Client, MenuItemStock, Order, OrderStatus, PosProduct } from "../../types/domain";

type SortKey = "created" | "date" | "total";

interface OrdersListProps {
  orders: Order[];
  clients: Client[];
  menuItems: PosProduct[];
  stockItems: MenuItemStock[];
  onView: (order: Order) => void;
}

export default function OrdersList({ orders, clients, menuItems, stockItems, onView }: OrdersListProps) {
  const headingId = useId();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<OrderStatus | "All">("All");
  const [dateFilter, setDateFilter] = useState("");
  const [sortKey, setSortKey] = useState<SortKey>("created");

  const clientName = (order: Order) =>
    clients.find((c) => c.id === order.clientId)?.name || order.customerName || "—";

  const filtered = orders.filter((order) => {
    const matchStatus = statusFilter === "All" || order.status === statusFilter;
    const matchDate = !dateFilter || order.requestedDate === dateFilter;
    const matchSearch =
      !search ||
      order.id.toLowerCase().includes(search.toLowerCase()) ||
      clientName(order).toLowerCase().includes(search.toLowerCase());
    return matchStatus && matchDate && matchSearch;
  });

  const sorted = [...filtered].sort((a, b) => {
    if (sortKey === "total") return computeOrderTotal(b) - computeOrderTotal(a);
    if (sortKey === "date") return b.requestedDate.localeCompare(a.requestedDate);
    return b.createdAt.localeCompare(a.createdAt);
  });

  const hasFilters = !!search || statusFilter !== "All" || !!dateFilter;
  const clearFilters = () => {
    setSearch("");
    setStatusFilter("All");
    setDateFilter("");
  };
  const emptyState = (
    <EmptyState
      title={hasFilters ? "No orders match these filters." : "No orders yet."}
      hint={hasFilters ? "Try another client, status or date." : undefined}
      action={
        hasFilters ? (
          <Button size="sm" variant="ghostBrand" onClick={clearFilters}>
            Clear filters
          </Button>
        ) : undefined
      }
    />
  );

  return (
    <div className="max-w-6xl mx-auto animate-fadeIn pb-10 w-full">
      <header className="mb-6">
        <h2 id={headingId} className="text-3xl font-bold text-ink">Orders</h2>
        <p className="mt-1 text-gray-500">Customer orders, production and payment</p>
      </header>

      <div className="mb-3 rounded-lg border border-gray-200 bg-white p-3 shadow-sm md:p-4">
        <div className="flex flex-col gap-3 md:flex-row md:items-center">
          <SearchField
            value={search}
            onChange={setSearch}
            ariaLabel="Search orders by client or order number"
            placeholder="Search client or order #"
          />
          <div className="flex w-full items-center gap-2 md:w-auto">
            <label htmlFor="orders-date-filter" className="shrink-0 text-sm text-gray-500">
              Requested date
            </label>
            <input
              id="orders-date-filter"
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="min-w-0 flex-1 rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-gray-800 outline-none focus:border-brand-strong focus:ring-2 focus:ring-brand-strong md:flex-none pointer-coarse:min-h-[2.75rem]"
            />
            {dateFilter && (
              <button
                type="button"
                onClick={() => setDateFilter("")}
                aria-label="Clear date filter"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-gray-500 transition-colors hover:bg-gray-100 hover:text-red-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-strong pointer-coarse:h-11 pointer-coarse:w-11"
                title="Clear date filter"
              >
                <Cancel01Icon className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between lg:gap-4">
        <div className="flex items-center gap-2 overflow-x-auto py-0.5 hide-scrollbar lg:min-w-0 lg:flex-1">
          {(["All", ...ORDER_STATUSES] as Array<OrderStatus | "All">).map((tab) => {
            const count = tab === "All" ? orders.length : orders.filter((o) => o.status === tab).length;
            const active = statusFilter === tab;
            return (
              <button
                key={tab}
                type="button"
                onClick={() => setStatusFilter(tab)}
                aria-pressed={active}
                className={`shrink-0 min-h-[2.75rem] rounded-lg border px-3 py-2 text-sm font-medium whitespace-nowrap transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-strong lg:min-h-0 ${
                  active
                    ? "border-espresso bg-espresso text-white"
                    : "border-gray-200 bg-white text-gray-700 hover:border-gray-300 hover:bg-gray-50"
                }`}
              >
                {tab}{" "}
                <span className={`tabular-nums ${active ? "text-white/80" : "text-gray-500"}`}>
                  ({count})
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex shrink-0 items-center gap-2 self-end lg:self-center">
          <label htmlFor="orders-sort" className="text-sm text-gray-500 whitespace-nowrap">
            Sort by
          </label>
          <SelectField
            id="orders-sort"
            value={sortKey}
            onChange={(e) => setSortKey(e.target.value as SortKey)}
            className="min-h-[2.75rem] rounded-lg border border-gray-200 bg-white py-2 pl-3 text-sm font-medium text-gray-700 outline-none focus:border-brand-strong focus:ring-2 focus:ring-brand-strong lg:min-h-0"
          >
            <option value="created">Newest first</option>
            <option value="date">Requested date</option>
            <option value="total">Total amount</option>
          </SelectField>
        </div>
      </div>

      {/* Container-query breakpoint: below the 1040px table floor (+2px card border) the table swaps to a card list. */}
      <div className="@container">
        <div className="@max-[1042px]:hidden">
          <Table label="Orders list" labelledBy={headingId} minWidth="min-w-[1040px]">
            <TableHead>
              <th scope="col" className="px-4 py-3 md:px-5">Order #</th>
              <th scope="col" className="px-4 py-3 md:px-5">Client</th>
              <th scope="col" className="px-4 py-3 md:px-5">Items</th>
              <th scope="col" className="px-4 py-3 md:px-5">Requested Date</th>
              <th scope="col" className="px-4 py-3 md:px-5">Status</th>
              <th scope="col" className="px-4 py-3 md:px-5">Payment</th>
              <th scope="col" className="px-4 py-3 text-right md:px-5">Total</th>
            </TableHead>
            <tbody className="divide-y divide-gray-100 text-sm">
              {sorted.length === 0 ? (
                <tr>
                  <td colSpan={7}>{emptyState}</td>
                </tr>
              ) : (
                sorted.map((order) => {
                  const shortfall = order.status !== "Delivered" && hasShortfall(order, stockItems);
                  return (
                    <tr
                      key={order.id}
                      className="relative cursor-pointer transition-colors hover:bg-gray-50/50 focus-within:bg-gray-50"
                    >
                      <th scope="row" className="px-4 py-3 text-left font-medium text-ink whitespace-nowrap md:px-5">
                        <button
                          type="button"
                          onClick={() => onView(order)}
                          aria-label={`View order ${order.id}`}
                          className="cursor-pointer rounded after:absolute after:inset-0 after:content-[''] hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-strong"
                        >
                          {order.id}
                        </button>
                      </th>
                      <td className="px-4 py-3 text-gray-800 md:px-5">{clientName(order)}</td>
                      <td className="px-4 py-3 text-gray-600 tabular-nums whitespace-nowrap md:px-5">
                        {order.items.length} {order.items.length === 1 ? "item" : "items"}
                      </td>
                      <td className="px-4 py-3 text-gray-800 tabular-nums whitespace-nowrap md:px-5">
                        {order.requestedDate}
                      </td>
                      <td className="px-4 py-3 md:px-5">
                        <div className="flex items-center gap-2">
                          <OrderStatusBadge status={order.status} />
                          {shortfall && (
                            <Badge family="micro" size="xs" tone="danger">
                              Shortfall
                            </Badge>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 md:px-5">
                        <PaymentStatusBadge status={getPaymentStatus(order)} />
                      </td>
                      <td className="px-4 py-3 text-right font-medium text-ink tabular-nums whitespace-nowrap md:px-5">
                        {formatMoney(computeOrderTotal(order))}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </Table>
        </div>

        <OrderCardList
          orders={sorted}
          stockItems={stockItems}
          menuItems={menuItems}
          getClientName={clientName}
          onView={onView}
          emptyState={emptyState}
        />
      </div>
    </div>
  );
}
