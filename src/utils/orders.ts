import { todayISO } from "./dates";
import { buildEditHistoryEntry, diffField, diffLines } from "./editHistory";
import { roundMoney } from "./money";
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
  return order.items
    .map((line) => {
      const menuItem = menuInventory.find((m) => m.id === line.menuItemId);
      if (!menuItem) return null;
      return {
        menuItemId: line.menuItemId,
        name: menuItem.name,
        requestedQty: line.qty,
        available: menuItem.qty,
        shortfall: Math.max(0, line.qty - menuItem.qty),
      };
    })
    // Type predicate (not a plain truthy check) is required so TS can
    // narrow this to OrderShortfall[] without an `as` cast. Behaviorally
    // identical: the preceding map only ever returns null or a
    // shortfall object, never any other falsy value.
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

/** Whether an order edit is submittable; the edit modal's disabled state and
 *  useOrders.editOrder read the same rule. A client order owns its customer
 *  details, so only a walk-in's name and contact are checked. */
export function canSaveOrderEdit(
  order: Order,
  {
    customerName,
    customerContact,
    itemCount,
  }: { customerName: string; customerContact: string; itemCount: number }
): boolean {
  if (order.status === "Delivered" || itemCount === 0) return false;
  if (order.clientId !== null) return true;
  return !!customerName.trim() && isValidCustomerContact(customerContact);
}

export interface OrderEditResult {
  order: Order;
  changes: FieldEdit[];
}

/**
 * The order edit as data: guard, field diff and history entry. The caller
 * supplies the item name because names resolve against the catalogue.
 */
export function buildOrderEdit(
  order: Order,
  input: EditOrderInput,
  editedBy: string,
  itemName: (line: OrderItem) => string
): OrderEditResult | null {
  const canSave = canSaveOrderEdit(order, {
    customerName: input.customerName,
    customerContact: input.customerContact,
    itemCount: input.items.length,
  });
  if (!canSave) return null;
  const isClientOrder = order.clientId !== null;

  const changes: FieldEdit[] = [];
  if (!isClientOrder) {
    const name = diffField("customerName", "Customer name", order.customerName || "", input.customerName);
    if (name) changes.push(name);
    const contact = diffField("customerContact", "Contact number", order.customerContact || "", input.customerContact);
    if (contact) changes.push(contact);
  }
  const items = diffLines(
    "items",
    "Ordered items",
    order.items,
    input.items,
    (line) => `${line.qty} × ${itemName(line)}`
  );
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

/**
 * The money a mutation accepts: a positive, finite amount that does not exceed
 * `max`, the ceiling the caller owns (an order's outstanding balance; an
 * expense has none). Hooks enforce it; forms only mirror it for the user.
 */
export function isPayableAmount(value: number, max = Number.POSITIVE_INFINITY): boolean {
  return Number.isFinite(value) && value > 0 && value <= max;
}

export function getPaymentStatus(order: Order): PaymentStatus {
  const amountPaid = order.amountPaid || 0;
  if (amountPaid <= 0) return "Unpaid";
  return amountPaid >= computeOrderTotal(order) ? "Paid" : "Partial";
}