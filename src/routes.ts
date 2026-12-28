import type { NavTabId } from "./types/domain";

/** The Chams stock ledger is a separate screen, not a tab of Reid's HQ. */
export const CHAMS_PATH = "/chams";

/** URL for every tab; Record<NavTabId, string> makes a missing path a compile error, and keys stay
 *  the permission keys in src/utils/permissions.ts (URL spelling differs: /roles, nested groups). */
export const PATH_BY_TAB: Record<NavTabId, string> = {
  dashboard: "/",
  pos: "/pos",
  orders: "/orders",
  clients: "/clients",
  inventory: "/inventory",
  "inventory-closing-count": "/inventory/closing-count",
  "inventory-reconciliation": "/inventory/reconciliation",
  recipes: "/recipes",
  "production-runs": "/production-runs",
  calendar: "/calendar",
  "reports-dashboard": "/reports",
  "reports-closing": "/reports/closing",
  "reports-inventory": "/reports/inventory",
  "audit-logs": "/audit-logs",
  "user-management": "/roles",
};

/** The view name a screen reader hears and the browser tab shows — the on-screen title. */
const VIEW_NAME_BY_TAB: Record<NavTabId, string> = {
  dashboard: "Dashboard",
  pos: "Point of Sale",
  orders: "Orders",
  clients: "Clients",
  inventory: "Inventory",
  "inventory-closing-count": "Closing Inventory Count",
  "inventory-reconciliation": "Inventory Reconciliation",
  recipes: "Recipes",
  "production-runs": "Production Runs",
  calendar: "Calendar",
  "reports-dashboard": "Sales Reports",
  "reports-closing": "End-of-Day Closing",
  "reports-inventory": "Closing Inventory",
  "audit-logs": "Audit Logs",
  "user-management": "Roles",
};

/** Record URLs carry no tab, so they are named by pattern; /recipes/new must be tested before the recipe
 *  record pattern or the editor would announce itself as an existing recipe. */
const RECORD_VIEW_NAMES: Array<[RegExp, string]> = [
  [/^\/recipes\/new$/, "New Recipe"],
  [/^\/orders\/[^/]+$/, "Order Details"],
  [/^\/clients\/[^/]+$/, "Client Details"],
  [/^\/recipes\/[^/]+$/, "Recipe Details"],
];

/** The human name of the screen at `pathname`, for titles and announcements. */
export function viewNameFromPath(pathname: string): string {
  const normalized = normalize(pathname);
  if (normalized === CHAMS_PATH) return "Chams Ledger";
  const tab = tabFromPath(normalized);
  if (tab) return VIEW_NAME_BY_TAB[tab];
  for (const [pattern, name] of RECORD_VIEW_NAMES) {
    if (pattern.test(normalized)) return name;
  }
  return "Page not found";
}

const TAB_BY_PATH: Record<string, NavTabId> = Object.fromEntries(
  Object.entries(PATH_BY_TAB).map(([tab, path]) => [path, tab as NavTabId])
);

/** "/pos/" and "/pos" are the same route to the router, so parse them the same way. */
function normalize(pathname: string): string {
  return pathname !== "/" && pathname.endsWith("/") ? pathname.slice(0, -1) : pathname;
}

/** Exact path lookup: null for the Chams ledger, record URLs like /orders/%231042, and unknown paths.
 *  Do not widen to a longest match, or Dashboard owning / would swallow every typo. */
export function tabFromPath(pathname: string): NavTabId | null {
  return TAB_BY_PATH[normalize(pathname)] ?? null;
}

/** True when pathname is path or nested under it; the boundary is a slash, not a prefix, so /inventory-nope does not match /inventory. */
export function isWithinPath(path: string, pathname: string): boolean {
  const target = normalize(pathname);
  return target === path || target.startsWith(`${path}/`);
}

/** Builds the one order URL: order ids like #1042 encode %23 so the :orderId route matches (client and recipe ids are already URL-safe). */
export const orderPath = (orderId: string): string =>
  `/orders/${encodeURIComponent(orderId)}`;

export function isChamsPath(pathname: string): boolean {
  return normalize(pathname) === CHAMS_PATH;
}
