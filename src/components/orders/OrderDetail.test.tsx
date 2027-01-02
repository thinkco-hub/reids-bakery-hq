import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import OrderDetail from "./OrderDetail";
import { AnnouncerProvider } from "../common/Announcer";
import { addDaysISO, todayISO } from "../../utils/dates";
import { initialClients } from "../../data/initialClients";
import { initialCatalogue } from "../../data/initialCatalogue";
import { initialOrders } from "../../data/initialOrders";
import type { OrderEditOutcome } from "../../utils/orders";
import type { EditOrderInput, OrderId, Order, OrderStatus } from "../../types/domain";

function optionFor(select: HTMLElement, value: string): HTMLOptionElement {
  const option = Array.from(select.querySelectorAll("option")).find((o) => o.value === value);
  if (!option) throw new Error("Missing option " + value);
  return option;
}

function renderDetail(
  order: Order = initialOrders[0],
  stockItems = initialCatalogue.filter((item) => item.trackedStock),
  menuItems = initialCatalogue
) {
  const callbacks = {
    onBack: vi.fn(),
    onAdvanceStatus: vi.fn(),
    onScheduleDelivery: vi.fn(),
    onMarkDelivered: vi.fn(),
    onRecordPayment: vi.fn(),
    onEditOrder: vi.fn<(id: OrderId, input: EditOrderInput) => OrderEditOutcome>(() => ({ ok: true })),
    onGoToProduction: vi.fn(),
  };
  render(
    <AnnouncerProvider>
      <OrderDetail
        order={order}
        client={initialClients.find((c) => c.id === order.clientId)}
        menuItems={menuItems}
        stockItems={stockItems}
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

describe("OrderDetail order edit rules", () => {
  it("offers every POS-sellable Menu Item in the picker, including untracked ones", () => {
    renderDetail(initialOrders[0]);
    fireEvent.click(screen.getByRole("button", { name: "Edit Details" }));

    const item1 = screen.getByLabelText("Item 1") as HTMLSelectElement;
    expect(item1.querySelectorAll("option")).toHaveLength(initialCatalogue.length + 1);
    expect(optionFor(item1, "p10").disabled).toBe(false);
    expect(optionFor(item1, "p3").textContent).toContain("Pain au Chocolat");
    expect(optionFor(item1, "B-101").disabled).toBe(false);
  });

  it("sums tracked duplicate quantities for the shortfall banner and never flags untracked items", () => {
    const stockTen = initialCatalogue
      .filter((item) => item.trackedStock)
      .map((item) => (item.id === "B-101" ? { ...item, qty: 10 } : item));
    const orderWithDupes: Order = {
      ...initialOrders[0],
      items: [
        { menuItemId: "B-101", qty: 6, unitPrice: 120 },
        { menuItemId: "B-101", qty: 6, unitPrice: 120 },
        { menuItemId: "p10", name: "Americano", qty: 999, unitPrice: 110 },
      ],
    };
    renderDetail(orderWithDupes, stockTen);

    expect(screen.getByText("Insufficient finished-goods stock for 1 item")).toBeInTheDocument();
    expect(screen.getByText("Butter Croissants: need 12, have 10 (short 2)")).toBeInTheDocument();
    expect(screen.queryByText(/Americano: need/)).toBeNull();
  });

  it("disables Save on an unchanged draft and explains why on title", () => {
    renderDetail(initialOrders[0]);
    fireEvent.click(screen.getByRole("button", { name: "Edit Details" }));

    const save = screen.getByRole("button", { name: "Save Changes" });
    expect(save).toBeDisabled();
    expect(save).toHaveAttribute("title", "No changes to save");
  });

  it("keeps qty 0, fractional and blank rows in the form while disabling Save until qty is a whole number above zero", async () => {
    const user = userEvent.setup();
    const { onEditOrder } = renderDetail(initialOrders[0]);
    await user.click(screen.getByRole("button", { name: "Edit Details" }));

    const save = screen.getByRole("button", { name: "Save Changes" });
    const qty1 = screen.getByLabelText("Quantity for item 1") as HTMLInputElement;

    for (const value of ["0", "1.5", "-1", ""]) {
      fireEvent.change(qty1, { target: { value } });
      expect(qty1).toBeInTheDocument();
      expect(screen.getByLabelText("Quantity for item 2")).toBeInTheDocument();
      expect(save).toBeDisabled();
      expect(save).toHaveAttribute("title", "Item quantities must be whole numbers of 1 or more");
      await user.click(save);
      expect(onEditOrder).not.toHaveBeenCalled();
    }

    fireEvent.change(qty1, { target: { value: "21" } });
    expect(save).toBeEnabled();
  });

  it("disables a sibling row's picked Menu Item option and enables it when released", async () => {
    const user = userEvent.setup();
    renderDetail(initialOrders[0]);

    await user.click(screen.getByRole("button", { name: "Edit Details" }));
    let item1 = screen.getByLabelText("Item 1");
    let item2 = screen.getByLabelText("Item 2");

    expect(optionFor(item1, "B-101").disabled).toBe(false);
    expect(optionFor(item1, "M-201").disabled).toBe(true);
    expect(optionFor(item2, "M-201").disabled).toBe(false);
    expect(optionFor(item2, "B-101").disabled).toBe(true);
    expect(optionFor(item1, "B-102").disabled).toBe(false);

    fireEvent.change(item2, { target: { value: "p10" } });
    item1 = screen.getByLabelText("Item 1");
    item2 = screen.getByLabelText("Item 2");
    expect(optionFor(item1, "M-201").disabled).toBe(false);
    expect(optionFor(item1, "p10").disabled).toBe(true);
    expect(optionFor(item2, "p10").disabled).toBe(false);
  });

  it("keeps legacy duplicate rows editable and never merges or blocks them on Save", async () => {
    const user = userEvent.setup();
    const legacyDupes: Order = {
      ...initialOrders[0],
      items: [
        { menuItemId: "B-101", qty: 6, unitPrice: 120 },
        { menuItemId: "B-101", qty: 4, unitPrice: 120 },
      ],
    };
    const { onEditOrder } = renderDetail(legacyDupes);

    await user.click(screen.getByRole("button", { name: "Edit Details" }));
    const item1 = screen.getByLabelText("Item 1");
    const item2 = screen.getByLabelText("Item 2");
    expect(optionFor(item1, "B-101").disabled).toBe(false);
    expect(optionFor(item2, "B-101").disabled).toBe(false);

    const save = screen.getByRole("button", { name: "Save Changes" });
    expect(save).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Quantity for item 2"), { target: { value: "5" } });
    expect(save).toBeEnabled();

    await user.click(save);
    expect(onEditOrder).toHaveBeenCalledTimes(1);
    expect(onEditOrder).toHaveBeenCalledWith(legacyDupes.id, {
      customerName: "",
      customerContact: "",
      items: [
        { menuItemId: "B-101", name: "Butter Croissants", qty: 6, unitPrice: 120 },
        { menuItemId: "B-101", name: "Butter Croissants", qty: 5, unitPrice: 120 },
      ],
    });
  });

  it("closes the modal and shows the toast on an accepted price-only edit", async () => {
    const user = userEvent.setup();
    const { onEditOrder } = renderDetail(initialOrders[0]);

    await user.click(screen.getByRole("button", { name: "Edit Details" }));
    fireEvent.change(screen.getByLabelText("Unit price for item 1"), { target: { value: "135" } });
    const save = screen.getByRole("button", { name: "Save Changes" });
    expect(save).toBeEnabled();
    await user.click(save);

    expect(onEditOrder).toHaveBeenCalledTimes(1);
    expect(onEditOrder).toHaveBeenCalledWith(initialOrders[0].id, {
      customerName: "",
      customerContact: "",
      items: [
        { menuItemId: "B-101", name: "Butter Croissants", qty: 20, unitPrice: 135 },
        { menuItemId: "M-201", name: "Blueberry Muffins", qty: 10, unitPrice: 95 },
      ],
    });
    expect(screen.queryByRole("dialog", { name: "Edit Order #1042" })).toBeNull();
    expect(screen.getByText("Order #1042 updated.", { selector: "p" })).toBeInTheDocument();
  });

  it("keeps the modal open and shows no toast when onEditOrder refuses the edit", async () => {
    const user = userEvent.setup();
    const { onEditOrder } = renderDetail(initialOrders[0]);
    onEditOrder.mockReturnValue({ ok: false, reason: "No changes to save" });

    await user.click(screen.getByRole("button", { name: "Edit Details" }));
    fireEvent.change(screen.getByLabelText("Quantity for item 1"), { target: { value: "21" } });
    await user.click(screen.getByRole("button", { name: "Save Changes" }));

    expect(onEditOrder).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("dialog", { name: "Edit Order #1042" })).toBeInTheDocument();
    expect(screen.queryByText("Order #1042 updated.")).toBeNull();
  });
});
