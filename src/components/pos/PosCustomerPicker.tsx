import React, { useId, useRef, useState } from "react";
import Modal from "../common/Modal";
import ClientFormModal from "../clients/ClientFormModal";
import EmptyState from "../common/EmptyState";
import { Cancel01Icon, CheckIcon, Search02Icon } from "../icons";
import type {
  Client,
  ClientFormData,
  ClientId,
  TicketCustomer,
} from "../../types/domain";

interface PosCustomerPickerProps {
  clients: Client[];
  attached: TicketCustomer | null;
  onClose: () => void;
  onAttach: (customer: TicketCustomer) => void;
  onCreateClient: (data: ClientFormData) => ClientId | undefined;
}

/**
 * Full-screen sheet for putting a customer on the ticket, at every width: the
 * client list wants the room, and the ticket panel it covers is only a side
 * column. Reads from the Clients records, so a name typed once in Clients is
 * reusable at the counter; a walk-in with no record yet is created here and
 * saved to Clients.
 */
export default function PosCustomerPicker({
  clients,
  attached,
  onClose,
  onAttach,
  onCreateClient,
}: PosCustomerPickerProps) {
  const [search, setSearch] = useState("");
  const [isFormOpen, setIsFormOpen] = useState(false);
  const headingId = useId();
  const searchRef = useRef<HTMLInputElement>(null);

  const query = search.trim().toLowerCase();
  // Newest first: addClient appends, so the end of the list is the most recent.
  const visible = (query
    ? clients.filter((c) => c.name.toLowerCase().includes(query))
    : [...clients]
  ).reverse();

  const handleCreate = (data: ClientFormData) => {
    const clientId = onCreateClient(data);
    onAttach({ name: data.name, contact: data.contact, clientId: clientId ?? null });
  };

  return (
    <Modal
      labelledBy={headingId}
      onClose={onClose}
      initialFocusRef={searchRef}
      dismissOnBackdrop={false}
      overlayClassName="z-[100] bg-cream"
      className="w-full h-full flex flex-col animate-fadeIn"
    >
      {isFormOpen && (
        <ClientFormModal
          initial={null}
          onClose={() => setIsFormOpen(false)}
          onSave={handleCreate}
        />
      )}

      <header className="flex-shrink-0 bg-espresso text-cream p-4 flex items-center gap-3 shadow-md">
        <button
          onClick={onClose}
          aria-label="Cancel and return to the ticket"
          className="min-h-[2.75rem] min-w-[2.75rem] flex items-center justify-center rounded-md bg-caramel/20 hover:bg-caramel/40 transition-colors"
        >
          <Cancel01Icon className="w-6 h-6" />
        </button>
        <h2 id={headingId} className="text-lg font-bold">Add customer to ticket</h2>
      </header>

      <div className="flex-shrink-0 bg-white border-b border-gray-200 p-3">
        <div className="relative">
          <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
            <Search02Icon className="h-5 w-5 text-gray-500" />
          </div>
          <input
            ref={searchRef}
            autoFocus
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search customers..."
            aria-label="Search customers"
            className="block w-full min-h-[2.75rem] pl-10 pr-3 bg-gray-100 border border-gray-200 rounded-lg text-sm text-ink placeholder-gray-500 focus:ring-2 focus:ring-brand-strong outline-none"
          />
        </div>
      </div>

      <div className="flex-shrink-0 bg-white border-b border-gray-200">
        <button
          onClick={() => setIsFormOpen(true)}
          className="w-full min-h-[3rem] px-4 py-3 font-bold text-brand-strong uppercase tracking-wide text-sm hover:bg-orange-50 active:bg-orange-100 transition-colors"
        >
          Add new customer
        </button>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto bg-white">
        {visible.length === 0 ? (
          <EmptyState
            title={query ? `No customers match "${search.trim()}".` : "No customers yet."}
            hint={query ? undefined : "Your most recent customers will show up here."}
          />
        ) : (
          <ul className="divide-y divide-gray-100">
            {visible.map((client) => (
              <ClientRow
                key={client.id}
                client={client}
                attached={
                  !!attached && attached.name === client.name && attached.contact === client.contact
                }
                onAttach={onAttach}
              />
            ))}
          </ul>
        )}
      </div>
    </Modal>
  );
}

function ClientRow({
  client,
  attached,
  onAttach,
}: {
  client: Client;
  attached: boolean;
  onAttach: (customer: TicketCustomer) => void;
}) {
  return (
    <li>
      <button
        onClick={() => onAttach({ name: client.name, contact: client.contact, clientId: client.id })}
        aria-pressed={attached}
        className={`w-full flex items-center gap-3 min-h-[4rem] px-4 py-3 text-left transition-colors ${
          attached ? "bg-orange-50" : "hover:bg-gray-50 active:bg-orange-50"
        }`}
      >
        <span className="flex-1 min-w-0">
          <span className="block font-bold text-gray-800 truncate">{client.name}</span>
          <span className="block text-sm text-gray-500 truncate">
            {client.contact || "No contact number"}
          </span>
        </span>
        {attached && (
          <CheckIcon className="w-6 h-6 flex-shrink-0 text-brand-strong" />
        )}
      </button>
    </li>
  );
}
