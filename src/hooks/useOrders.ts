import { useMemo, useState } from "react";
import { initialOrders } from "../data/initialOrders";
import { recordAuditEvent } from "../utils/auditLog";
import { buildOrderFromSale } from "../utils/checkout";
import { todayISO } from "../utils/dates";
import { nextRecordId } from "../utils/ids";
import {
  buildOrderEdit,
  computeAmountDue,
  computeOrderTotal,
  isPayableAmount,
  isValidDeliveryDate,
  nextStatus,
} from "../utils/orders";
import type {
  AuditActionType,
  EditOrderInput,
  Order,
  OrderDeliveryInput,
  OrderId,
  OrderItem,
  OrderPaymentInput,
  OrderStatus,
  Sale,
  User,
} from "../types/domain";

/** Seeded orders end at #1047; even an empty fixture keeps the display shape. */
const ORDER_ID_FLOOR = 1048;

interface UseOrdersOptions {
  /**
   * Catalogue-owned deduction applied when an order is delivered. Injected by
   * the app shell so stock updates stay with their one owner.
   */
  deductOrderLines: (lines: OrderItem[]) => void;
  currentUser: User | null;
  /** Seeded orders; a test fixture replaces the value from src/data. */
  orders?: Order[];
}

/**
 * Owns the orders feature: the order list, including payment recording, status
 * changes, scheduling and delivery. Which order is on screen is the router's
 * `/orders/:orderId` route, not state held here.
 */
export function useOrders({
  deductOrderLines,
  currentUser,
  orders: seededOrders,
}: UseOrdersOptions) {
  const [orders, setOrders] = useState<Order[]>(seededOrders ?? initialOrders);

  // One memoized slice object: consumers re-render only when orders state,
  // the session or the injected stock deduction changes.
  return useMemo(() => {
    const nextOrderId = (): OrderId =>
      nextRecordId(
        "#",
        orders.map((order) => order.id),
        { separator: "", floor: ORDER_ID_FLOOR }
      );

    const logOrderEvent = (
      action: AuditActionType,
      orderId: OrderId,
      details: string
    ) => {
      if (!currentUser) return;
      recordAuditEvent({
        userId: currentUser.id,
        userName: currentUser.name,
        userRole: currentUser.role,
        action,
        entityType: "Order",
        entityId: orderId,
        details,
      });
    };

    /** Creates the order side of a POS Order-type sale and returns its new id,
     *  which the sale stores as `Sale.orderId`. */
    const createOrderFromSale = (sale: Sale): OrderId => {
      const order: Order = { ...buildOrderFromSale(sale), id: nextOrderId() };
      setOrders((prev) => [order, ...prev]);
      logOrderEvent(
        "order.created",
        order.id,
        `Created order ${order.id} via POS${order.customerName ? ` for ${order.customerName}` : ""}`
      );
      return order.id;
    };

    /**
     * Applies a patch to `orders`. The patch may be a plain object or a function
     * of the current order, so a caller can reach for a field it has not read.
     */
    const patchOrder = (
      id: OrderId,
      patch: Partial<Order> | ((order: Order) => Partial<Order>)
    ) => {
      const apply = (o: Order): Order => ({
        ...o,
        ...(typeof patch === "function" ? patch(o) : patch),
      });
      setOrders((prev) => prev.map((o) => (o.id === id ? apply(o) : o)));
    };

    /**
     * Applies customer-detail and item edits to an order, appending a history
     * entry describing every changed field. Delivered orders keep their
     * recorded items (stock was already deducted at delivery). The screen
     * supplies the item name because names resolve against the catalogue.
     */
    const editOrder = (
      id: OrderId,
      input: EditOrderInput,
      itemName: (line: OrderItem) => string
    ): boolean => {
      const order = orders.find((o) => o.id === id);
      if (!order) return false;
      const result = buildOrderEdit(
        order,
        input,
        currentUser?.name || "Unknown",
        itemName
      );
      if (!result) return false;

      patchOrder(id, result.order);
      logOrderEvent(
        "order.edited",
        id,
        `Edited order ${id}: ${result.changes.map((c) => `${c.label} "${c.from}" -> "${c.to}"`).join("; ")}`
      );
      return true;
    };

    const recordOrderPayment = (id: OrderId, { method, amount }: OrderPaymentInput) => {
      const order = orders.find((o) => o.id === id);
      if (!order) return;
      // This hook, not the form, owns the payment bound: every caller reaches the
      // mutation directly and the audit log below records whatever it is given.
      if (!isPayableAmount(amount, computeAmountDue(order))) return;
      patchOrder(id, (o) => ({
        paymentMethod: method,
        amountPaid: Math.min((o.amountPaid || 0) + amount, computeOrderTotal(o)),
      }));
      logOrderEvent("order.payment_recorded", id, `Recorded payment of ${amount} (${method}) on order ${id}`);
    };

    const advanceOrderStatus = (id: OrderId, status: OrderStatus | null) => {
      const order = orders.find((o) => o.id === id);
      if (!order || !status) return;
      const next = nextStatus(order.status);
      // Only the single forward step is accepted; Delivered must go through
      // markOrderDelivered so stock deduction and deliveredAt happen.
      if (!next || status !== next || next === "Delivered") return;
      patchOrder(id, { status });
      logOrderEvent("order.status_advanced", id, `Advanced order ${id} to ${status}`);
    };

    const scheduleOrderDelivery = (
      id: OrderId,
      { deliveryDate, assignedTo }: OrderDeliveryInput
    ) => {
      if (!isValidDeliveryDate(deliveryDate)) return;
      patchOrder(id, { deliveryDate, assignedTo });
      logOrderEvent("order.delivery_scheduled", id, `Scheduled delivery for order ${id} on ${deliveryDate}`);
    };

    const markOrderDelivered = (id: OrderId) => {
      const order = orders.find((o) => o.id === id);
      // Guard against re-delivering: deduction must run only once per order.
      if (!order || order.status === "Delivered" || order.deliveredAt) return;
      const deliveredAt = todayISO();

      deductOrderLines(order.items);

      patchOrder(id, { status: "Delivered", deliveredAt });
      logOrderEvent("order.delivered", id, `Marked order ${id} delivered`);
    };

    return {
      orders,
      createOrderFromSale,
      editOrder,
      recordOrderPayment,
      advanceOrderStatus,
      scheduleOrderDelivery,
      markOrderDelivered,
    };
  }, [orders, currentUser, deductOrderLines]);
}
