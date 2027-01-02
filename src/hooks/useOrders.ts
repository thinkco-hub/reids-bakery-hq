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
  validateOrderEdit,
  type OrderEditOutcome,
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
  /** Catalogue-owned delivery stock deduction; injected so stock updates stay with their one owner. */
  deductOrderLines: (lines: OrderItem[]) => void;
  currentUser: User | null;
  /** Seeded orders; a test fixture replaces the value from src/data. */
  orders?: Order[];
}

/** Owns the order list, payments, status changes, scheduling and delivery; the on-screen order is the router's `/orders/:orderId` route. */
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

    /** The patch may be a function of the current order so callers can read fields they have not accessed yet. */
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

    /** Applies accepted customer-detail and item edits, appending a history entry; refused edits write nothing. */
    const editOrder = (id: OrderId, input: EditOrderInput): OrderEditOutcome => {
      const order = orders.find((o) => o.id === id);
      if (!order) return { ok: false, reason: "Order not found" };
      const evaluation = validateOrderEdit(order, input);
      if (!evaluation.ok) return evaluation;
      const result = buildOrderEdit(order, input, currentUser?.name || "Unknown");
      if (!result) return { ok: false, reason: "No changes to save" };

      patchOrder(id, result.order);
      logOrderEvent(
        "order.edited",
        id,
        `Edited order ${id}: ${result.changes.map((c) => `${c.label} "${c.from}" -> "${c.to}"`).join("; ")}`
      );
      return { ok: true };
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
      // Once-only deduction on a set deliveryDate; not isValidDeliveryDate, since the promised day itself must deliver.
      if (!order || !order.deliveryDate || order.status === "Delivered" || order.deliveredAt) return;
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
