import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import OrderConfirmationModal from "./OrderConfirmationModal";
import type { CheckoutError, ConfirmModalState } from "../../types/domain";

const modal = (overrides: Partial<ConfirmModalState> = {}): ConfirmModalState => ({
  isOpen: true,
  saleType: "Order",
  clientId: "CL-001",
  paymentMethod: "Cash",
  customerName: "Cafe Luna",
  customerContact: "09171234567",
  deliveryDate: "2026-12-08",
  notes: "",
  ...overrides,
});

function renderModal(
  state: Partial<ConfirmModalState> = {},
  linkedClientName: string | null = "Cafe Luna",
  errors: CheckoutError[] = []
) {
  return render(
    <OrderConfirmationModal
      modal={modal(state)}
      cart={[]}
      cartTotal={0}
      todayISO="2026-12-07"
      linkedClientName={linkedClientName}
      onFieldChange={() => {}}
      onSaleTypeChange={() => {}}
      onClose={() => {}}
      onConfirm={() => {}}
      disabled={errors.length > 0}
      errors={errors}
    />
  );
}

describe("OrderConfirmationModal client hint", () => {
  it("states that a linked order will enter the client history", () => {
    renderModal();
    expect(screen.getByRole("status")).toHaveTextContent(
      "Will be added to Cafe Luna's client history."
    );
  });

  it("warns that edited details drop the order from the history", () => {
    renderModal({ clientId: null, customerName: "Ana Reyes" });
    expect(screen.getByRole("status")).toHaveTextContent(
      "Details changed — this order will not appear in Cafe Luna's history."
    );
  });

  it("shows no client hint without an attached client", () => {
    renderModal({ clientId: null }, null);
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("names every missing checkout rule above the confirm button", () => {
    renderModal(
      { clientId: null, customerName: "", customerContact: "", paymentMethod: "", deliveryDate: "" },
      null,
      ["customer-name", "customer-contact", "payment-method", "delivery-date"]
    );
    expect(
      screen.getByText(
        "To confirm, add a customer name, an 11-digit contact number, a payment method and a delivery date after today."
      )
    ).toBeInTheDocument();
  });

  it("lists only the rules still failing", () => {
    renderModal({ customerName: "", paymentMethod: "" }, null, ["customer-name", "payment-method"]);
    expect(
      screen.getByText("To confirm, add a customer name and a payment method.")
    ).toBeInTheDocument();
  });
});
