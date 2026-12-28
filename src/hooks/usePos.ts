import { useMemo, useState } from "react";
import {
  buildSale,
  computeSaleTotals,
  toOrderLines,
  validateCheckout,
} from "../utils/checkout";
import { todayISO } from "../utils/dates";
import { toContactDigits } from "../utils/orders";
import type {
  CartItem,
  ConfirmModalState,
  OrderId,
  OrderItem,
  PosCategory,
  PosProduct,
  Sale,
  SaleId,
  SaleType,
  TicketCustomer,
} from "../types/domain";

const EMPTY_CONFIRM_MODAL: ConfirmModalState = {
  isOpen: false,
  saleType: "Walk-in",
  clientId: null,
  paymentMethod: "",
  customerName: "",
  customerContact: "",
  deliveryDate: "",
  notes: "",
};

interface UsePosOptions {
  /** POS projection of the catalogue (posProducts in the store). */
  posProducts: PosProduct[];
  /** Orders-owned pre-order creation returning the new order id stored as `Sale.orderId`; injected so order state stays with useOrders. */
  createOrderFromSale: (sale: Sale) => OrderId;
  /** Catalogue-owned finished-goods stock deduction at checkout; injected so stock updates stay with their one owner. */
  deductOrderLines: (lines: OrderItem[]) => void;
  /** Sales-owned allocation of the next receipt number. */
  nextSaleId: () => SaleId;
  /** Sales-owned ledger write for the completed sale; injected so the ledger stays with its one owner. */
  recordSale: (sale: Sale) => void;
  /** Sales-owned receipt opened after checkout. */
  setReceipt: (sale: Sale | null) => void;
}

/** Owns the POS ticket: filters, cart, attached customer and the checkout that hands the sale to Sales. */
export function usePos({
  posProducts,
  createOrderFromSale,
  deductOrderLines,
  nextSaleId,
  recordSale,
  setReceipt,
}: UsePosOptions) {
  const [posCategory, setPosCategory] = useState<PosCategory>("All");
  const [posSearch, setPosSearch] = useState("");
  const [cart, setCart] = useState<CartItem[]>([]);
  const [ticketCustomer, setTicketCustomer] = useState<TicketCustomer | null>(null);
  /** Unsaved customer form draft; lives here because the picker unmounts with the POS route. */
  const [customerDraft, setCustomerDraft] = useState<TicketCustomer>({ name: "", contact: "" });
  const [isCustomerPickerOpen, setIsCustomerPickerOpen] = useState(false);
  /** Phone POS ticket-view toggle; lives here because every action that empties the ticket must also close it. */
  const [isTicketViewOpen, setIsTicketViewOpen] = useState(false);
  const [confirmModal, setConfirmModal] = useState<ConfirmModalState>(EMPTY_CONFIRM_MODAL);

  // One memoized slice object: a search keystroke re-renders POS consumers,
  // never the catalogue, orders or closing screens.
  return useMemo(() => {
    // Product filter and cart totals
    const searchQuery = posSearch.trim().toLowerCase();
    const filteredPosProducts = posProducts.filter(
      (p) =>
        (posCategory === "All" || p.category === posCategory) &&
        (!searchQuery || p.name.toLowerCase().includes(searchQuery))
    );

    const { subtotal: cartSubtotal, tax: cartTax, total: cartTotal } = computeSaleTotals(cart);
    /** Units ringing up, so repeats of one product count as the cashier rang them. */
    const cartQty = cart.reduce((sum, item) => sum + item.qty, 0);
    const today = todayISO();

    // Cart actions
    const addToCart = (product: PosProduct) => {
      setCart((prevCart) => {
        const existing = prevCart.find((item) => item.id === product.id);
        if (existing) {
          return prevCart.map((item) =>
            item.id === product.id ? { ...item, qty: item.qty + 1 } : item
          );
        }
        return [...prevCart, { ...product, qty: 1 }];
      });
    };

    // Steps a line's quantity and drops the line at zero. Reads the current cart
    // instead of an updater form so an emptied ticket can close in the same action.
    const adjustCartQty = (id: string, delta: number) => {
      const nextCart = cart
        .map((item) => (item.id === id ? { ...item, qty: item.qty + delta } : item))
        .filter((item) => item.qty > 0);
      setCart(nextCart);
      if (nextCart.length === 0) setIsTicketViewOpen(false);
    };

    /** Empties the ticket. The customer goes with it so the next sale at the
     *  counter can never inherit a stranger's pre-filled details. */
    const clearTicket = () => {
      setCart([]);
      setTicketCustomer(null);
      setIsTicketViewOpen(false);
    };

    const openTicketView = () => setIsTicketViewOpen(true);
    const closeTicketView = () => setIsTicketViewOpen(false);

    const attachTicketCustomer = (customer: TicketCustomer) => {
      setTicketCustomer(customer);
      setIsCustomerPickerOpen(false);
    };

    const clearTicketCustomer = () => setTicketCustomer(null);
    /** Opening starts from the attached customer. */
    const openCustomerPicker = () => {
      if (!isCustomerPickerOpen) {
        setCustomerDraft({
          name: ticketCustomer?.name ?? "",
          contact: ticketCustomer?.contact ?? "",
        });
      }
      setIsCustomerPickerOpen(true);
    };
    const closeCustomerPicker = () => setIsCustomerPickerOpen(false);
    const updateCustomerDraft = (field: keyof TicketCustomer, value: string) =>
      setCustomerDraft((prev) => ({ ...prev, [field]: value }));

    /** Opens the confirm modal with the attached customer, if any, pre-filled. */
    const openConfirmModal = () => {
      setConfirmModal({
        ...EMPTY_CONFIRM_MODAL,
        isOpen: true,
        clientId: ticketCustomer?.clientId ?? null,
        customerName: ticketCustomer?.name ?? "",
        customerContact: ticketCustomer ? toContactDigits(ticketCustomer.contact) : "",
      });
    };

    // Checkout (FR-5, FR-8)
    const completeSale = () => {
      const sale = buildSale(confirmModal, cart, nextSaleId());
      // The same checkout rule disables the confirm button; re-checking here
      // closes the window between the render and the click.
      if (!sale) return;

      // An Order-type sale is one sale plus one order: the order owns later
      // customer/item edits, the sale is the record of what was paid.
      const finalSale: Sale =
        sale.type === "Order" ? { ...sale, orderId: createOrderFromSale(sale) } : sale;

      recordSale(finalSale);
      // A linked order's stock waits for delivery (markOrderDelivered); a
      // walk-in's goods leave stock now (FR-8).
      if (!finalSale.orderId) deductOrderLines(toOrderLines(finalSale.items));

      setCart([]);
      setTicketCustomer(null);
      setIsTicketViewOpen(false);
      setConfirmModal(EMPTY_CONFIRM_MODAL);
      setReceipt(finalSale);
    };

    const updateConfirmField = (
      field: Exclude<keyof ConfirmModalState, "isOpen" | "saleType" | "clientId">,
      value: string
    ) => {
      setConfirmModal((prev) => {
        const next: ConfirmModalState = { ...prev, [field]: value };
        // The link follows the attached client: changed details drop it, and
        // details that match the client again restore it.
        if (field === "customerName" || field === "customerContact") {
          const linkedId = ticketCustomer?.clientId ?? null;
          const matchesLinkedClient =
            linkedId !== null &&
            ticketCustomer !== null &&
            next.customerName.trim() === ticketCustomer.name.trim() &&
            next.customerContact === toContactDigits(ticketCustomer.contact);
          next.clientId = matchesLinkedClient ? linkedId : null;
        }
        return next;
      });
    };

    /** Switches between Walk-in and Order; a walk-in has no delivery date. */
    const setSaleType = (saleType: SaleType) => {
      setConfirmModal((prev) => ({
        ...prev,
        saleType,
        deliveryDate: saleType === "Walk-in" ? "" : prev.deliveryDate,
      }));
    };

    const closeConfirmModal = () => {
      setConfirmModal(EMPTY_CONFIRM_MODAL);
    };

    const checkoutErrors = validateCheckout(confirmModal).errors;
    const isConfirmOrderDisabled = checkoutErrors.length > 0;

    return {
      posCategory,
      setPosCategory,
      posSearch,
      setPosSearch,
      filteredPosProducts,
      addToCart,
      cart,
      adjustCartQty,
      clearTicket,
      isTicketViewOpen,
      openTicketView,
      closeTicketView,
      ticketCustomer,
      attachTicketCustomer,
      clearTicketCustomer,
      customerDraft,
      updateCustomerDraft,
      isCustomerPickerOpen,
      openCustomerPicker,
      closeCustomerPicker,
      openConfirmModal,
      cartSubtotal,
      cartTax,
      cartTotal,
      cartQty,
      confirmModal,
      updateConfirmField,
      setSaleType,
      closeConfirmModal,
      completeSale,
      todayISO: today,
      isConfirmOrderDisabled,
      checkoutErrors,
    };
  }, [
    posCategory,
    posSearch,
    cart,
    ticketCustomer,
    customerDraft,
    isCustomerPickerOpen,
    isTicketViewOpen,
    confirmModal,
    posProducts,
    createOrderFromSale,
    deductOrderLines,
    nextSaleId,
    recordSale,
    setReceipt,
  ]);
}
