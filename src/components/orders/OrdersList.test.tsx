import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import OrdersList from "./OrdersList";
import { initialClients } from "../../data/initialClients";
import { initialCatalogue } from "../../data/initialCatalogue";
import { initialOrders } from "../../data/initialOrders";
import type { Order } from "../../types/domain";

function renderOrders(
  orders: Order[] = initialOrders,
  onView: (order: Order) => void = () => {}
) {
  return render(
    <OrdersList
      orders={orders}
      clients={initialClients}
      menuItems={initialCatalogue}
      stockItems={[]}
      onView={onView}
    />
  );
}

const rowIds = () =>
  screen
    .queryAllByRole("button", { name: /^View order #/ })
    .map((b) => b.getAttribute("aria-label")!.replace("View order ", ""));

describe("OrdersList sort control", () => {
  it("sorts the table and the card list with one control", async () => {
    const user = userEvent.setup();
    renderOrders();

    expect(rowIds()).toEqual(["#1044", "#1042", "#1043", "#1045", "#1046", "#1047"]);

    await user.selectOptions(screen.getByLabelText("Sort by"), "total");
    expect(rowIds()).toEqual(["#1047", "#1044", "#1042", "#1043", "#1046", "#1045"]);

    await user.selectOptions(screen.getByLabelText("Sort by"), "date");
    expect(rowIds()).toEqual(["#1044", "#1042", "#1043", "#1047", "#1045", "#1046"]);

    expect(screen.getAllByRole("combobox", { name: "Sort by" })).toHaveLength(1);
  });
});

describe("OrdersList filters and rows", () => {
  it("pluralizes item counts and opens the order from the row's order-number button", async () => {
    const user = userEvent.setup();
    const onView = vi.fn();
    renderOrders(initialOrders, onView);

    expect(screen.queryByText(/item\(s\)/)).toBeNull();
    expect(screen.getAllByText("1 item").length).toBeGreaterThan(0);
    expect(screen.getAllByText("2 items").length).toBeGreaterThan(0);

    await user.click(screen.getAllByRole("button", { name: "View order #1043" })[0]);
    expect(onView).toHaveBeenCalledWith(expect.objectContaining({ id: "#1043" }));
  });

  it("filters rows from the status chips and marks the active chip pressed", async () => {
    const user = userEvent.setup();
    renderOrders();

    const readyChip = screen.getByRole("button", { name: "Ready (1)" });
    expect(readyChip).toHaveAttribute("aria-pressed", "false");
    await user.click(readyChip);
    expect(readyChip).toHaveAttribute("aria-pressed", "true");
    expect(rowIds()).toEqual(["#1043"]);
  });

  it("shows no recovery action when there are no orders and none are filtered out", () => {
    renderOrders([]);
    expect(screen.getAllByText("No orders yet.").length).toBeGreaterThan(0);
    expect(screen.queryAllByRole("button", { name: "Clear filters" })).toHaveLength(0);
  });

  it("offers Clear filters only when filters hide rows and resets them on click", async () => {
    const user = userEvent.setup();
    renderOrders();

    const search = screen.getByRole("textbox", { name: "Search orders by client or order number" });
    await user.type(search, "no-such-client");
    expect(rowIds()).toEqual([]);
    expect(screen.getAllByText("No orders match these filters.").length).toBeGreaterThan(0);

    await user.click(screen.getAllByRole("button", { name: "Clear filters" })[0]);
    expect(search).toHaveValue("");
    expect(rowIds()).toHaveLength(initialOrders.length);
  });
});
