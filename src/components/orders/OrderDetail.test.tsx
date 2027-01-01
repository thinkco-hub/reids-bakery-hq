import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import OrderDetail from "./OrderDetail";
import { AnnouncerProvider } from "../common/Announcer";
import { addDaysISO, todayISO } from "../../utils/dates";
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

  it("blocks Mark Delivered without a delivery date and schedules one from Schedule Delivery", async () => {
    const user = userEvent.setup();
    const date = addDaysISO(todayISO(), 1);
    const readyOrder = initialOrders.find((o) => o.status === "Ready")!;
    const { onMarkDelivered, onScheduleDelivery } = renderDetail(readyOrder);

    expect(screen.getByText("Schedule a delivery before marking delivered")).toBeInTheDocument();
    const schedule = screen.getByRole("button", { name: "Schedule Delivery" });
    expect(schedule).toHaveClass("bg-espresso");
    const deliver = screen.getByRole("button", { name: "Mark Delivered" });
    expect(deliver).toBeDisabled();
    await user.click(deliver);
    expect(onMarkDelivered).not.toHaveBeenCalled();

    await user.click(schedule);
    fireEvent.change(screen.getByLabelText("Delivery Date"), { target: { value: date } });
    await user.type(screen.getByLabelText("Assigned Staff / Driver"), "Ana Rider");
    await user.click(screen.getByRole("button", { name: "Save" }));

    expect(onScheduleDelivery).toHaveBeenCalledWith(readyOrder.id, {
      deliveryDate: date,
      assignedTo: "Ana Rider",
    });
  });

  it("pairs Reschedule Delivery secondary with an enabled primary Mark Delivered once scheduled", async () => {
    const user = userEvent.setup();
    const readyOrder = initialOrders.find((o) => o.status === "Ready")!;
    const { onMarkDelivered } = renderDetail({
      ...readyOrder,
      deliveryDate: addDaysISO(todayISO(), 1),
      assignedTo: "Ana Rider",
    });

    expect(screen.getByRole("button", { name: "Reschedule Delivery" })).not.toHaveClass("bg-espresso");
    expect(screen.queryByRole("button", { name: "Schedule Delivery" })).toBeNull();
    expect(screen.queryByText("Schedule a delivery before marking delivered")).toBeNull();
    const deliver = screen.getByRole("button", { name: "Mark Delivered" });
    expect(deliver).toBeEnabled();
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
