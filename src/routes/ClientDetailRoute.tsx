import React from "react";
import { useParams } from "react-router";
import ClientDetail from "../components/clients/ClientDetail";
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
  const { clearTicket, attachTicketCustomer } = usePosSlice();
  const { clientId = "" } = useParams();
  const onBack = () => backToList(PATH_BY_TAB.clients);
  const canStartOrder = canAccessTab(currentUser.role, "pos");

  return (
    <RequireTab role={currentUser.role} tab="clients">
      <RecordRoute items={clients} id={clientId} kind="Client" onBack={onBack}>
        {(client) => (
          <ClientDetail
            client={client}
            orders={orders}
            onBack={onBack}
            onUpdate={(data) => updateClient(client.id, data)}
            onNewOrder={
              canStartOrder
                ? () => {
                    clearTicket();
                    attachTicketCustomer({ name: client.name, contact: client.contact });
                    openPath(PATH_BY_TAB.pos);
                  }
                : undefined
            }
          />
        )}
      </RecordRoute>
    </RequireTab>
  );
}
