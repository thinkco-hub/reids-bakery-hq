import { afterEach, describe, expect, it } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, useLocation, useNavigate } from "react-router";
import userEvent from "@testing-library/user-event";
import type { UserEvent } from "@testing-library/user-event";
import App from "./App";
import { AnnouncerProvider, useAnnounce } from "./components/common/Announcer";
import { PATH_BY_TAB } from "./routes";
import { canAccessTab } from "./utils/permissions";
import type { NavTabId } from "./types/domain";
import { renderShell, signInAsCashier } from "./test/render-shell";

const sidebar = () => screen.getByRole("complementary");

/** The router's own address, printed for the assertions a visible screen cannot make. */
function PathnameProbe() {
  const { pathname } = useLocation();
  return <div data-testid="pathname">{pathname}</div>;
}

/** Presses the browser's Back, the one move the app itself cannot make for the user. */
function PopProbe() {
  const navigate = useNavigate();
  return <button onClick={() => navigate(-1)}>Browser back</button>;
}

/** renderShell plus the router probes; `behind` seeds history entries before the start path so a pop can be told from a push. */
function renderShellAt(path: string, behind: string[] = []) {
  return render(
    <MemoryRouter initialEntries={[...behind, path]} initialIndex={behind.length}>
      <App />
      <PathnameProbe />
      <PopProbe />
    </MemoryRouter>
  );
}

const pathInAddressBar = () => screen.getByTestId("pathname").textContent;

/** The address bar lags a click because lazy route chunks commit inside a transition; wait for it as the destination screen is awaited. */
const expectPath = (expected: string) =>
  waitFor(() => expect(pathInAddressBar()).toBe(expected));

/** useNavigation reads the width when it mounts, so this runs before rendering. */
function setViewportWidth(width: number) {
  Object.defineProperty(window, "innerWidth", {
    configurable: true,
    writable: true,
    value: width,
  });
}

afterEach(() => setViewportWidth(1024));

/** Admin is the only tier whose Inventory group has a submenu to expand. */
async function signInAsAdmin(user: UserEvent) {
  const password = document.querySelector('input[type="password"]');
  if (!(password instanceof HTMLInputElement)) throw new Error("No password field");

  const email = screen.getByRole("textbox");
  await user.clear(email);
  await user.type(email, "admin@rbc.test");
  await user.type(password, "admin123");
  await user.click(screen.getByRole("button", { name: "Log In" }));
}

/** Sidebar labels stay plain text whether the links are buttons or anchors. */
async function openTab(user: ReturnType<typeof userEvent.setup>, label: string) {
  await user.click(within(sidebar()).getByText(label));
}

/** The catalogue renders a phone list and a tablet grid from one array, so both match. */
async function addProduct(
  user: ReturnType<typeof userEvent.setup>,
  name: string,
  times: number
) {
  for (let i = 0; i < times; i++) {
    // Routes arrive as chunks now; the first POS tap may land before the chunk.
    const [card] = await screen.findAllByRole("button", { name: new RegExp(name) });
    await user.click(card);
  }
}

describe("app shell state identity", () => {
  it("keeps POS ticket lines and an open overlay across a tab switch", async () => {
    const user = userEvent.setup();
    renderShell();
    await signInAsCashier(user);
    await screen.findByText("Point of Sale");

    await openTab(user, "Point of Sale");
    await addProduct(user, "Butter Croissants", 2);
    await addProduct(user, "Pain au Chocolat", 1);

    expect(screen.getByText("₱240.00")).toBeInTheDocument();
    await screen.findAllByLabelText("Remove one Pain au Chocolat");

    await user.click(screen.getByRole("button", { name: "Add customer" }));
    expect(
      screen.getByLabelText("Cancel and return to the ticket")
    ).toBeInTheDocument();

    // The cashier has no Clients tab, so the roster and its create button are
    // not offered at the counter — the ticket takes a typed name instead.
    expect(
      screen.getByRole("heading", { name: "Add customer to ticket" })
    ).toBeInTheDocument();
    const ticketName = screen.getByPlaceholderText("Enter customer name...");
    expect(ticketName).toBeInTheDocument();
    expect(screen.queryByLabelText("Search customers")).toBeNull();
    expect(screen.queryByRole("button", { name: "Add new customer" })).toBeNull();
    await user.type(ticketName, "Ampara Catering");

    await openTab(user, "Orders");
    expect(await screen.findByRole("heading", { name: "Orders" })).toBeInTheDocument();
    expect(screen.queryByText("Current Ticket")).toBeNull();

    await openTab(user, "Point of Sale");

    // Reseeding from src/data/initial*.ts would empty the ticket here; clearing
    // the shell overlays on navigation would close the picker.
    expect(screen.getByText("₱240.00")).toBeInTheDocument();
    await screen.findAllByLabelText("Remove one Pain au Chocolat");
    expect(
      screen.getByLabelText("Cancel and return to the ticket")
    ).toBeInTheDocument();
    expect(screen.getByPlaceholderText("Enter customer name...")).toHaveValue(
      "Ampara Catering"
    );

    await user.click(screen.getByRole("button", { name: "Save to ticket" }));
    expect(screen.queryByPlaceholderText("Enter customer name...")).toBeNull();
    expect(screen.getByText("Ampara Catering")).toBeInTheDocument();
    // The ticket owns the name; no client record was created for it.
    expect(within(sidebar()).queryByText("Clients")).toBeNull();
    // Lazy route chunks add real async work to every first tab visit; under the
    // full suite's parallel jsdom load this test needs more than the 5s default.
  }, 15000);

  /** Control for the above: a role with the Clients tab still gets the customer roster at the counter. */
  it("gives a role with the Clients tab the customer roster at the counter", async () => {
    const user = userEvent.setup();
    renderShell();
    await signInAsAdmin(user);
    await screen.findByText("Point of Sale");

    await openTab(user, "Point of Sale");
    await user.click(screen.getByRole("button", { name: "Add customer" }));

    expect(screen.getByLabelText("Search customers")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add new customer" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Save to ticket" })).toBeNull();
  });
});

describe("sign-out", () => {
  it("starts the next sign-in on the default tab, not the tab just left", async () => {
    const user = userEvent.setup();
    renderShell("/pos");
    await signInAsCashier(user);
    await screen.findByRole("heading", { name: "Current Ticket" });

    await user.click(within(sidebar()).getByText("Log Out"));
    await screen.findByRole("button", { name: "Log In" });

    // The URL is the only thing that outlives the session, so a sign-out that
    // leaves it on /pos puts the next user straight back on the POS tab.
    await signInAsCashier(user);
    expect(
      await screen.findByRole("heading", { name: "Dashboard" }, { timeout: 3000 })
    ).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Current Ticket" })).toBeNull();
  });
});

describe("nested routes", () => {
  /** The submenu disclosure only exists in the drawer; the collapsed desktop rail hides submenus and toggles. */
  async function openDrawerAtPhoneWidth(user: UserEvent) {
    await user.click(screen.getByRole("button", { name: "Open navigation" }));
    return screen.getByRole("dialog", { name: "Navigation" });
  }

  it("opens the Inventory submenu for a nested route loaded cold", async () => {
    const user = userEvent.setup();
    setViewportWidth(375);
    renderShell("/inventory/reconciliation");
    await signInAsAdmin(user);

    await screen.findByRole("heading", { name: "Inventory Reconciliation" });
    const drawer = await openDrawerAtPhoneWidth(user);
    // Nothing clicked a toggle here: the route is what opened the group.
    expect(
      within(drawer).getByRole("button", { name: "Toggle inventory submenu" })
    ).toHaveAttribute("aria-expanded", "true");
    expect(
      within(drawer).getByRole("link", { name: "Reconciliation" })
    ).toBeInTheDocument();
  });

  it("takes Closing Count off the stock tables and back, URL and all", async () => {
    const user = userEvent.setup();
    renderShellAt("/inventory");
    await signInAsAdmin(user);
    await screen.findByRole("heading", { name: "Inventory: Menu Items" });

    await user.click(screen.getByRole("button", { name: "Closing Count" }));
    expect(
      await screen.findByRole("heading", { name: "Closing Inventory Count" })
    ).toBeInTheDocument();
    await expectPath("/inventory/closing-count");

    await user.click(screen.getByRole("button", { name: "Back to Inventory" }));
    expect(
      await screen.findByRole("heading", { name: "Inventory: Menu Items" })
    ).toBeInTheDocument();
    await expectPath("/inventory");
  });

  it("closes the phone drawer when a nested screen is chosen from it", async () => {
    const user = userEvent.setup();
    setViewportWidth(375);
    renderShellAt("/inventory");
    await signInAsAdmin(user);
    await screen.findByRole("heading", { name: "Inventory: Menu Items" });

    const drawer = await openDrawerAtPhoneWidth(user);
    await user.click(within(drawer).getByRole("link", { name: "Reconciliation" }));

    expect(
      await screen.findByRole("heading", { name: "Inventory Reconciliation" })
    ).toBeInTheDocument();
    await expectPath("/inventory/reconciliation");
    // Off-canvas is the only thing that hides the drawer, so the transform is
    // the state under test — the submenu link itself stays in the document.
    expect(drawer.className).toContain("-translate-x-full");
    expect(drawer).toHaveAttribute("aria-hidden", "true");
  });

  it("keeps a clicked group closed on the very route that would open it", async () => {
    const user = userEvent.setup();
    setViewportWidth(375);
    renderShellAt("/inventory");
    await signInAsAdmin(user);

    const drawer = await openDrawerAtPhoneWidth(user);
    await within(drawer).findByRole("link", { name: "Reconciliation" });
    // The toggle sits beside the link: it expands the group without navigating.
    await user.click(
      within(drawer).getByRole("button", { name: "Toggle inventory submenu" })
    );

    expect(within(drawer).queryByRole("link", { name: "Reconciliation" })).toBeNull();
    await expectPath("/inventory");
  });

  it("keeps the Reports header's layout utilities as separate classes", async () => {
    const user = userEvent.setup();
    setViewportWidth(375);
    renderShellAt("/orders");
    await signInAsAdmin(user);
    await screen.findByRole("heading", { name: "Orders" });

    const drawer = await openDrawerAtPhoneWidth(user);
    // A missing space once fused these into one dead token, justify-betweenitems-center.
    expect(within(drawer).getByRole("button", { name: "Reports" })).toHaveClass(
      "justify-between",
      "items-center"
    );
  });

  it("stacks submenu links as full-width rows", async () => {
    const user = userEvent.setup();
    setViewportWidth(375);
    renderShellAt("/orders");
    await signInAsAdmin(user);
    await screen.findByRole("heading", { name: "Orders" });

    const drawer = await openDrawerAtPhoneWidth(user);
    await user.click(within(drawer).getByRole("button", { name: "Reports" }));
    // Inline anchors ignore w-full and the vertical padding: the links flowed
    // side by side and the panel's overflow-hidden clipped them.
    expect(within(drawer).getByRole("link", { name: "Sales Dashboard" })).toHaveClass(
      "block",
      "w-full"
    );
  });
});

describe("phone drawer focus", () => {
  it("keeps a closed drawer out of the accessibility tree and returns focus on Escape", async () => {
    const user = userEvent.setup();
    setViewportWidth(375);
    renderShellAt("/orders");
    await signInAsAdmin(user);
    await screen.findByRole("heading", { name: "Orders" });

    const hamburger = screen.getByRole("button", { name: "Open navigation" });
    // byRole skips hidden nodes, so the closed panel is read off the DOM.
    const panel = document.querySelector('[role="complementary"]');
    if (!(panel instanceof HTMLElement)) throw new Error("No sidebar");
    // Off-canvas is not enough: the closed drawer must not be a landmark or a
    // source of tab stops for the page behind it.
    expect(screen.queryByRole("complementary")).toBeNull();
    expect(panel).toHaveAttribute("inert");
    expect(panel).toHaveAttribute("aria-hidden", "true");

    await user.click(hamburger);
    const open = screen.getByRole("dialog", { name: "Navigation" });
    expect(open).toHaveAttribute("aria-modal", "true");
    expect(open).not.toHaveAttribute("inert");
    expect(screen.getByRole("button", { name: "Close navigation" })).toHaveFocus();

    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog", { name: "Navigation" })).toBeNull();
    expect(hamburger).toHaveFocus();
  });

  it("leaves the pinned desktop rail in the page, open drawer state or not", async () => {
    const user = userEvent.setup();
    renderShellAt("/orders");
    await signInAsAdmin(user);
    await screen.findByRole("heading", { name: "Orders" });

    const rail = sidebar();
    expect(rail).not.toHaveAttribute("inert");
    expect(rail).not.toHaveAttribute("aria-hidden");
    expect(rail).toHaveAttribute("role", "complementary");
    expect(screen.queryByRole("button", { name: "Open navigation" })).toBeNull();
  });
});

describe("desktop rail expansion", () => {
  it("keeps the rail open while the pointer clicks its far-edge chevron", async () => {
    const user = userEvent.setup();
    renderShellAt("/orders");
    await signInAsAdmin(user);
    await screen.findByRole("heading", { name: "Orders" });

    const rail = sidebar();
    expect(
      within(rail).queryByRole("button", { name: "Toggle inventory submenu" })
    ).toBeNull();

    // Explicit enter/leave pairs: user-event's pointer synthesis emits a
    // null-relatedTarget mouseout in jsdom, which no browser dispatches.
    fireEvent.mouseOver(rail, { relatedTarget: document.body });
    const toggle = within(rail).getByRole("button", {
      name: "Toggle inventory submenu",
    });
    // The chevron sits past the collapsed rail's 80px: reaching it must not
    // collapse the rail under the cursor.
    fireEvent.mouseOver(toggle, { relatedTarget: rail });
    fireEvent.mouseDown(toggle);
    fireEvent.click(toggle);
    expect(
      within(rail).getByRole("link", { name: "Reconciliation" })
    ).toBeInTheDocument();

    fireEvent.mouseOut(rail, { relatedTarget: document.body });
    expect(
      within(rail).queryByRole("button", { name: "Toggle inventory submenu" })
    ).toBeNull();
  });

  it("opens the rail for keyboard focus and closes it when focus leaves", async () => {
    const user = userEvent.setup();
    renderShellAt("/orders");
    await signInAsAdmin(user);
    await screen.findByRole("heading", { name: "Orders" });

    const rail = sidebar();
    const reports = within(rail).getByRole("button", { name: "Reports" });
    fireEvent.focusIn(reports);
    expect(
      within(rail).getByRole("button", { name: "Toggle inventory submenu" })
    ).toBeInTheDocument();

    fireEvent.focusOut(reports, { relatedTarget: document.body });
    expect(
      within(rail).queryByRole("button", { name: "Toggle inventory submenu" })
    ).toBeNull();
  });

  it("veils the page behind the open rail and dismisses it on scrim click", async () => {
    const user = userEvent.setup();
    renderShellAt("/orders");
    await signInAsAdmin(user);
    await screen.findByRole("heading", { name: "Orders" });

    const rail = sidebar();
    // The gutter is what keeps the content beside the rail from moving.
    const gutter = document.querySelector(".w-20.flex-shrink-0");
    expect(gutter).not.toBeNull();

    fireEvent.mouseOver(rail, { relatedTarget: document.body });
    const scrim = document.querySelector(".bg-black\\/50");
    if (!scrim) throw new Error("No rail scrim");
    expect(gutter).not.toBeNull();

    fireEvent.click(scrim);
    expect(
      within(rail).queryByRole("button", { name: "Toggle inventory submenu" })
    ).toBeNull();
    expect(document.querySelector(".bg-black\\/50")).toBeNull();
  });

  it("gives the Chams rail the same veil and dismiss", async () => {
    const user = userEvent.setup();
    renderShellAt("/chams");
    await signInAsAdmin(user);
    await screen.findByRole("button", { name: /Chams Ledger/ });

    const rail = sidebar();
    expect(rail.className).toContain("w-20");
    fireEvent.mouseOver(rail, { relatedTarget: document.body });
    expect(rail.className).toContain("w-72");

    const scrim = document.querySelector(".bg-black\\/50");
    if (!scrim) throw new Error("No rail scrim");
    fireEvent.click(scrim);
    expect(rail.className).toContain("w-20");
    expect(document.querySelector(".bg-black\\/50")).toBeNull();
  });
});

describe("order detail routes", () => {
  it("opens a clicked row at its own URL", async () => {
    const user = userEvent.setup();
    renderShellAt("/orders");
    await signInAsAdmin(user);
    await screen.findByRole("heading", { name: "Orders" });

    const [firstRow] = screen.getAllByRole("button", { name: /^View order #/ });
    const clickedId = firstRow.getAttribute("aria-label")!.replace("View order ", "");
    await user.click(firstRow);

    // The id has to survive as a path segment. /orders/ plus a "#1042" fragment
    // leaves the list on screen and reads to a cashier as an inert button.
    expect(
      await screen.findByRole("heading", { name: `Order ${clickedId}` })
    ).toBeInTheDocument();
    await expectPath(`/orders/${encodeURIComponent(clickedId)}`);
  });

  it("opens the same record when its URL is loaded cold", async () => {
    const user = userEvent.setup();
    renderShellAt("/orders/%231042");
    await signInAsAdmin(user);

    expect(
      await screen.findByRole("heading", { name: "Order #1042" })
    ).toBeInTheDocument();
  });

  it("names an id this device's list does not have", async () => {
    const user = userEvent.setup();
    renderShellAt("/orders/%239999");
    await signInAsAdmin(user);

    expect(
      await screen.findByRole("heading", { name: "Order #9999 not found" })
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Back to list" }));
    await expectPath("/orders");
    expect(await screen.findByRole("heading", { name: "Orders" })).toBeInTheDocument();
  });
});

/** The active half of Sidebar's `itemCls`, which NavLink picks per route. */
const ACTIVE_ITEM = "bg-espresso-deep";

/** The record panel's own breadcrumb, which sits beside other buttons of its name. */
const panelBack = (label: string) =>
  within(screen.getByRole("main")).getByRole("button", { name: label });

describe("sidebar on a record URL", () => {
  it("keeps the record's own tab highlighted", async () => {
    const user = userEvent.setup();
    renderShellAt("/orders/%231042");
    await signInAsAdmin(user);
    await screen.findByRole("heading", { name: "Order #1042" });

    expect(within(sidebar()).getByRole("link", { name: "Orders" }).className).toContain(
      ACTIVE_ITEM
    );
    // Dashboard alone keeps `end`: "/" prefixes every route, so dropping it
    // there would light Dashboard up from anywhere.
    expect(within(sidebar()).getByRole("link", { name: "Dashboard" }).className).not.toContain(
      ACTIVE_ITEM
    );
  });
});

describe("record dismissal", () => {
  it("pops a record back to its list, so browser Back does not re-open it", async () => {
    const user = userEvent.setup();
    renderShellAt("/orders", ["/"]);
    await signInAsAdmin(user);
    await screen.findByRole("heading", { name: "Orders" });

    const [firstRow] = screen.getAllByRole("button", { name: /^View order #/ });
    const clickedId = firstRow.getAttribute("aria-label")!.replace("View order ", "");
    await user.click(firstRow);
    await expectPath(`/orders/${encodeURIComponent(clickedId)}`);

    await user.click(panelBack("Orders"));
    await expectPath("/orders");

    // A push would leave the record on the history stack, so Back would land on
    // the order this test has already dismissed.
    await user.click(screen.getByRole("button", { name: "Browser back" }));
    await expectPath("/");
    expect(await screen.findByRole("heading", { name: "Dashboard" })).toBeInTheDocument();
  });

  /** A cold-loaded record has nothing to pop; dismissal must navigate to the list or it exits the app and signs the user out. */
  it("lands a cold-loaded record on its list instead of out of the app", async () => {
    const user = userEvent.setup();
    renderShellAt("/orders/%231042");
    await signInAsAdmin(user);
    await screen.findByRole("heading", { name: "Order #1042" });

    await user.click(panelBack("Orders"));
    await expectPath("/orders");
    expect(await screen.findByRole("heading", { name: "Orders" })).toBeInTheDocument();
  });
});

describe("client record routes", () => {
  it("opens a clicked client at its own URL", async () => {
    const user = userEvent.setup();
    renderShellAt("/clients");
    await signInAsAdmin(user);
    await screen.findByRole("heading", { name: "Clients" });

    const [firstClient] = screen.getAllByRole("button", { name: /^View / });
    await user.click(firstClient);

    await expectPath("/clients/CL-001");
    expect(await screen.findByRole("heading", { name: "Cafe Luna" })).toBeInTheDocument();
  });

  it("opens the same client when its URL is loaded cold", async () => {
    const user = userEvent.setup();
    renderShellAt("/clients/CL-001");
    await signInAsAdmin(user);

    expect(await screen.findByRole("heading", { name: "Cafe Luna" })).toBeInTheDocument();
    expect(screen.getByText("09171234567")).toBeInTheDocument();
  });

  /** The click-through out of a record back to its client. */
  it("reaches an order from inside a client and pops back to that client", async () => {
    const user = userEvent.setup();
    renderShellAt("/clients/CL-001");
    await signInAsAdmin(user);
    await screen.findByRole("heading", { name: "Cafe Luna" });

    await user.click(screen.getByRole("link", { name: "#1042" }));
    await expectPath("/orders/%231042");
    expect(await screen.findByRole("heading", { name: "Order #1042" })).toBeInTheDocument();

    await user.click(panelBack("Orders"));
    await expectPath("/clients/CL-001");
    expect(await screen.findByRole("heading", { name: "Cafe Luna" })).toBeInTheDocument();
  });
});

describe("recipe record routes", () => {
  it("opens the editor on the recipe its URL names", async () => {
    const user = userEvent.setup();
    renderShellAt("/recipes/B-101");
    await signInAsAdmin(user);

    expect(await screen.findByText("Edit Recipe")).toBeInTheDocument();
    expect(screen.getByDisplayValue("Butter Croissants")).toBeInTheDocument();
  });

  it("opens an empty editor on the new recipe path", async () => {
    const user = userEvent.setup();
    renderShellAt("/recipes");
    await signInAsAdmin(user);
    await screen.findByRole("heading", { name: "Recipes / BOM" });

    await user.click(screen.getByRole("button", { name: "+ New Recipe" }));
    expect(await screen.findByText("New Recipe")).toBeInTheDocument();
    await expectPath("/recipes/new");
  });

  it("saves onto the list and leaves the saved editor off the history stack", async () => {
    const user = userEvent.setup();
    renderShellAt("/recipes", ["/"]);
    await signInAsAdmin(user);
    await screen.findByRole("heading", { name: "Recipes / BOM" });

    const [firstRecipe] = screen.getAllByRole("button", { name: /^Edit / });
    await user.click(firstRecipe);
    await expectPath("/recipes/B-101");

    await user.click(screen.getByRole("button", { name: "Save Recipe" }));
    await expectPath("/recipes");
    expect(await screen.findByText("Butter Croissants saved.")).toBeInTheDocument();

    // The save replaced the editor entry. A push would put Back on a form that
    // has already been saved.
    await user.click(screen.getByRole("button", { name: "Browser back" }));
    await expectPath("/recipes");
    expect(await screen.findByRole("heading", { name: "Recipes / BOM" })).toBeInTheDocument();
  });

  it("cancels a cold-loaded editor onto the list rather than out of the app", async () => {
    const user = userEvent.setup();
    renderShellAt("/recipes/new");
    await signInAsAdmin(user);
    await screen.findByText("New Recipe");

    await user.click(screen.getByRole("button", { name: "Cancel" }));
    await expectPath("/recipes");
    expect(await screen.findByRole("heading", { name: "Recipes / BOM" })).toBeInTheDocument();
  });

  it("marks a recipe without a bill of materials instead of pricing it at zero", async () => {
    const user = userEvent.setup();
    renderShellAt("/recipes");
    await signInAsAdmin(user);
    await screen.findByRole("heading", { name: "Recipes / BOM" });

    expect(screen.getAllByText("No ingredients").length).toBeGreaterThan(0);
    expect(screen.queryByText("₱0.00")).not.toBeInTheDocument();
  });

  it("clamps a committed pricing rule to the range the price formula honours", async () => {
    const user = userEvent.setup();
    renderShellAt("/recipes");
    await signInAsAdmin(user);
    await screen.findByRole("heading", { name: "Recipes / BOM" });

    const margin = screen.getByLabelText("Target margin percent");
    fireEvent.change(margin, { target: { value: "200" } });
    fireEvent.blur(margin);

    expect(margin).toHaveValue(95);
    expect(screen.getByText("95% margin")).toBeInTheDocument();
    expect(screen.getByText("Pricing rule updated to 95 percent.")).toBeInTheDocument();
  });

  it("blocks Save and names the row when an ingredient has no quantity", async () => {
    const user = userEvent.setup();
    renderShellAt("/recipes/B-101");
    await signInAsAdmin(user);
    await screen.findByText("Edit Recipe");

    await user.click(screen.getByRole("button", { name: "+ Add Ingredient" }));
    const select = screen.getByLabelText("Ingredient 5");
    const option = Array.from(select.querySelectorAll("option")).find((o) => o.value !== "");
    if (!option) throw new Error("No ingredient option");
    await user.selectOptions(select, option.value);

    expect(screen.getByRole("button", { name: "Save Recipe" })).toBeDisabled();
    expect(screen.getByText(/a quantity for .+ to save/)).toBeInTheDocument();
  });

  it("asks before discarding edited fields", async () => {
    const user = userEvent.setup();
    renderShellAt("/recipes/B-101");
    await signInAsAdmin(user);
    await screen.findByText("Edit Recipe");

    await user.type(screen.getByDisplayValue("Butter Croissants"), " XL");
    await user.click(screen.getByRole("button", { name: "Cancel" }));

    const dialog = await screen.findByRole("alertdialog");
    await user.click(within(dialog).getByRole("button", { name: "Discard" }));
    await expectPath("/recipes");
  });
});

/** Paths a cashier may not open, derived from PATH_BY_TAB so an unwrapped leaf cannot hide in a hand-written list. */
const cashierDeniedPaths = (Object.keys(PATH_BY_TAB) as NavTabId[])
  .filter((tab) => !canAccessTab("cashier", tab))
  .map((tab) => PATH_BY_TAB[tab]);

describe("route access guards", () => {
  it.each(cashierDeniedPaths)("signing in as a cashier off %s lands on the dashboard", async (path) => {
    const user = userEvent.setup();
    renderShellAt(path);
    await signInAsCashier(user);

    // The guard navigates while mounting, so the dashboard is awaited before the
    // address is read; an unwrapped leaf would sit on its own path and time out.
    await screen.findByRole("heading", { name: "Dashboard" });
    await expectPath("/");
  });

  /** Detail paths are not tabs, so PATH_BY_TAB misses them; cover them explicitly or a missing guard stays green. */
  it.each(["/clients/CL-001", "/recipes/B-101", "/recipes/new"])(
    "a cashier typing %s lands on the dashboard",
    async (path) => {
      const user = userEvent.setup();
      renderShellAt(path);
      await signInAsCashier(user);

      await screen.findByRole("heading", { name: "Dashboard" });
      await expectPath("/");
    }
  );

  // ROLE_TABS.cashier includes "orders", so the order detail route is the one a
  // cashier reaches; pinned because a guard that bounced it would look like no guard.
  it("opens an order record for a cashier", async () => {
    const user = userEvent.setup();
    renderShellAt("/orders/%231042");
    await signInAsCashier(user);

    expect(
      await screen.findByRole("heading", { name: "Order #1042" })
    ).toBeInTheDocument();
    await expectPath("/orders/%231042");
  });
});

/** A mistyped path stays on its own URL on the not-found screen; also pins the neighbour routes it must not disturb. */
describe("unknown route", () => {
  it("names the mistyped path, stays on it, and exits through its own link", async () => {
    const user = userEvent.setup();
    renderShellAt("/ordres");
    await signInAsAdmin(user);

    expect(
      await screen.findByRole("heading", { name: "Page not found" })
    ).toBeInTheDocument();
    // Scoped to the content area: the PathnameProbe prints the same string, and
    // an unscoped query cannot tell the screen's own naming from the probe's.
    expect(within(screen.getByRole("main")).getByText("/ordres")).toBeInTheDocument();

    // The assertion that pins the redirect's removal: the address bar still
    // holds what was typed, so the screen can name it.
    await expectPath("/ordres");

    await user.click(screen.getByRole("link", { name: "Go to Dashboard" }));
    await expectPath("/");
    expect(await screen.findByRole("heading", { name: "Dashboard" })).toBeInTheDocument();
  });

  it("keeps the shell on the page around the screen", async () => {
    const user = userEvent.setup();
    renderShellAt("/ordres");
    await signInAsAdmin(user);
    await screen.findByRole("heading", { name: "Page not found" });

    expect(sidebar()).toBeInTheDocument();
  });

  /** A static segment outranks a splat, so guarded /roles must bounce rather than reveal a not-found screen to a cashier. */
  it("bounces a cashier off /roles instead of calling it missing", async () => {
    const user = userEvent.setup();
    renderShellAt("/roles");
    await signInAsCashier(user);

    await screen.findByRole("heading", { name: "Dashboard" });
    await expectPath("/");
    expect(screen.queryByRole("heading", { name: "Page not found" })).not.toBeInTheDocument();
  });

  it("does not swallow the Chams ledger, which outranks the splat", async () => {
    const user = userEvent.setup();
    renderShellAt("/chams");
    await signInAsAdmin(user);

    // The rail sidebar is the only visible Chams branding at a tablet width:
    // the drawer top bar that repeats it is not rendered on the rail.
    expect(
      await screen.findByRole("button", { name: /Chams Ledger/ })
    ).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Page not found" })).not.toBeInTheDocument();
    await expectPath("/chams");
  });

  /** The crash boundary sits above the shell and would hide the mistyped path, so an unmatched route must render the not-found screen. */
  it("leaves an unmatched path to this screen, not to the crash screen", async () => {
    const user = userEvent.setup();
    renderShellAt("/ordres");
    await signInAsAdmin(user);

    expect(
      await screen.findByRole("heading", { name: "Page not found" })
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: "Something went wrong" })
    ).not.toBeInTheDocument();
  });
});

describe("page landmarks", () => {
  it("gives the page one heading and a skip link that can focus main", async () => {
    const user = userEvent.setup();
    renderShell();
    await signInAsAdmin(user);
    await screen.findByRole("heading", { name: "Dashboard" });

    // The view title stays an h2; the shell owns the single page heading.
    const headings = screen.getAllByRole("heading", { level: 1 });
    expect(headings).toHaveLength(1);
    expect(headings[0]).toHaveTextContent("Reid's Bakery HQ");

    const main = screen.getByRole("main");
    expect(screen.getByRole("link", { name: "Skip to main content" })).toHaveAttribute(
      "href",
      `#${main.id}`
    );
    expect(main).toHaveAttribute("tabindex", "-1");
  });
});

describe("sign-in feedback", () => {
  it("announces a rejected sign-in and describes both fields with it", async () => {
    const user = userEvent.setup();
    renderShell();

    const email = screen.getByLabelText("Email");
    const password = screen.getByLabelText("Password");
    await user.clear(email);
    await user.type(email, "admin@rbc.test");
    await user.type(password, "not-the-password");
    await user.click(screen.getByRole("button", { name: "Log In" }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Invalid email or password.");
    expect(email).toHaveAttribute("aria-describedby", alert.id);
    expect(password).toHaveAttribute("aria-describedby", alert.id);
    expect(document.activeElement).toBe(email);
  });
});

describe("shell announcer", () => {
  function ClearTicket() {
    const announce = useAnnounce();
    return <button onClick={() => announce("Ticket cleared.")}>Clear Ticket</button>;
  }

  function renderAnnouncer() {
    return render(
      <AnnouncerProvider>
        <ClearTicket />
      </AnnouncerProvider>
    );
  }

  it("speaks a mutation through a polite region outside the app root", async () => {
    const user = userEvent.setup();
    renderAnnouncer();

    const region = screen.getByRole("status");
    expect(region).toHaveAttribute("aria-live", "polite");
    // An open dialog sets #root inert, so the region has to live beyond it.
    expect(region.parentElement).toBe(document.body);
    expect(region.textContent).toBe("");

    await user.click(screen.getByRole("button", { name: "Clear Ticket" }));
    expect(region).toHaveTextContent("Ticket cleared.");
  });

  it("re-speaks a repeated message instead of leaving the region untouched", async () => {
    const user = userEvent.setup();
    renderAnnouncer();
    const button = screen.getByRole("button", { name: "Clear Ticket" });

    await user.click(button);
    const spoken = screen.getByRole("status").firstElementChild;
    await user.click(button);

    expect(screen.getByRole("status").firstElementChild).not.toBe(spoken);
    expect(screen.getByRole("status")).toHaveTextContent("Ticket cleared.");
  });
});

describe("view announcements", () => {
  it("retitles the tab, focuses main and announces each view", async () => {
    const user = userEvent.setup();
    renderShell("/");
    await signInAsAdmin(user);
    await screen.findByRole("heading", { name: "Dashboard" });

    // The landing view is not a navigation: it keeps the document default.
    expect(document.title).toBe("Reid's Bakery HQ");

    await openTab(user, "Orders");
    await screen.findByRole("heading", { name: "Orders" });
    expect(document.title).toBe("Orders — Reid's Bakery HQ");
    expect(document.activeElement).toBe(screen.getByRole("main"));
    expect(screen.getByRole("status")).toHaveTextContent("Navigated to Orders.");

    await openTab(user, "Recipes");
    await screen.findByRole("heading", { name: "Recipes / BOM" });
    expect(document.title).toBe("Recipes — Reid's Bakery HQ");

    await openTab(user, "Roles");
    await screen.findByRole("heading", { name: "Roles" });
    expect(document.title).toBe("Roles — Reid's Bakery HQ");
    // The Roles view's own count line is also a status region; the announcement
    // lives in the shell's polite live region.
    const shellStatus = screen
      .getAllByRole("status")
      .find((el) => el.getAttribute("aria-live") === "polite");
    expect(shellStatus).toHaveTextContent("Navigated to Roles.");
  });
});

describe("dashboard stock alerts", () => {
  it("opens the ingredient restock modal with the alert item selected", async () => {
    const user = userEvent.setup();
    renderShellAt("/");
    await signInAsAdmin(user);
    await screen.findByRole("heading", { name: "Dashboard" });

    await user.click(
      await screen.findByRole("button", { name: "Restock All-Purpose Flour" })
    );

    expect(
      await screen.findByRole("heading", { name: "Restock Ingredient" })
    ).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Item to Restock" })).toHaveValue(
      "ING-01"
    );
    await expectPath("/inventory");

    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(
      await screen.findByRole("heading", { name: "Inventory: Raw Materials" })
    ).toBeInTheDocument();
  });

  it("opens the finished-goods restock choice for a menu item alert", async () => {
    const user = userEvent.setup();
    renderShellAt("/");
    await signInAsAdmin(user);
    await screen.findByRole("heading", { name: "Dashboard" });

    await user.click(
      await screen.findByRole("button", { name: "Restock Butter Croissants" })
    );

    expect(
      await screen.findByRole("heading", { name: "Restock Butter Croissants" })
    ).toBeInTheDocument();
    await expectPath("/inventory");

    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(
      await screen.findByRole("heading", { name: "Inventory: Menu Items" })
    ).toBeInTheDocument();
  });

  it("keeps alert rows non-interactive for a role without Inventory", async () => {
    const user = userEvent.setup();
    renderShell("/");
    await signInAsCashier(user);
    await screen.findByRole("heading", { name: "Dashboard" });

    expect(screen.getByText("Butter Croissants")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Restock / })).toBeNull();
  });
});
