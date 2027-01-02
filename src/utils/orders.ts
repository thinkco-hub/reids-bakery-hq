import { todayISO } from "./dates";
import { buildEditHistoryEntry, diffField } from "./editHistory";
import { formatMoney, roundMoney } from "./money";
import type {
  EditOrderInput,
  FieldEdit,
  MenuItemStock,
  Order,
  OrderItem,
  OrderShortfall,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
} from "../types/domain";

export function computeOrderTotal(order: Order): number {
  return roundMoney(order.items.reduce((sum, line) => sum + line.qty * line.unitPrice, 0));
}

export function computeOrderItemUnits(order: Order): number {
  return order.items.reduce((sum, line) => sum + line.qty, 0);
}

export function getOrderShortfalls(
  order: Order,
  menuInventory: MenuItemStock[]
): OrderShortfall[] {
  const requestedByItem = new Map<string, number>();
  for (const line of order.items) {
    requestedByItem.set(line.menuItemId, (requestedByItem.get(line.menuItemId) ?? 0) + line.qty);
  }
  return [...requestedByItem.entries()]
    .map(([menuItemId, requestedQty]) => {
      const menuItem = menuInventory.find((m) => m.id === menuItemId);
      if (!menuItem) return null;
      return {
        menuItemId,
        name: menuItem.name,
        requestedQty,
        available: menuItem.qty,
        shortfall: Math.max(0, requestedQty - menuItem.qty),
      };
    })
    // Type predicate so TS narrows to OrderShortfall[] without an `as` cast.
    .filter((line): line is OrderShortfall => line !== null && line.shortfall > 0);
}

export function hasShortfall(order: Order, menuInventory: MenuItemStock[]): boolean {
  return getOrderShortfalls(order, menuInventory).length > 0;
}

export const ORDER_STATUSES: readonly OrderStatus[] = [
  "Pending",
  "In Production",
  "Ready",
  "Delivered",
];

export function nextStatus(status: OrderStatus): OrderStatus | null {
  const idx = ORDER_STATUSES.indexOf(status);
  return idx >= 0 && idx < ORDER_STATUSES.length - 1 ? ORDER_STATUSES[idx + 1] : null;
}

export const PAYMENT_METHODS: readonly PaymentMethod[] = [
  "Cash",
  "GCash",
  "Bank Transfer",
  "Card",
];

/** A customer contact is a full mobile number: digits only, no separators. */
export const CUSTOMER_CONTACT_DIGITS = 11;

/** Drops everything but digits and caps the value at a complete number. */
export function toContactDigits(value: string): string {
  return value.replace(/\D/g, "").slice(0, CUSTOMER_CONTACT_DIGITS);
}

export function isValidCustomerContact(value: string): boolean {
  return value.length === CUSTOMER_CONTACT_DIGITS && /^\d+$/.test(value);
}

/** A delivery promise must fall after today; checkout and scheduling share it. */
export function isValidDeliveryDate(deliveryDate: string, clock: Date = new Date()): boolean {
  return deliveryDate > todayISO(clock);
}

export type OrderEditOutcome = { ok: true } | { ok: false; reason: string };

/** Whole units only: fractional, zero, negative and non-finite quantities are never a valid Order Item qty. */
export function isValidOrderItemQty(qty: number): boolean {
  return Number.isInteger(qty) && qty >= 1;
}

const sameOrderItems = (from: OrderItem[], to: OrderItem[]): boolean =>
  from.length === to.length &&
  from.every(
    (line, i) =>
      line.menuItemId === to[i].menuItemId &&
      line.qty === to[i].qty &&
      line.unitPrice === to[i].unitPrice
  );

/** Compares only the fields the edit form owns; stored `name` is a display cache, not an edit input. */
export function isOrderEditUnchanged(order: Order, input: EditOrderInput): boolean {
  const customerUnchanged =
    order.clientId !== null ||
    ((order.customerName || "").trim() === input.customerName.trim() &&
      (order.customerContact || "").trim() === input.customerContact.trim());
  return customerUnchanged && sameOrderItems(order.items, input.items);
}

/** The single Order-edit rule shared by the edit modal's Save state and useOrders.editOrder.
 *  Client orders own their customer details, so only a walk-in's name and contact are checked. */
export function validateOrderEdit(order: Order, input: EditOrderInput): OrderEditOutcome {
  if (order.status === "Delivered") {
    return { ok: false, reason: "Delivered orders can no longer be edited" };
  }
  if (input.items.length === 0) {
    return { ok: false, reason: "Add at least one item" };
  }
  if (input.items.some((item) => !item.menuItemId)) {
    return { ok: false, reason: "Select a Menu Item for each row" };
  }
  if (input.items.some((item) => !isValidOrderItemQty(item.qty))) {
    return { ok: false, reason: "Item quantities must be whole numbers of 1 or more" };
  }
  if (order.clientId === null) {
    if (!input.customerName.trim()) return { ok: false, reason: "Enter a customer name" };
    if (!isValidCustomerContact(input.customerContact)) {
      return { ok: false, reason: "Enter the full 11-digit contact number" };
    }
  }
  if (isOrderEditUnchanged(order, input)) {
    return { ok: false, reason: "No changes to save" };
  }
  return { ok: true };
}

function diffOrderItems(from: OrderItem[], to: OrderItem[]): FieldEdit | null {
  if (sameOrderItems(from, to)) return null;
  const nameAt = (lines: OrderItem[], other: OrderItem[], i: number): string => {
    const line = lines[i];
    if (line.name) return line.name;
    const twin = other[i];
    if (twin && twin.menuItemId === line.menuItemId && twin.name) return twin.name;
    return line.menuItemId;
  };
  const summary = (lines: OrderItem[], other: OrderItem[]) =>
    lines.length === 0
      ? "(no items)"
      : lines
          .map((line, i) => line.qty + " × " + nameAt(lines, other, i) + " @ " + formatMoney(line.unitPrice))
          .join(", ");
  return { field: "items", label: "Ordered items", from: summary(from, to), to: summary(to, from) };
}

export interface OrderEditResult {
  order: Order;
  changes: FieldEdit[];
}

/** The order edit as data: guard, field diff and history entry, naming items from their stored name or id. */
export function buildOrderEdit(
  order: Order,
  input: EditOrderInput,
  editedBy: string
): OrderEditResult | null {
  if (!validateOrderEdit(order, input).ok) return null;
  const isClientOrder = order.clientId !== null;

  const changes: FieldEdit[] = [];
  if (!isClientOrder) {
    const name = diffField("customerName", "Customer name", order.customerName || "", input.customerName);
    if (name) changes.push(name);
    const contact = diffField("customerContact", "Contact number", order.customerContact || "", input.customerContact);
    if (contact) changes.push(contact);
  }
  const items = diffOrderItems(order.items, input.items);
  if (items) changes.push(items);
  if (changes.length === 0) return null;

  return {
    order: {
      ...order,
      ...(isClientOrder
        ? {}
        : {
            customerName: input.customerName.trim(),
            customerContact: input.customerContact.trim(),
          }),
      items: input.items,
      editHistory: [...(order.editHistory ?? []), buildEditHistoryEntry(editedBy, changes)],
    },
    changes,
  };
}

export function computeAmountDue(order: Order): number {
  return Math.max(0, computeOrderTotal(order) - (order.amountPaid || 0));
}

/** The money a mutation accepts: a positive, finite amount not exceeding `max`, the caller's ceiling
 *  (an order's outstanding balance; none for an expense). Hooks enforce it; forms only mirror it. */
export function isPayableAmount(value: number, max = Number.POSITIVE_INFINITY): boolean {
  return Number.isFinite(value) && value > 0 && value <= max;
}

export function getPaymentStatus(order: Order): PaymentStatus {
  const amountPaid = order.amountPaid || 0;
  if (amountPaid <= 0) return "Unpaid";
  return amountPaid >= computeOrderTotal(order) ? "Paid" : "Partial";
}