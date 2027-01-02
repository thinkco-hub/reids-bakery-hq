import React, { useId, useState } from "react";
import Modal from "../common/Modal";
import EditHistoryList from "../common/EditHistoryList";
import SelectField from "../common/SelectField";
import Button from "../common/Button";
import { Cancel01Icon, PlusIcon } from "../icons";
import type { FormEvent } from "react";
import { formatMoney } from "../../utils/money";
import { parseFormNumber } from "../../utils/catalogue";
import { isValidCustomerContact, toContactDigits, validateOrderEdit } from "../../utils/orders";
import type { Client, EditOrderInput, Order, OrderItem, PosProduct } from "../../types/domain";

interface Line {
  key: string;
  menuItemId: string;
  name: string;
  qty: string;
  unitPrice: number;
}

let nextRowKey = 1;
const makeLine = (line: Omit<Line, "key">): Line => ({ key: `line-${nextRowKey++}`, ...line });

const lineName = (line: OrderItem | Line, menuItems: PosProduct[]) =>
  menuItems.find((m) => m.id === line.menuItemId)?.name || line.name || line.menuItemId;

interface EditOrderModalProps {
  order: Order;
  client: Client | undefined;
  menuItems: PosProduct[];
  onClose: () => void;
  onSave: (input: EditOrderInput) => void;
}

export default function EditOrderModal({ order, client, menuItems, onClose, onSave }: EditOrderModalProps) {
  const isClientOrder = order.clientId !== null;
  const headingId = useId();
  const nameFieldId = useId();
  const contactFieldId = useId();
  const [customerName, setCustomerName] = useState(order.customerName || "");
  const [customerContact, setCustomerContact] = useState(order.customerContact || "");
  const [lines, setLines] = useState<Line[]>(
    order.items.map((item) =>
      makeLine({
        menuItemId: item.menuItemId,
        name: item.name || "",
        qty: String(item.qty),
        unitPrice: item.unitPrice,
      })
    )
  );

  const updateLine = (idx: number, patch: Partial<Line>) =>
    setLines((prev) => prev.map((line, i) => (i === idx ? { ...line, ...patch } : line)));
  const changeItem = (idx: number, menuItemId: string) => {
    const menuItem = menuItems.find((m) => m.id === menuItemId);
    updateLine(idx, {
      menuItemId,
      name: menuItem?.name || "",
      unitPrice: menuItem ? menuItem.price : 0,
    });
  };
  const addLine = () =>
    setLines((prev) => [...prev, makeLine({ menuItemId: "", name: "", qty: "", unitPrice: 0 })]);
  const removeLine = (idx: number) => setLines((prev) => prev.filter((_, i) => i !== idx));

  // Every row stays in the draft; invalid rows disable Save instead of being dropped silently.
  const items: OrderItem[] = lines.map((l) => ({
    menuItemId: l.menuItemId,
    name: lineName(l, menuItems),
    qty: Number(l.qty),
    unitPrice: l.unitPrice,
  }));
  const draft: EditOrderInput = { customerName, customerContact, items };
  const evaluation = validateOrderEdit(order, draft);
  const canSave = evaluation.ok;
  const contactOk = isValidCustomerContact(customerContact);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!evaluation.ok) return;
    onSave(draft);
  };

  return (
    <Modal
      labelledBy={headingId}
      onClose={onClose}
      className="bg-white p-6 rounded-2xl shadow-2xl w-full max-w-lg animate-fadeIn max-h-[90dvh] overflow-y-auto overscroll-contain"
    >
      <form onSubmit={handleSubmit}>
        <h2 id={headingId} className="text-2xl font-bold text-ink mb-6">Edit Order {order.id}</h2>

        <div className="space-y-4">
          {isClientOrder && (
            <p className="text-xs text-gray-500 bg-gray-50 rounded-lg px-3 py-2">
              This order is linked to a client. Customer details are managed in the Clients record; only items can be edited here.
            </p>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor={nameFieldId} className="block text-sm font-semibold text-gray-700 mb-1">Customer Name</label>
              <input
                id={nameFieldId}
                type="text"
                value={isClientOrder ? client?.name || "—" : customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                disabled={isClientOrder}
                className="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-brand-strong focus:border-brand-strong outline-none text-gray-800 disabled:bg-gray-100 disabled:text-gray-500"
                required={!isClientOrder}
              />
            </div>
            <div>
              <label htmlFor={contactFieldId} className="block text-sm font-semibold text-gray-700 mb-1">Contact Number</label>
              <input
                id={contactFieldId}
                type="tel"
                value={isClientOrder ? client?.contact || "—" : customerContact}
                onChange={(e) => setCustomerContact(toContactDigits(e.target.value))}
                disabled={isClientOrder}
                placeholder="11-digit mobile number"
                className="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-brand-strong focus:border-brand-strong outline-none text-gray-800 disabled:bg-gray-100 disabled:text-gray-500"
              />
              {!isClientOrder && customerContact.length > 0 && !contactOk && (
                <p className="text-xs text-gray-500 mt-1">Enter the full 11-digit number.</p>
              )}
            </div>
          </div>

          <div>
            <div className="flex justify-between items-center mb-2">
              <span className="block text-sm font-semibold text-gray-700">Items</span>
              <Button
                type="button"
                size="sm"
                variant="ghostBrand"
                onClick={addLine}
                className="-mr-2 min-h-[2.75rem] sm:min-h-0"
              >
                <PlusIcon className="h-4 w-4" />Add item
              </Button>
            </div>
            <div className="space-y-2">
              {lines.map((line, idx) => (
                <div key={line.key} className="flex gap-2 items-center">
                  <SelectField
                    value={line.menuItemId}
                    onChange={(e) => changeItem(idx, e.target.value)}
                    aria-label={`Item ${idx + 1}`}
                    wrapperClassName="min-w-0 flex-1"
                    className="w-full pl-3 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-brand-strong focus:border-brand-strong outline-none text-gray-800 text-sm pointer-coarse:min-h-[2.75rem]"
                  >
                    <option value="">Select item</option>
                    {!menuItems.some((m) => m.id === line.menuItemId) && line.menuItemId && (
                      <option value={line.menuItemId}>{line.name || line.menuItemId}</option>
                    )}
                    {menuItems.map((m) => (
                      <option
                        key={m.id}
                        value={m.id}
                        disabled={
                          m.id !== line.menuItemId &&
                          lines.some((l, i) => i !== idx && l.menuItemId === m.id)
                        }
                      >
                        {m.name} ({formatMoney(m.price)})
                      </option>
                    ))}
                  </SelectField>
                  <input
                    type="number"
                    min="1"
                    step="1"
                    inputMode="numeric"
                    placeholder="Qty"
                    aria-label={`Quantity for item ${idx + 1}`}
                    value={line.qty}
                    onChange={(e) => updateLine(idx, { qty: e.target.value })}
                    className="w-16 sm:w-20 shrink-0 px-2 py-2.5 text-center tabular-nums border border-gray-300 rounded-lg focus:ring-2 focus:ring-brand-strong focus:border-brand-strong outline-none text-gray-800 text-sm pointer-coarse:min-h-[2.75rem]"
                  />
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    inputMode="decimal"
                    placeholder="Price"
                    aria-label={`Unit price for item ${idx + 1}`}
                    value={line.unitPrice}
                    onChange={(e) => updateLine(idx, { unitPrice: parseFormNumber(e.target.value) ?? 0 })}
                    className="w-20 sm:w-24 shrink-0 px-2 py-2.5 text-center tabular-nums border border-gray-300 rounded-lg focus:ring-2 focus:ring-brand-strong focus:border-brand-strong outline-none text-gray-800 text-sm pointer-coarse:min-h-[2.75rem]"
                  />
                  <button
                    type="button"
                    onClick={() => removeLine(idx)}
                    aria-label={`Remove item ${idx + 1}`}
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-gray-500 hover:text-red-700 hover:bg-red-50 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-strong"
                  >
                    <Cancel01Icon className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {order.editHistory && order.editHistory.length > 0 && (
            <div>
              <span className="block text-sm font-semibold text-gray-700 mb-2">Edit History</span>
              <EditHistoryList entries={order.editHistory} />
            </div>
          )}
        </div>

        <div className="mt-6 flex flex-col-reverse gap-3 border-t border-gray-100 pt-4 sm:flex-row sm:justify-end">
          <Button type="button" variant="secondary" size="lg" className="w-full sm:w-auto" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            size="lg"
            className="w-full sm:w-auto"
            disabled={!canSave}
            title={evaluation.ok ? undefined : evaluation.reason}
          >
            Save Changes
          </Button>
        </div>
      </form>
    </Modal>
  );
}
