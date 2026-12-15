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
  Calendar03Icon,
  CheckIcon,
  MinusIcon,
  PhilippinePesoIcon,
  User02Icon,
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
      overlayClassName="z-[100] bg-black/50 backdrop-blur-sm p-4"
      className="bg-white p-6 md:p-8 rounded-2xl shadow-2xl w-full max-w-sm animate-fadeIn"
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
        <div className="flex gap-3 mt-8">
          <Button type="button" variant="secondary" size="lg" className="flex-1" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" size="lg" className="flex-1">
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
      overlayClassName="z-[100] bg-black/50 backdrop-blur-sm p-4"
      className="bg-white p-6 md:p-8 rounded-2xl shadow-2xl w-full max-w-sm animate-fadeIn"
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
        <div className="flex gap-3 mt-8">
          <Button type="button" variant="secondary" size="lg" className="flex-1" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" size="lg" className="flex-1">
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

      <nav aria-label="Breadcrumb" className="mb-6">
        <ol className="flex items-center text-[0.9375rem] text-gray-500 font-medium tracking-wide">
          <li>
            <button
              onClick={onBack}
              className="-my-2 py-2 hover:text-brand-strong transition-colors"
            >
              Orders
            </button>
          </li>
          <li aria-hidden="true" className="mx-2 text-gray-500">&gt;</li>
          <li aria-current="page" className="text-ink font-bold">Order Details</li>
        </ol>
      </nav>

      <div className="flex flex-col gap-3 mb-8 md:flex-row md:items-start md:justify-between">
        <div className="flex shrink-0 items-center gap-4">
          <button
            onClick={onBack}
            aria-label="Back to orders"
            className="w-10 h-10 flex items-center justify-center bg-gray-100 hover:bg-gray-300 rounded-lg transition-colors text-gray-700 flex-shrink-0"
          >
            <ArrowLeft02Icon className="w-5 h-5" />
          </button>
          <div className="flex flex-col gap-2">
            <h2 className="text-[1.625rem] md:text-[2rem] font-bold text-ink leading-none">Order {order.id}</h2>
            <p className="text-gray-500 text-[0.9375rem] font-medium tracking-wide">
              Requested for {order.requestedDate}
            </p>
          </div>
        </div>
        {/* Pills and actions are separate flex units: one shared wrap container let the
            buttons reflow onto the pills' row. On phones they stack under the title, sharing
            its left edge so a wrapped row keeps that edge still. From md they sit opposite the
            title and run to the right edge, and at xl they merge into the single desktop line. */}
        <div className="ml-14 flex flex-col items-start gap-3 md:ml-0 md:items-end xl:flex-row xl:flex-wrap xl:items-center">
          <div className="flex flex-wrap items-center gap-3 md:justify-end">
            <OrderStatusBadge status={order.status} />
            <PaymentStatusBadge status={paymentStatus} />
          </div>
          <div className="flex flex-wrap items-center gap-3 md:justify-end">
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
                variant="secondary"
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
                <Button variant="secondary" size="pill" onClick={() => setIsScheduling(true)}>
                  {order.deliveryDate ? "Reschedule Delivery" : "Schedule Delivery"}
                </Button>
                <Button
                  size="pill"
                  onClick={() => {
                    onMarkDelivered(order.id);
                    showToast(`Order ${order.id} marked delivered. Stock deducted.`);
                  }}
                >
                  Mark Delivered
                </Button>
              </>
            )}
          </div>
        </div>
      </div>

      {shortfalls.length > 0 && (
        <div className="bg-red-50 border border-red-200 rounded-2xl p-4 mb-6">
          <p className="text-sm font-bold text-red-700 mb-2">
            Insufficient finished-goods stock for {shortfalls.length} item(s)
          </p>
          <ul className="text-sm text-red-700 space-y-1 mb-3">
            {shortfalls.map((s) => (
              <li key={s.menuItemId}>
                {s.name}: need {s.requestedQty}, have {s.available} (short {s.shortfall})
              </li>
            ))}
          </ul>
          <Button variant="danger" size="md" onClick={onGoToProduction}>
            Go to Production Runs
          </Button>
        </div>
      )}

      <div className="bg-white rounded-2xl border border-gray-200 shadow-sm mb-6 flex flex-col md:flex-row divide-y md:divide-y-0 md:divide-x divide-gray-200">
        <div className="flex-1 p-6 flex flex-col items-start">
          <p className="text-xs font-bold text-gray-800 mb-4 tracking-wide">Client</p>
          <div className="flex items-center">
            <div className="w-12 h-12 rounded-full bg-amber-disc text-espresso flex items-center justify-center mr-4">
              <User02Icon className="w-6 h-6" />
            </div>
            <div>
              <p className="text-base font-bold text-ink">{client ? client.name : order.customerName || "—"}</p>
              <p className="text-xs text-gray-500 font-medium">
                {client?.contact ||
                  order.customerContact ||
                  (order.customerName ? "Walk-in / POS customer" : "No contact on file")}
              </p>
            </div>
          </div>
        </div>
        <div className="flex-1 p-6 flex flex-col md:items-center">
          <div className="w-full max-w-[220px]">
            <p className="text-xs font-bold text-gray-800 mb-4 tracking-wide">Delivery</p>
            <div className="flex items-center">
              <div className="w-12 h-12 rounded-full bg-amber-disc text-espresso flex items-center justify-center mr-4">
                <Calendar03Icon className="w-6 h-6" />
              </div>
              <div>
                <p className="text-base font-bold text-ink">{order.deliveryDate || "Not scheduled"}</p>
                <p className="text-xs text-gray-500 font-medium">{order.assignedTo || "—"}</p>
              </div>
            </div>
          </div>
        </div>
        <div className="flex-1 p-6 flex flex-col md:items-end">
          <div className="w-full max-w-[200px]">
            <p className="text-xs font-bold text-gray-800 mb-4 tracking-wide">Total Amount</p>
            <div className="flex items-center">
              <div className="w-12 h-12 rounded-full bg-amber-disc text-espresso flex items-center justify-center mr-4">
                <PhilippinePesoIcon className="w-6 h-6" />
              </div>
              <div>
                <p className="text-base font-bold text-ink tabular-nums">{formatMoney(total)}</p>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">
        <div className="lg:col-span-2 bg-white rounded-2xl border border-gray-200 shadow-sm p-6">
          <h3 id={itemsHeadingId} className="text-lg font-bold text-ink mb-6">Order Items</h3>
          <Table label="Order items" labelledBy={itemsHeadingId} bare>
            <thead>
              <tr className="border-b border-gray-100 text-xs font-semibold text-gray-500">
                <th scope="col" className="pb-4 font-medium">Item</th>
                <th scope="col" className="pb-4 text-center font-medium">Quantity</th>
                <th scope="col" className="pb-4 text-right font-medium">Unit Price</th>
                <th scope="col" className="pb-4 text-right font-medium">Total</th>
              </tr>
            </thead>
            <tbody className="text-sm border-b border-gray-200">
              {order.items.map((line, idx) => (
                <tr key={idx}>
                  <th scope="row" className="py-4 text-left">
                    <span className="font-medium text-gray-800">{itemName(line)}</span>
                  </th>
                  <td className="py-4 text-center text-gray-700">{line.qty}</td>
                  <td className="py-4 text-right text-gray-700 tabular-nums">{formatMoney(line.unitPrice)}</td>
                  <td className="py-4 text-right font-semibold text-ink tabular-nums">
                    {formatMoney(line.qty * line.unitPrice)}
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
          <div className="flex justify-end mt-6">
            <div className="w-64 space-y-3 text-sm">
              <div className="flex justify-between font-bold text-base pt-2">
                <span className="text-gray-800">Total Amount</span>
                <span className="text-ink tabular-nums">{formatMoney(total)}</span>
              </div>
            </div>
          </div>
        </div>

        <div className="lg:col-span-1 bg-white rounded-2xl border border-gray-200 shadow-sm p-6">
          <div className="flex items-center mb-8">
            <h3 className="text-base font-bold text-ink">Order Status Timeline</h3>
          </div>
          <div className="relative space-y-8 pl-1">
            <div className="absolute top-2 bottom-2 left-[15px] w-0.5 bg-gray-200 z-0"></div>
            {ORDER_STATUSES.map((status) => {
              const currentIdx = ORDER_STATUSES.indexOf(order.status);
              const stepIdx = ORDER_STATUSES.indexOf(status);
              const reached = stepIdx <= currentIdx;
              return (
                <div key={status} className="relative flex items-start gap-5 z-10">
                  <div
                    className={`w-6 h-6 rounded-full flex items-center justify-center ring-4 flex-shrink-0 ${
                      reached ? "bg-blue-500 ring-blue-100" : "bg-gray-400 ring-gray-100"
                    }`}
                  >
                    {reached ? (
                      <CheckIcon className="w-4 h-4 text-white" />
                    ) : (
                      <MinusIcon className="w-4 h-4 text-white" />
                    )}
                  </div>
                  <div className="pt-0.5">
                    <h4 className="font-bold text-sm text-ink leading-none">{status}</h4>
                    {status === "Delivered" && order.deliveredAt && (
                      <p className="text-[0.625rem] text-gray-500 mt-1.5 leading-none">{order.deliveredAt}</p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white rounded-2xl border border-gray-200 shadow-sm p-6">
          <div className="flex items-center mb-4">
            <h3 className="text-base font-bold text-ink">Order Notes</h3>
          </div>
          <div className="bg-orange-50 rounded-lg p-4 text-sm text-espresso font-medium">
            {order.notes || "No notes for this order."}
          </div>
        </div>

        <div className="lg:col-span-1 bg-white rounded-2xl border border-gray-200 shadow-sm p-6">
          <div className="flex items-center mb-6">
            <h3 className="text-base font-bold text-ink">Additional Information</h3>
          </div>
          <div className="space-y-4 text-sm">
            <div className="flex justify-between items-center border-b border-gray-100 pb-3">
              <span className="text-gray-500 font-medium">Order ID</span>
              <span className="text-ink font-medium">{order.id}</span>
            </div>
            <div className="flex justify-between items-center border-b border-gray-100 pb-3">
              <span className="text-gray-500 font-medium">Created At</span>
              <span className="text-ink font-medium text-xs text-right">{order.createdAt}</span>
            </div>
            {order.deliveredAt && (
              <div className="flex justify-between items-center border-b border-gray-100 pb-3">
                <span className="text-gray-500 font-medium">Delivered At</span>
                <span className="text-ink font-medium text-xs text-right">{order.deliveredAt}</span>
              </div>
            )}
            <div className="flex justify-between items-center border-b border-gray-100 pb-3">
              <span className="text-gray-500 font-medium">Payment Method</span>
              <span className="text-ink font-medium text-xs text-right">{order.paymentMethod || "—"}</span>
            </div>
            <div className="flex justify-between items-center border-b border-gray-100 pb-3">
              <span className="text-gray-500 font-medium">Amount Paid</span>
              <span className="text-ink font-medium text-xs text-right tabular-nums">{formatMoney(order.amountPaid || 0)}</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-gray-500 font-medium">Amount Due</span>
              <span className="text-ink font-medium text-xs text-right tabular-nums">{formatMoney(amountDue)}</span>
            </div>
          </div>
        </div>
      </div>

      {order.editHistory && order.editHistory.length > 0 && (
        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6 mt-6">
          <h3 className="text-base font-bold text-ink mb-4">Edit History</h3>
          <EditHistoryList entries={order.editHistory} />
        </div>
      )}

      {toast && <Toast message={toast} onClose={() => setToast(null)} />}
    </div>
  );
}
