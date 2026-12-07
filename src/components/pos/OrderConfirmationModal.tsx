import React, { useId } from "react";
import type { FormEvent } from "react";
import Modal from "../common/Modal";
import Button from "../common/Button";
import { ChevronRightIcon, ClipboardListIcon } from "../icons";
import { TicketCustomerFields } from "./TicketCustomerInput";
import { addDaysISO } from "../../utils/dates";
import { formatMoney } from "../../utils/money";
import { PAYMENT_METHODS } from "../../utils/orders";
import type {
  CartItem,
  CheckoutError,
  ConfirmModalState,
  ISODate,
  SaleType,
} from "../../types/domain";

const SALE_TYPES: SaleType[] = ["Walk-in", "Order"];

/** How each checkout rule reads in the confirm-row summary. */
const MISSING_RULE: Record<CheckoutError, string> = {
  "customer-name": "a customer name",
  "customer-contact": "an 11-digit contact number",
  "payment-method": "a payment method",
  "delivery-date": "a delivery date after today",
};

function listEnglish(items: string[]): string {
  return items.length > 1
    ? `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`
    : items[0] ?? "";
}

interface OrderConfirmationModalProps {
  modal: ConfirmModalState;
  cart: CartItem[];
  cartTotal: number;
  todayISO: ISODate;
  /** The attached client's name, when the ticket started from a client record. */
  linkedClientName: string | null;
  onFieldChange: (
    field: Exclude<keyof ConfirmModalState, "isOpen" | "saleType" | "clientId">,
    value: string
  ) => void;
  onSaleTypeChange: (saleType: SaleType) => void;
  onClose: () => void;
  onConfirm: () => void;
  disabled: boolean;
  /** The failing rules from validateCheckout; the footer names them. */
  errors: CheckoutError[];
}

export default function OrderConfirmationModal({
  modal,
  cart,
  cartTotal,
  todayISO,
  linkedClientName,
  onFieldChange,
  onSaleTypeChange,
  onClose,
  onConfirm,
  disabled,
  errors,
}: OrderConfirmationModalProps) {
  // An Order must be delivered after today, so the earliest pickable date is tomorrow.
  const tomorrowISO = addDaysISO(todayISO, 1);
  const headingId = useId();
  const deliveryFieldId = useId();
  const notesFieldId = useId();
  const saleTypeLabelId = useId();
  const paymentLabelId = useId();
  const paymentHelpId = `${paymentLabelId}-help`;

  // Arrow keys move the checked radio and focus with it, so each group is one
  // tab stop whose selection is reachable without a mouse.
  const roveGroup = (
    event: React.KeyboardEvent<HTMLButtonElement>,
    values: readonly string[],
    current: string,
    select: (value: string) => void
  ) => {
    const step =
      event.key === "ArrowRight" || event.key === "ArrowDown"
        ? 1
        : event.key === "ArrowLeft" || event.key === "ArrowUp"
        ? -1
        : 0;
    if (!step) return;
    event.preventDefault();
    const currentIndex = values.indexOf(current);
    // With nothing checked yet, either arrow lands on an end of the group.
    const next =
      currentIndex === -1
        ? values[step > 0 ? 0 : values.length - 1]
        : values[(currentIndex + step + values.length) % values.length];
    select(next);
    const radios = event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>(
      '[role="radio"]'
    );
    radios?.[values.indexOf(next)]?.focus();
  };

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (disabled) return;
    onConfirm();
  };

  return (
    <Modal
      labelledBy={headingId}
      onClose={onClose}
      className="bg-white p-6 md:p-8 rounded-2xl shadow-2xl w-full max-w-md max-h-[90dvh] overflow-y-auto overscroll-contain animate-fadeIn"
    >
      <form onSubmit={handleSubmit}>
      <div className="flex items-center gap-3 mb-2">
          <div className="w-10 h-10 rounded-full flex items-center justify-center text-white bg-brand-strong">
            <ClipboardListIcon className="w-5 h-5" />
          </div>
          <h2 id={headingId} className="text-2xl font-bold text-ink">
            Confirm Order
          </h2>
        </div>
        <p className="text-gray-500 text-sm mb-6 ml-13">
          Please double-check the order details below.
        </p>

        <div className="max-h-[30vh] overflow-y-auto mb-6 bg-gray-50 rounded-lg p-3 border border-gray-100">
          <ul className="divide-y divide-gray-200">
            {cart.map((item) => (
              <li
                key={item.id}
                className="py-3 flex justify-between text-sm"
              >
                <span className="font-medium text-gray-800">
                  <span className="text-gray-500 mr-2">{item.qty}x</span>{" "}
                  {item.name}
                </span>
                <span className="font-bold text-ink tabular-nums">
                  {formatMoney(item.price * item.qty)}
                </span>
              </li>
            ))}
          </ul>
        </div>

        <div className="flex justify-between items-center mb-6 text-xl font-bold text-ink px-2">
          <span>Total to Charge:</span>
          <span className="text-brand-strong tabular-nums">{formatMoney(cartTotal)}</span>
        </div>

        <div className="mb-6">
          <p id={saleTypeLabelId} className="text-sm font-semibold text-gray-700 mb-2">Sale Type</p>
          <div
            role="radiogroup"
            aria-labelledby={saleTypeLabelId}
            className="grid grid-cols-2 gap-2"
          >
            {SALE_TYPES.map((type) => (
              <button
                key={type}
                type="button"
                role="radio"
                aria-checked={modal.saleType === type}
                tabIndex={modal.saleType === type ? 0 : -1}
                onClick={() => onSaleTypeChange(type)}
                onKeyDown={(e) =>
                  roveGroup(e, SALE_TYPES, modal.saleType, (value) =>
                    onSaleTypeChange(value as SaleType)
                  )
                }
                className={`py-2.5 rounded-lg border text-sm font-semibold transition-colors ${
                  modal.saleType === type
                    ? "border-brand-strong bg-orange-50 text-brand-strong"
                    : "border-gray-300 text-gray-700 hover:bg-gray-50"
                }`}
              >
                {type}
              </button>
            ))}
          </div>
        </div>

        <div className="mb-6">
          <TicketCustomerFields
            name={modal.customerName}
            contact={modal.customerContact}
            onNameChange={(value) => onFieldChange("customerName", value)}
            onContactChange={(value) => onFieldChange("customerContact", value)}
            required
            nameHint="Required for every sale."
            contactHint="Required — 11 digits, e.g. 09171234567."
          />
          {linkedClientName && (
            <p
              role="status"
              className={`text-xs mt-1.5 ${
                modal.clientId ? "text-gray-500" : "font-medium text-amber-700"
              }`}
            >
              {modal.clientId
                ? `Will be added to ${linkedClientName}'s client history.`
                : `Details changed — this order will not appear in ${linkedClientName}'s history.`}
            </p>
          )}
        </div>

        {modal.saleType === "Order" && (
          <div className="mb-6">
            <label htmlFor={deliveryFieldId} className="block text-sm font-semibold text-gray-700 mb-2">
              Delivery Date
            </label>
            <input
              id={deliveryFieldId}
              type="date"
              min={tomorrowISO}
              value={modal.deliveryDate}
              onChange={(e) => onFieldChange("deliveryDate", e.target.value)}
              className="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-brand-strong focus:border-brand-strong outline-none text-gray-800"
            />
            {modal.deliveryDate && modal.deliveryDate <= todayISO ? (
              <p role="alert" className="text-xs font-semibold text-red-700 mt-1.5">
                Delivery date must be after today. Choose Walk-in for a same-day sale.
              </p>
            ) : (
              <p className="text-xs text-gray-500 mt-1.5">
                {modal.deliveryDate
                  ? "This order will be tracked in Orders (production & delivery)."
                  : "Pick a delivery date after today to place this order."}
              </p>
            )}
          </div>
        )}

        <div className="mb-6">
          <p id={paymentLabelId} className="text-sm font-semibold text-gray-700 mb-2">Payment Method</p>
          <div
            role="radiogroup"
            aria-labelledby={paymentLabelId}
            aria-describedby={!modal.paymentMethod ? paymentHelpId : undefined}
            className="grid grid-cols-2 gap-2"
          >
            {PAYMENT_METHODS.map((method, index) => (
              <button
                key={method}
                type="button"
                role="radio"
                aria-checked={modal.paymentMethod === method}
                tabIndex={
                  modal.paymentMethod === method || (!modal.paymentMethod && index === 0)
                    ? 0
                    : -1
                }
                onClick={() => onFieldChange("paymentMethod", method)}
                onKeyDown={(e) =>
                  roveGroup(e, PAYMENT_METHODS, modal.paymentMethod, (value) =>
                    onFieldChange("paymentMethod", value)
                  )
                }
                className={`py-2.5 rounded-lg border text-sm font-semibold transition-colors ${
                  modal.paymentMethod === method
                    ? "border-brand-strong bg-orange-50 text-brand-strong"
                    : "border-gray-300 text-gray-700 hover:bg-gray-50"
                }`}
              >
                {method}
              </button>
            ))}
          </div>
          {!modal.paymentMethod && (
            <p id={paymentHelpId} className="mt-1.5 text-xs text-gray-500">
              Required to confirm the sale.
            </p>
          )}
        </div>

        <details className="group mb-2">
          <summary className="inline-flex min-h-[2.75rem] cursor-pointer select-none items-center gap-1.5 text-sm font-semibold text-brand-strong hover:underline list-none [&::-webkit-details-marker]:hidden">
            <ChevronRightIcon className="h-4 w-4 transition-transform group-open:rotate-90" />
            {modal.notes ? "Note" : "Add a note"}
          </summary>
          <label htmlFor={notesFieldId} className="sr-only">
            Notes on Order
          </label>
          <textarea
            id={notesFieldId}
            rows={2}
            placeholder="Special instructions, allergies, packaging..."
            value={modal.notes}
            onChange={(e) => onFieldChange("notes", e.target.value)}
            className="mt-1 w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-brand-strong focus:border-brand-strong outline-none text-gray-800 resize-none"
          />
        </details>

        <div className="sticky bottom-0 z-10 -mx-6 md:-mx-8 -mb-6 md:-mb-8 bg-gray-50 px-6 md:px-8 pt-4 pb-6 md:pb-8 shadow-[0_-4px_6px_-1px_rgb(0_0_0/0.05)]">
          {errors.length > 0 && (
            <p className="mb-3 text-sm font-medium text-gray-600">
              To confirm, add {listEnglish(errors.map((error) => MISSING_RULE[error]))}.
            </p>
          )}
          <div className="flex gap-3">
            <Button type="button" variant="secondary" size="lg" className="flex-1" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="cta" size="lg" className="flex-1" disabled={disabled}>
              Confirm Order
            </Button>
          </div>
        </div>
      </form>
    </Modal>
  );
}