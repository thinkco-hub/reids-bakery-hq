import React, { useState } from "react";
import { useParams } from "react-router";
import ClientDetail from "../components/clients/ClientDetail";
import DeleteConfirmDialog from "../components/common/DeleteConfirmDialog";
import RecordRoute from "../components/common/RecordRoute";
import { RequireTab } from "../components/RequireAccess";
import { useClientsSlice, useOrdersSlice, usePosSlice } from "../store/slices";
import { PATH_BY_TAB } from "../routes";
import { canAccessTab } from "../utils/permissions";
import { useShell } from "./shell";

/** `/clients/:clientId` — the client record addressed by its own URL. */
export default function ClientDetailRoute() {
  const { currentUser, backToList, openPath } = useShell();
  const { clients, updateClient } = useClientsSlice();
  const { orders } = useOrdersSlice();
  const { clearTicket, attachTicketCustomer, cartQty } = usePosSlice();
  const { clientId = "" } = useParams();
  const [isConfirmingNewOrder, setIsConfirmingNewOrder] = useState(false);
  const onBack = () => backToList(PATH_BY_TAB.clients);
  const canStartOrder = canAccessTab(currentUser.role, "pos");

  return (
    <RequireTab role={currentUser.role} tab="clients">
      <RecordRoute items={clients} id={clientId} kind="Client" onBack={onBack}>
        {(client) => {
          const startOrder = () => {
            clearTicket();
            attachTicketCustomer({ name: client.name, contact: client.contact, clientId: client.id });
            openPath(PATH_BY_TAB.pos);
          };
          return (
            <>
              <ClientDetail
                client={client}
                orders={orders}
                onBack={onBack}
                onUpdate={(data) => updateClient(client.id, data)}
                onNewOrder={
                  canStartOrder
                    ? () => {
                        if (cartQty > 0) setIsConfirmingNewOrder(true);
                        else startOrder();
                      }
                    : undefined
                }
              />
              {isConfirmingNewOrder && (
                <DeleteConfirmDialog
                  title="Start a new order?"
                  message={`Starting an order for ${client.name} clears the current POS ticket.`}
                  confirmLabel="Clear ticket and start"
                  onConfirm={() => {
                    setIsConfirmingNewOrder(false);
                    startOrder();
                  }}
                  onCancel={() => setIsConfirmingNewOrder(false)}
                />
              )}
            </>
          );
        }}
      </RecordRoute>
    </RequireTab>
  );
}
