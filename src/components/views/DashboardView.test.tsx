import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import type { ComponentProps } from "react";
import { MemoryRouter } from "react-router";
import DashboardView from "./DashboardView";
import { initialOrders } from "../../data/initialOrders";
import { orderPath } from "../../routes";
import { addDaysISO, todayISO } from "../../utils/dates";
import type { Order, Sale } from "../../types/domain";

type LowStockAlert = ComponentProps<typeof DashboardView>["lowStockAlerts"][number];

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
  lowStockAlerts: LowStockAlert[] = []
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

  it("says all stock levels are optimal when nothing is below target", () => {
    renderDashboard([]);
    expect(screen.getByText("All stock levels are optimal")).toBeInTheDocument();
  });
});
