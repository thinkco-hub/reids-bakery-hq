import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { initialCatalogue } from "../data/initialCatalogue";
import { toPosProducts } from "../utils/catalogue";
import { addDaysISO, todayISO } from "../utils/dates";
import { usePos } from "./usePos";
import type { ConfirmModalState, OrderItem, Sale } from "../types/domain";
const posProducts = toPosProducts(initialCatalogue);
const product = posProducts[0];
const TOMORROW = addDaysISO(todayISO(), 1);

type PosHook = ReturnType<typeof usePos>;

function mountPos() {
  const createOrderFromSale = vi.fn<(sale: Sale) => string>(() => "#9001");
  const deductOrderLines = vi.fn<(lines: OrderItem[]) => void>();
  const nextSaleId = () => "SALE-0001";
  const recordSale = vi.fn<(sale: Sale) => void>();
  const setReceipt = vi.fn<(sale: Sale | null) => void>();
  const view = renderHook(() =>
    usePos({
      posProducts,
      createOrderFromSale,
      deductOrderLines,
      nextSaleId,
      recordSale,
      setReceipt,
    })
  );
  return { view, createOrderFromSale, deductOrderLines, recordSale, setReceipt };
}

function fillCheckout(
  pos: PosHook,
  overrides: Partial<
    Pick<ConfirmModalState, "saleType" | "paymentMethod" | "customerName" | "customerContact" | "deliveryDate">
  > = {}
) {
  act(() => pos.openConfirmModal());
  act(() => pos.setSaleType(overrides.saleType ?? "Walk-in"));
  act(() => pos.updateConfirmField("customerName", overrides.customerName ?? "Ana Reyes"));
  act(() => pos.updateConfirmField("customerContact", overrides.customerContact ?? "09171234567"));
  act(() => pos.updateConfirmField("paymentMethod", overrides.paymentMethod ?? "Cash"));
  act(() => pos.updateConfirmField("deliveryDate", overrides.deliveryDate ?? ""));
}

function ringUpAndConfirm(
  view: ReturnType<typeof mountPos>["view"],
  overrides: Parameters<typeof fillCheckout>[1] = {}
) {
  act(() => view.result.current.addToCart(product));
  fillCheckout(view.result.current, overrides);
  act(() => view.result.current.completeSale());
}

describe("completeSale stock timing", () => {
  it("deducts a walk-in's stock once at checkout and creates no order", () => {
    const { view, createOrderFromSale, deductOrderLines, recordSale, setReceipt } = mountPos();
    ringUpAndConfirm(view);

    expect(deductOrderLines).toHaveBeenCalledTimes(1);
    expect(deductOrderLines).toHaveBeenCalledWith([
      { menuItemId: product.id, name: product.name, qty: 1, unitPrice: product.price },
    ]);
    expect(createOrderFromSale).not.toHaveBeenCalled();
    expect(recordSale).toHaveBeenCalledTimes(1);
    expect(recordSale.mock.calls[0][0].orderId).toBeUndefined();
    expect(setReceipt).toHaveBeenCalledWith(recordSale.mock.calls[0][0]);
  });

  it("deducts zero at checkout for an Order and links the sale to the new order", () => {
    const { view, createOrderFromSale, deductOrderLines, recordSale } = mountPos();
    act(() => view.result.current.addToCart(product));
    fillCheckout(view.result.current, { saleType: "Order", deliveryDate: TOMORROW });
    expect(view.result.current.isConfirmOrderDisabled).toBe(false);

    act(() => view.result.current.completeSale());

    expect(deductOrderLines).not.toHaveBeenCalled();
    expect(createOrderFromSale).toHaveBeenCalledTimes(1);
    expect(recordSale).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "Order",
        deliveryDate: TOMORROW,
        orderId: "#9001",
      })
    );
  });
});

describe("completeSale record", () => {
  it("passes the completed sale to the ledger and the receipt", () => {
    const { view, recordSale, setReceipt } = mountPos();
    ringUpAndConfirm(view);

    const sale = recordSale.mock.calls[0][0];
    expect(setReceipt).toHaveBeenCalledWith(sale);
    expect(sale.id).toMatch(/^SALE-\d{4,}$/);
    expect(sale.subtotal).toBe(product.price);
    expect(sale.tax).toBe(product.price * 0.05);
    expect(sale.total).toBe(product.price * 1.05);
  });
});

describe("checkout guard", () => {
  it("blocks an Order dated today and refuses to complete it", () => {
    const { view, createOrderFromSale, deductOrderLines, recordSale, setReceipt } = mountPos();
    act(() => view.result.current.addToCart(product));
    fillCheckout(view.result.current, { saleType: "Order", deliveryDate: todayISO() });

    expect(view.result.current.isConfirmOrderDisabled).toBe(true);
    act(() => view.result.current.completeSale());
    expect(recordSale).not.toHaveBeenCalled();
    expect(setReceipt).not.toHaveBeenCalled();
    expect(createOrderFromSale).not.toHaveBeenCalled();
    expect(deductOrderLines).not.toHaveBeenCalled();
  });

  it("blocks an incomplete contact and refuses to complete it", () => {
    const { view, deductOrderLines, recordSale } = mountPos();
    act(() => view.result.current.addToCart(product));
    fillCheckout(view.result.current, { customerContact: "0917" });

    expect(view.result.current.isConfirmOrderDisabled).toBe(true);
    act(() => view.result.current.completeSale());
    expect(recordSale).not.toHaveBeenCalled();
    expect(deductOrderLines).not.toHaveBeenCalled();
  });
});

describe("client linkage", () => {
  it("carries the attached client from the ticket onto the order", () => {
    const { view, createOrderFromSale } = mountPos();
    act(() => view.result.current.addToCart(product));
    act(() =>
      view.result.current.attachTicketCustomer({
        name: "Cafe Luna",
        contact: "09171234567",
        clientId: "CL-001",
      })
    );
    act(() => view.result.current.openConfirmModal());
    act(() => view.result.current.setSaleType("Order"));
    act(() => view.result.current.updateConfirmField("deliveryDate", TOMORROW));
    act(() => view.result.current.updateConfirmField("paymentMethod", "Cash"));

    act(() => view.result.current.completeSale());

    expect(createOrderFromSale).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "Order",
        clientId: "CL-001",
        customerName: "Cafe Luna",
        customerContact: "09171234567",
      })
    );
  });

  it("drops the link when the customer details change at confirmation", () => {
    const { view, createOrderFromSale } = mountPos();
    act(() => view.result.current.addToCart(product));
    act(() =>
      view.result.current.attachTicketCustomer({
        name: "Cafe Luna",
        contact: "09171234567",
        clientId: "CL-001",
      })
    );
    act(() => view.result.current.openConfirmModal());
    act(() => view.result.current.setSaleType("Order"));
    act(() => view.result.current.updateConfirmField("deliveryDate", TOMORROW));
    act(() => view.result.current.updateConfirmField("paymentMethod", "Cash"));
    act(() => view.result.current.updateConfirmField("customerName", "Ana Reyes"));

    act(() => view.result.current.completeSale());

    expect(createOrderFromSale).toHaveBeenCalledWith(
      expect.objectContaining({ clientId: null, customerName: "Ana Reyes" })
    );
  });

  it("restores the link when the edited details match the client again", () => {
    const { view } = mountPos();
    act(() =>
      view.result.current.attachTicketCustomer({
        name: "Cafe Luna",
        contact: "09171234567",
        clientId: "CL-001",
      })
    );
    act(() => view.result.current.openConfirmModal());
    expect(view.result.current.confirmModal.clientId).toBe("CL-001");

    act(() => view.result.current.updateConfirmField("customerName", "Ana Reyes"));
    expect(view.result.current.confirmModal.clientId).toBeNull();
    act(() => view.result.current.updateConfirmField("customerName", "Cafe Luna"));
    expect(view.result.current.confirmModal.clientId).toBe("CL-001");

    act(() => view.result.current.updateConfirmField("customerContact", "09170000000"));
    expect(view.result.current.confirmModal.clientId).toBeNull();
    act(() => view.result.current.updateConfirmField("customerContact", "09171234567"));
    expect(view.result.current.confirmModal.clientId).toBe("CL-001");
  });

  it("leaves a typed walk-in unlinked", () => {
    const { view, createOrderFromSale } = mountPos();
    ringUpAndConfirm(view, { saleType: "Order", deliveryDate: TOMORROW });
    expect(createOrderFromSale).toHaveBeenCalledWith(
      expect.objectContaining({ clientId: null })
    );
  });
});


