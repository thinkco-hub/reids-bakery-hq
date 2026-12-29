import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import DashboardView from "./DashboardView";
import type { LowStockAlert } from "./DashboardView";
import { initialOrders } from "../../data/initialOrders";
import { orderPath } from "../../routes";
import { addDaysISO, todayISO } from "../../utils/dates";
import type { Order, Sale } from "../../types/domain";

const noop = () => {};

const todayKey = todayISO();
const yesterdayKey = addDaysISO(todayKey, -1);
/** Noon local keeps each fixture solidly inside its own day key. */
const atNoon = (dateKey: string) => new Date(`${dateKey}T12:00:00`).toISOString();

function saleOn(dateKey: string, total: number): Sale {
  return {
    id: `SALE-${dateKey}-${total}`,
    type: "Walk-in",
    customerName: "Test Customer",
    customerContact: "09171234567",
    paymentMethod: "Cash",
    items: [],
    subtotal: total,
    tax: 0,
    total,
    deliveryDate: dateKey,
    notes: "",
    createdAt: atNoon(dateKey),
  };
}

function renderDashboard(
  sales: Sale[],
  orders: Order[] = [],
  lowStockAlerts: LowStockAlert[] = [],
  onRestockAlert?: (item: LowStockAlert) => void
) {
  return render(
    <MemoryRouter>
      <DashboardView
        orders={orders}
        clients={[]}
        reportSales={sales}
        lowStockAlerts={lowStockAlerts}
        pendingOrdersCount={0}
        readyOrdersCount={0}
        onNavClick={noop}
        onRestockAlert={onRestockAlert}
      />
    </MemoryRouter>
  );
}

describe("dashboard revenue card", () => {
  it("sums today's sales and compares with yesterday", () => {
    renderDashboard([
      saleOn(todayKey, 90),
      saleOn(todayKey, 60),
      saleOn(yesterdayKey, 100),
    ]);
    expect(screen.getByText("₱150.00")).toBeInTheDocument();
    expect(screen.getByText("+50.0%")).toBeInTheDocument();
    expect(screen.getByText("vs yesterday")).toBeInTheDocument();
  });

  it("shows revenue without a percentage when yesterday had no sales", () => {
    renderDashboard([saleOn(todayKey, 80)]);
    expect(screen.getByText("₱80.00")).toBeInTheDocument();
    expect(screen.queryByText("vs yesterday")).toBeNull();
  });

  it("starts at zero before the first sale", () => {
    renderDashboard([]);
    expect(screen.getByText("₱0.00")).toBeInTheDocument();
    expect(screen.queryByText("vs yesterday")).toBeNull();
  });
});

describe("dashboard recent orders", () => {
  it("opens an order from its number, so the row needs no click handler", () => {
    const [order] = initialOrders;
    renderDashboard([], [order]);

    const link = screen.getByRole("link", { name: order.id });
    expect(link).toHaveAttribute("href", orderPath(order.id));
    expect(link.closest("tr")).not.toHaveClass("cursor-pointer");
    expect(link.closest("th")).toHaveAttribute("scope", "row");
  });
});

describe("dashboard list limits", () => {
  it("shows at most 10 recent orders and 10 inventory alerts", () => {
    const base = initialOrders[0];
    const orders: Order[] = Array.from({ length: 11 }, (_, i) => ({
      ...base,
      id: `#20${String(i).padStart(2, "0")}`,
    }));
    const alerts: LowStockAlert[] = Array.from({ length: 11 }, (_, i) => ({
      id: `ING-${String(i + 1).padStart(2, "0")}`,
      name: `Item ${i + 1}`,
      qty: 1,
      target: 5,
      type: "Ingredient",
    }));
    renderDashboard([], orders, alerts);

    expect(screen.getAllByRole("link")).toHaveLength(10);
    expect(screen.queryByRole("link", { name: "#2010" })).toBeNull();
    expect(screen.getByText("ING-10 · Ingredient")).toBeInTheDocument();
    expect(screen.queryByText("ING-11 · Ingredient")).toBeNull();
  });
});

describe("dashboard inventory alerts", () => {
  it("shows the level against target and the fill share for a low stock item", () => {
    const { container } = renderDashboard([], [], [
      { id: "ING-03", name: "Unsalted Butter", qty: 15, target: 30, type: "Ingredient", unit: "kg" },
    ]);

    expect(screen.getByText("Unsalted Butter")).toBeInTheDocument();
    expect(screen.getByText("/ 30 kg")).toBeInTheDocument();
    const fill = container.querySelector<HTMLElement>('div[aria-hidden="true"] > div');
    expect(fill?.style.width).toBe("50%");
  });

  it("marks a zero-stock alert as Out of stock instead of an empty bar", () => {
    const { container } = renderDashboard([], [], [
      { id: "L-044", name: "Sourdough Loaves", qty: 0, target: 50, type: "Menu Item" },
    ]);

    expect(screen.getByText("Out of stock")).toBeInTheDocument();
    expect(container.querySelector('div[aria-hidden="true"]')).toBeNull();
  });

  it("sends a clicked alert to restock and stays plain without a handler", () => {
    const item: LowStockAlert = {
      id: "ING-03",
      name: "Unsalted Butter",
      qty: 15,
      target: 30,
      type: "Ingredient",
      unit: "kg",
    };
    const onRestockAlert = vi.fn();
    const { unmount } = renderDashboard([], [], [item], onRestockAlert);

    fireEvent.click(screen.getByRole("button", { name: "Restock Unsalted Butter" }));
    expect(onRestockAlert).toHaveBeenCalledWith(item);
    unmount();

    renderDashboard([], [], [item]);
    expect(screen.queryByRole("button", { name: "Restock Unsalted Butter" })).toBeNull();
  });

  it("says all stock levels are optimal when nothing is below target", () => {
    renderDashboard([]);
    expect(screen.getByText("All stock levels are optimal")).toBeInTheDocument();
  });
});
