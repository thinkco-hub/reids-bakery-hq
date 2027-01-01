import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import OrderDetail from "./OrderDetail";
import { AnnouncerProvider } from "../common/Announcer";
import { initialClients } from "../../data/initialClients";
import { initialCatalogue } from "../../data/initialCatalogue";
import { initialOrders } from "../../data/initialOrders";
import type { Order, OrderStatus } from "../../types/domain";

function renderDetail(order: Order = initialOrders[0], menuInventory = initialCatalogue) {
  const callbacks = {
    onBack: vi.fn(),
    onAdvanceStatus: vi.fn(),
    onScheduleDelivery: vi.fn(),
    onMarkDelivered: vi.fn(),
    onRecordPayment: vi.fn(),
    onEditOrder: vi.fn(() => true),
    onGoToProduction: vi.fn(),
  };
  render(
    <AnnouncerProvider>
      <OrderDetail
        order={order}
        client={initialClients.find((c) => c.id === order.clientId)}
        menuInventory={menuInventory}
        {...callbacks}
      />
    </AnnouncerProvider>
  );
  return callbacks;
}

describe("OrderDetail actions and states", () => {
  it.each([
    ["Pending", "Mark In Production", "In Production"],
    ["In Production", "Mark Ready", "Ready"],
  ] as Array<[OrderStatus, string, OrderStatus]>)(
    "gives a %s order its primary %s step",
    async (status, label, next) => {
      const user = userEvent.setup();
      const { onAdvanceStatus } = renderDetail({ ...initialOrders[0], status });

      const advance = screen.getByRole("button", { name: label });
      expect(advance).toHaveClass("bg-espresso");
      await user.click(advance);
      expect(onAdvanceStatus).toHaveBeenCalledWith(initialOrders[0].id, next);
    }
  );

  it("pairs a Ready order's Schedule Delivery secondary with a primary Mark Delivered", async () => {
    const user = userEvent.setup();
    const readyOrder = initialOrders.find((o) => o.status === "Ready")!;
    const { onMarkDelivered } = renderDetail(readyOrder);

    expect(screen.getByRole("button", { name: "Schedule Delivery" })).not.toHaveClass("bg-espresso");
    const deliver = screen.getByRole("button", { name: "Mark Delivered" });
    expect(deliver).toHaveClass("bg-espresso");
    await user.click(deliver);
    expect(onMarkDelivered).toHaveBeenCalledWith(readyOrder.id);
  });

  it("disables editing on a Delivered order and offers no further status action", () => {
    const delivered = initialOrders.find((o) => o.status === "Delivered")!;
    renderDetail(delivered);

    expect(screen.getByRole("button", { name: "Edit Details" })).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Mark Delivered" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Record Payment" })).toBeNull();
  });

  it("pluralizes shortfall items and routes to production runs without a danger button", async () => {
    const user = userEvent.setup();
    const lowOne = initialCatalogue.map((m) => (m.id === "B-101" ? { ...m, qty: 5 } : m));
    const { onGoToProduction } = renderDetail(initialOrders[0], lowOne);

    expect(screen.getByText("Insufficient finished-goods stock for 1 item")).toBeInTheDocument();
    const go = screen.getByRole("button", { name: "Go to Production Runs" });
    expect(go).toHaveClass("bg-espresso");
    await user.click(go);
    expect(onGoToProduction).toHaveBeenCalledTimes(1);
  });

  it("counts multiple shortfall lines as items", () => {
    const lowTwo = initialCatalogue.map((m) =>
      m.id === "B-101" ? { ...m, qty: 5 } : m.id === "M-201" ? { ...m, qty: 0 } : m
    );
    renderDetail(initialOrders[0], lowTwo);
    expect(screen.getByText("Insufficient finished-goods stock for 2 items")).toBeInTheDocument();
  });

  it("adds and removes order item rows in Edit Order and closes on Escape", async () => {
    const user = userEvent.setup();
    renderDetail(initialOrders[0]);

    await user.click(screen.getByRole("button", { name: "Edit Details" }));
    expect(screen.getByRole("dialog", { name: `Edit Order ${initialOrders[0].id}` })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Add item" }));
    expect(screen.getByLabelText("Quantity for item 3")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Remove item 3" }));
    expect(screen.queryByLabelText("Quantity for item 3")).toBeNull();

    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
