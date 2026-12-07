import { describe, expect, it, vi } from "vitest";
import type { ComponentProps } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useParams } from "react-router";
import ClientDetail from "./ClientDetail";
import { initialClients } from "../../data/initialClients";
import { initialOrders } from "../../data/initialOrders";
import type { Client } from "../../types/domain";

const client = initialClients.find((c) => c.id === "CL-001") as Client;

function OrderIdProbe() {
  const { orderId } = useParams();
  return <div data-testid="order-id">{orderId}</div>;
}

function renderDetail(overrides: Partial<ComponentProps<typeof ClientDetail>> = {}) {
  return render(
    <MemoryRouter initialEntries={["/clients/CL-001"]}>
      <Routes>
        <Route
          path="/clients/:clientId"
          element={
            <ClientDetail
              client={client}
              orders={initialOrders}
              onBack={() => {}}
              onUpdate={() => {}}
              {...overrides}
            />
          }
        />
        <Route path="/orders/:orderId" element={<OrderIdProbe />} />
      </Routes>
    </MemoryRouter>
  );
}

describe("ClientDetail", () => {
  it("opens the order from its id with Tab and Enter", async () => {
    const user = userEvent.setup();
    renderDetail();
    await user.tab();
    const link = screen.getByRole("link", { name: "#1042" });
    expect(link).toHaveAttribute("href", "/orders/%231042");
    await user.tab(); // Back to clients
    await user.tab(); // Edit client
    // The signed scroll region is its own tab stop between the record actions and the row link.
    await user.tab();
    await user.tab();
    expect(link).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(screen.getByTestId("order-id")).toHaveTextContent("#1042");
  });

  it("opens the client editor from the record", async () => {
    const user = userEvent.setup();
    const onUpdate = vi.fn();
    renderDetail({ onUpdate });
    expect(screen.queryByRole("button", { name: "New order" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Edit Cafe Luna" }));
    expect(screen.getByRole("heading", { name: "Edit Client" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Save Client" }));
    expect(onUpdate).toHaveBeenCalledWith(expect.objectContaining({ name: "Cafe Luna" }));
  });

  it("starts an order from the record when the role allows it", async () => {
    const user = userEvent.setup();
    const onNewOrder = vi.fn();
    renderDetail({ onNewOrder });
    await user.click(screen.getByRole("button", { name: "New order" }));
    expect(onNewOrder).toHaveBeenCalledTimes(1);
  });
});
