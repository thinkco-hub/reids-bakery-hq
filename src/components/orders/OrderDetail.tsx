import React, { useId, useState } from "react";
import Modal from "../common/Modal";
import OrderStatusBadge from "./OrderStatusBadge";
import PaymentStatusBadge from "./PaymentStatusBadge";
import EditOrderModal from "./EditOrderModal";
import EditHistoryList from "../common/EditHistoryList";
import SelectField from "../common/SelectField";
import Button from "../common/Button";
import Table from "../common/Table";
import Toast from "../common/Toast";
import { useAnnounce } from "../common/Announcer";
import {
  ArrowLeft02Icon,
  CheckIcon,
  ChevronRightIcon,
} from "../icons";
import { addDaysISO, todayISO } from "../../utils/dates";
import { formatMoney } from "../../utils/money";
import {
  computeAmountDue,
  computeOrderTotal,
  getOrderShortfalls,
  getPaymentStatus,
  isPayableAmount,
  isValidDeliveryDate,
  nextStatus,
  ORDER_STATUSES,
  PAYMENT_METHODS,
} from "../../utils/orders";
import type { FormEvent } from "react";
import type {
  Client,
  EditOrderInput,
  MenuItemStock,
  Order,
  OrderDeliveryInput,
  OrderId,
  OrderItem,
  OrderPaymentInput,
  OrderStatus,
  PaymentMethod,
} from "../../types/domain";

const STATUS_ACTION_LABEL: Partial<Record<OrderStatus, string>> = {
  Pending: "Mark In Production",
  "In Production": "Mark Ready",
};

function ScheduleDeliveryModal({
  order,
  onClose,
  onSchedule,
}: {
  order: Order;
  onClose: () => void;
  onSchedule: (data: OrderDeliveryInput) => void;
}) {
  const [deliveryDate, setDeliveryDate] = useState(order.deliveryDate || "");
  const [assignedTo, setAssignedTo] = useState(order.assignedTo || "");
  const headingId = useId();
  const dateFieldId = useId();
  const staffFieldId = useId();

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!deliveryDate || !assignedTo || !isValidDeliveryDate(deliveryDate)) return;
    onSchedule({ deliveryDate, assignedTo });
    onClose();
  };

  return (
    <Modal
      labelledBy={headingId}
      onClose={onClose}
      className="bg-white p-6 rounded-2xl shadow-2xl w-full max-w-sm animate-fadeIn max-h-[90dvh] overflow-y-auto overscroll-contain"
    >
      <form onSubmit={handleSubmit}>
        <h2 id={headingId} className="text-2xl font-bold text-ink mb-6">Schedule Delivery</h2>
        <div className="space-y-4">
          <div>
            <label htmlFor={dateFieldId} className="block text-sm font-semibold text-gray-700 mb-1">Delivery Date</label>
            <input
              id={dateFieldId}
              type="date"
              value={deliveryDate}
              onChange={(e) => setDeliveryDate(e.target.value)}
              min={addDaysISO(todayISO(), 1)}
              className="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-brand-strong focus:border-brand-strong outline-none text-gray-800"
              required
            />
          </div>
          <div>
            <label htmlFor={staffFieldId} className="block text-sm font-semibold text-gray-700 mb-1">Assigned Staff / Driver</label>
            <input
              id={staffFieldId}
              type="text"
              value={assignedTo}
              onChange={(e) => setAssignedTo(e.target.value)}
              placeholder="e.g. Juan Dela Cruz"
              className="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-brand-strong focus:border-brand-strong outline-none text-gray-800"
              required
            />
          </div>
        </div>
        <div className="mt-6 flex flex-col-reverse gap-3 border-t border-gray-100 pt-4 sm:flex-row sm:justify-end">
          <Button type="button" variant="secondary" size="lg" className="w-full sm:w-auto" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" size="lg" className="w-full sm:w-auto">
            Save
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function RecordPaymentModal({
  order,
  onClose,
  onRecord,
}: {
  order: Order;
  onClose: () => void;
  onRecord: (data: OrderPaymentInput) => void;
}) {
  const amountDue = computeAmountDue(order);
  const [method, setMethod] = useState<PaymentMethod>(order.paymentMethod || PAYMENT_METHODS[0]);
  const [amount, setAmount] = useState(amountDue > 0 ? amountDue.toFixed(2) : "");
  const headingId = useId();
  const methodFieldId = useId();
  const amountFieldId = useId();

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const parsed = parseFloat(amount);
    // Presentation only, so the form cannot offer a figure the mutation will
    // refuse; useOrders.recordOrderPayment holds the invariant.
    if (!method || !isPayableAmount(parsed, amountDue)) return;
    onRecord({ method, amount: parsed });
    onClose();
  };

  return (
    <Modal
      labelledBy={headingId}
      onClose={onClose}
      className="bg-white p-6 rounded-2xl shadow-2xl w-full max-w-sm animate-fadeIn max-h-[90dvh] overflow-y-auto overscroll-contain"
    >
      <form onSubmit={handleSubmit}>
        <h2 id={headingId} className="text-2xl font-bold text-ink mb-6">Record Payment</h2>
        <div className="space-y-4">
          <div>
            <label htmlFor={methodFieldId} className="block text-sm font-semibold text-gray-700 mb-1">Payment Method</label>
            <SelectField
              id={methodFieldId}
              value={method}
              onChange={(e) => setMethod(e.target.value as PaymentMethod)}
              className="w-full pl-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-brand-strong focus:border-brand-strong outline-none text-gray-800"
            >
              {PAYMENT_METHODS.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </SelectField>
          </div>
          <div>
            <label htmlFor={amountFieldId} className="block text-sm font-semibold text-gray-700 mb-1">Amount Received</label>
            <input
              id={amountFieldId}
              type="number"
              inputMode="decimal"
              min="0.01"
              max={amountDue.toFixed(2)}
              step="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-brand-strong focus:border-brand-strong outline-none text-gray-800"
              required
            />
            <p className="text-xs text-gray-500 mt-1">Amount due: {formatMoney(amountDue)}</p>
          </div>
        </div>
        <div className="mt-6 flex flex-col-reverse gap-3 border-t border-gray-100 pt-4 sm:flex-row sm:justify-end">
          <Button type="button" variant="secondary" size="lg" className="w-full sm:w-auto" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" size="lg" className="w-full sm:w-auto">
            Save
          </Button>
        </div>
      </form>
    </Modal>
  );
}

interface OrderDetailProps {
  order: Order;
  client: Client | undefined;
  menuInventory: MenuItemStock[];
  onBack: () => void;
  onAdvanceStatus: (id: OrderId, status: OrderStatus | null) => void;
  onScheduleDelivery: (id: OrderId, data: OrderDeliveryInput) => void;
  onMarkDelivered: (id: OrderId) => void;
  onRecordPayment: (id: OrderId, data: OrderPaymentInput) => void;
  onEditOrder: (
    id: OrderId,
    input: EditOrderInput,
    itemName: (line: OrderItem) => string
  ) => boolean;
  onGoToProduction: () => void;
}

export default function OrderDetail({
  order,
  client,
  menuInventory,
  onBack,
  onAdvanceStatus,
  onScheduleDelivery,
  onMarkDelivered,
  onRecordPayment,
  onEditOrder,
  onGoToProduction,
}: OrderDetailProps) {
  const [isScheduling, setIsScheduling] = useState(false);
  const [isRecordingPayment, setIsRecordingPayment] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const itemsHeadingId = useId();
  const announce = useAnnounce();
  const shortfalls = order.status !== "Delivered" ? getOrderShortfalls(order, menuInventory) : [];
  const total = computeOrderTotal(order);
  const amountDue = computeAmountDue(order);
  const paymentStatus = getPaymentStatus(order);
  const advanceLabel = STATUS_ACTION_LABEL[order.status];
  const currentStatusIdx = ORDER_STATUSES.indexOf(order.status);

  const itemName = (line: OrderItem) =>
    menuInventory.find((m) => m.id === line.menuItemId)?.name || line.name || line.menuItemId;

  const showToast = (message: string) => {
    announce(message);
    setToast(message);
  };

  return (
    <div className="max-w-6xl mx-auto animate-fadeIn pb-10 w-full">
      {isScheduling && (
        <ScheduleDeliveryModal
          order={order}
          onClose={() => setIsScheduling(false)}
          onSchedule={(data) => {
            onScheduleDelivery(order.id, data);
            showToast(`Delivery scheduled for ${data.deliveryDate}.`);
          }}
        />
      )}

      {isRecordingPayment && (
        <RecordPaymentModal
          order={order}
          onClose={() => setIsRecordingPayment(false)}
          onRecord={(data) => {
            onRecordPayment(order.id, data);
            showToast(`Payment of ${formatMoney(data.amount)} recorded.`);
          }}
        />
      )}

      {isEditing && (
        <EditOrderModal
          order={order}
          client={client}
          menuInventory={menuInventory}
          onClose={() => setIsEditing(false)}
          onSave={(input) => {
            const updated = onEditOrder(order.id, input, itemName);
            setIsEditing(false);
            if (updated) showToast(`Order ${order.id} updated.`);
          }}
        />
      )}

      <nav aria-label="Breadcrumbs" className="mb-4">
        <ol className="flex flex-wrap items-center gap-1.5 text-sm text-gray-500">
          <li>
            <button
              type="button"
              onClick={onBack}
              className="-mx-1 inline-flex min-h-11 items-center rounded px-1 hover:text-brand-strong hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-strong"
            >
              Orders
            </button>
          </li>
          <li aria-hidden="true" className="flex items-center text-gray-400">
            <ChevronRightIcon className="h-4 w-4" />
          </li>
          <li aria-current="page" className="font-semibold text-ink">{order.id}</li>
        </ol>
      </nav>

      {/* Back button w-11 + gap-3 = 56px = ml-14, so phone controls stay at the order number's left edge. */}
      <div className="flex flex-col gap-4 mb-6 md:flex-row md:items-start md:justify-between">
        <div className="flex shrink-0 items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back to orders"
            className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-lg border border-gray-200 bg-white text-gray-600 shadow-sm transition-colors hover:bg-gray-50 hover:text-brand-strong focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-strong"
          >
            <ArrowLeft02Icon className="h-5 w-5" />
          </button>
          <div className="flex flex-col gap-1">
            <h2 className="text-2xl font-bold text-ink md:text-3xl">Order {order.id}</h2>
            <p className="text-sm text-gray-500">Requested for {order.requestedDate}</p>
          </div>
        </div>
        {/* Separate flex units: a shared wrap container let actions reflow onto the pills' row. */}
        <div className="ml-14 flex flex-col items-start gap-3 md:ml-0 md:items-end xl:flex-row xl:flex-wrap xl:items-center">
          <div className="flex flex-wrap items-center gap-2 md:justify-end">
            <OrderStatusBadge status={order.status} />
            <PaymentStatusBadge status={paymentStatus} />
          </div>
          <div className="flex flex-wrap items-center gap-2 md:justify-end">
            <Button
              variant="secondary"
              size="pill"
              onClick={() => setIsEditing(true)}
              disabled={order.status === "Delivered"}
              title={order.status === "Delivered" ? "Delivered orders can no longer be edited" : undefined}
            >
              Edit Details
            </Button>
            {amountDue > 0 && (
              <Button variant="secondary" size="pill" onClick={() => setIsRecordingPayment(true)}>
                Record Payment
              </Button>
            )}
            {advanceLabel && (
              <Button
                variant="primary"
                size="pill"
                onClick={() => {
                  const next = nextStatus(order.status);
                  if (!next) return;
                  onAdvanceStatus(order.id, next);
                  showToast(`Order ${order.id} is now ${next}.`);
                }}
              >
                {advanceLabel}
              </Button>
            )}
            {order.status === "Ready" && (
              <>
                <Button
                  variant={order.deliveryDate ? "secondary" : "primary"}
                  size="pill"
                  onClick={() => setIsScheduling(true)}
                >
                  {order.deliveryDate ? "Reschedule Delivery" : "Schedule Delivery"}
                </Button>
                <Button
                  variant="primary"
                  size="pill"
                  disabled={!order.deliveryDate}
                  title={!order.deliveryDate ? "Schedule a delivery before marking delivered" : undefined}
                  onClick={() => {
                    onMarkDelivered(order.id);
                    showToast(`Order ${order.id} marked delivered. Stock deducted.`);
                  }}
                >
                  Mark Delivered
                </Button>
                {!order.deliveryDate && (
                  <p className="w-full text-xs text-gray-500 md:text-right">
                    Schedule a delivery before marking delivered
                  </p>
                )}
              </>
            )}
          </div>
        </div>
      </div>

      {shortfalls.length > 0 && (
        <div className="bg-red-50 border border-red-200 rounded-2xl p-4 mb-6">
          <p className="text-sm font-semibold text-red-700">
            Insufficient finished-goods stock for {shortfalls.length} {shortfalls.length === 1 ? "item" : "items"}
          </p>
          <ul className="mt-2 mb-4 space-y-1 text-sm text-red-700 tabular-nums">
            {shortfalls.map((s) => (
              <li key={s.menuItemId}>
                {s.name}: need {s.requestedQty}, have {s.available} (short {s.shortfall})
              </li>
            ))}
          </ul>
          <Button variant="primary" size="md" onClick={onGoToProduction}>
            Go to Production Runs
          </Button>
        </div>
      )}

      <div className="mb-6 grid grid-cols-1 divide-y divide-gray-200 rounded-2xl border border-gray-200 bg-white shadow-sm sm:grid-cols-3 sm:divide-y-0 sm:divide-x">
        <div className="p-4 sm:p-5">
          <p className="text-xs font-medium text-gray-500">Client</p>
          <p className="mt-1 text-base font-bold text-ink">{client ? client.name : order.customerName || "—"}</p>
          <p className="mt-1 text-xs text-gray-500">
            {client?.contact ||
              order.customerContact ||
              (order.customerName ? "Walk-in / POS customer" : "No contact on file")}
          </p>
        </div>
        <div className="p-4 sm:p-5">
          <p className="text-xs font-medium text-gray-500">Delivery</p>
          <p className="mt-1 text-base font-bold text-ink tabular-nums">{order.deliveryDate || "Not scheduled"}</p>
          {order.assignedTo && <p className="mt-1 text-xs text-gray-500">{order.assignedTo}</p>}
        </div>
        <div className="p-4 sm:p-5">
          <p className="text-xs font-medium text-gray-500">Total Amount</p>
          <p className="mt-1 text-base font-bold text-ink tabular-nums">{formatMoney(total)}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 items-start gap-4 md:gap-6 mb-6">
        <div className="md:col-span-2 bg-white rounded-2xl border border-gray-200 shadow-sm p-4 md:p-5">
          <h3 id={itemsHeadingId} className="text-lg font-bold text-ink mb-4">Order Items</h3>
          <Table label="Order items" labelledBy={itemsHeadingId} bare>
            <thead>
              <tr className="border-b border-gray-200 text-xs font-medium text-gray-500">
                <th scope="col" className="pb-3 pr-2 text-left font-medium">Item</th>
                <th scope="col" className="px-2 pb-3 text-right font-medium whitespace-nowrap">Qty</th>
                <th scope="col" className="px-2 pb-3 text-right font-medium whitespace-nowrap">Unit Price</th>
                <th scope="col" className="pb-3 pl-2 text-right font-medium whitespace-nowrap">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-sm">
              {order.items.map((line, idx) => (
                <tr key={idx}>
                  <th scope="row" className="py-3 pr-2 text-left font-medium text-gray-800">
                    {itemName(line)}
                  </th>
                  <td className="px-2 py-3 text-right text-gray-700 tabular-nums">{line.qty}</td>
                  <td className="px-2 py-3 text-right text-gray-700 tabular-nums whitespace-nowrap">{formatMoney(line.unitPrice)}</td>
                  <td className="py-3 pl-2 text-right font-semibold text-ink tabular-nums whitespace-nowrap">
                    {formatMoney(line.qty * line.unitPrice)}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t border-gray-200 text-sm">
                <th scope="row" colSpan={3} className="pt-3 text-right font-semibold text-gray-800">
                  Total Amount
                </th>
                <td className="pt-3 pl-3 text-right font-bold text-ink tabular-nums whitespace-nowrap">
                  {formatMoney(total)}
                </td>
              </tr>
            </tfoot>
          </Table>
        </div>

        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-4 md:p-5">
          <h3 className="text-lg font-bold text-ink mb-5">Order Status Timeline</h3>
          <div className="relative">
            <div aria-hidden="true" className="absolute top-3 bottom-3 left-[11px] w-0.5 bg-gray-200"></div>
            <ol className="space-y-6">
              {ORDER_STATUSES.map((status, stepIdx) => {
                const reached = stepIdx <= currentStatusIdx;
                return (
                  <li key={status} className="relative flex items-center gap-3">
                    <span
                      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${
                        reached ? "bg-espresso text-white" : "border-2 border-gray-300 bg-white"
                      }`}
                    >
                      {reached && <CheckIcon className="h-3.5 w-3.5" />}
                    </span>
                    <div className="min-w-0">
                      <p className={`text-sm leading-6 ${reached ? "font-semibold text-ink" : "font-medium text-gray-500"}`}>
                        {status}
                      </p>
                      {status === "Delivered" && order.deliveredAt && (
                        <p className="text-xs text-gray-500 tabular-nums">{order.deliveredAt}</p>
                      )}
                    </div>
                  </li>
                );
              })}
            </ol>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 items-start gap-4 md:gap-6">
        <div className="lg:col-span-2 bg-white rounded-2xl border border-gray-200 shadow-sm p-4 md:p-5">
          <h3 className="text-lg font-bold text-ink mb-3">Order Notes</h3>
          <p className={`text-sm leading-relaxed whitespace-pre-line ${order.notes ? "text-gray-800" : "text-gray-500"}`}>
            {order.notes || "No notes for this order."}
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-4 md:p-5">
          <h3 className="text-lg font-bold text-ink mb-3">Additional Information</h3>
          <dl className="divide-y divide-gray-100 text-sm">
            <div className="flex items-baseline justify-between gap-4 py-2.5 first:pt-0 last:pb-0">
              <dt className="text-gray-500">Order ID</dt>
              <dd className="font-medium text-ink">{order.id}</dd>
            </div>
            <div className="flex items-baseline justify-between gap-4 py-2.5 first:pt-0 last:pb-0">
              <dt className="text-gray-500">Created At</dt>
              <dd className="text-right font-medium text-ink tabular-nums">{order.createdAt}</dd>
            </div>
            {order.deliveredAt && (
              <div className="flex items-baseline justify-between gap-4 py-2.5 first:pt-0 last:pb-0">
                <dt className="text-gray-500">Delivered At</dt>
                <dd className="text-right font-medium text-ink tabular-nums">{order.deliveredAt}</dd>
              </div>
            )}
            <div className="flex items-baseline justify-between gap-4 py-2.5 first:pt-0 last:pb-0">
              <dt className="text-gray-500">Payment Method</dt>
              <dd className="text-right font-medium text-ink">{order.paymentMethod || "—"}</dd>
            </div>
            <div className="flex items-baseline justify-between gap-4 py-2.5 first:pt-0 last:pb-0">
              <dt className="text-gray-500">Amount Paid</dt>
              <dd className="font-medium text-ink tabular-nums">{formatMoney(order.amountPaid || 0)}</dd>
            </div>
            <div className="flex items-baseline justify-between gap-4 py-2.5 first:pt-0 last:pb-0">
              <dt className="text-gray-500">Amount Due</dt>
              <dd className="font-medium text-ink tabular-nums">{formatMoney(amountDue)}</dd>
            </div>
          </dl>
        </div>
      </div>

      {order.editHistory && order.editHistory.length > 0 && (
        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-4 md:p-5 mt-6">
          <h3 className="text-lg font-bold text-ink mb-4">Edit History</h3>
          <EditHistoryList entries={order.editHistory} />
        </div>
      )}

      {toast && <Toast message={toast} onClose={() => setToast(null)} />}
    </div>
  );
}
