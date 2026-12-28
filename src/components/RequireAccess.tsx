import React from "react";
import { Navigate } from "react-router";
import { PATH_BY_TAB } from "../routes";
import { DEFAULT_TAB, canAccessChams, canAccessTab } from "../utils/permissions";
import type { NavTabId, UserRole } from "../types/domain";

/** Route guards: a denied route bounces to the default tab (every role can open dashboard per ROLE_TABS, so no loop)
 *  and re-evaluates on render. role comes from App: useAuth is plain useState, not a context, so a second instance would be signed-out. */

interface RequireTabProps {
  role: UserRole | undefined;
  tab: NavTabId;
  children: React.ReactNode;
}

/** Renders `children` only while `canAccessTab(role, tab)` holds. */
export function RequireTab({ role, tab, children }: RequireTabProps) {
  if (!role || !canAccessTab(role, tab)) {
    return <Navigate to={PATH_BY_TAB[DEFAULT_TAB]} replace />;
  }
  return <>{children}</>;
}

interface RequireChamsProps {
  role: UserRole | undefined;
  children: React.ReactNode;
}

/** The Chams ledger has its own rule and guard: chams is not a `NavTabId`. */
export function RequireChams({ role, children }: RequireChamsProps) {
  if (!role || !canAccessChams(role)) {
    return <Navigate to={PATH_BY_TAB[DEFAULT_TAB]} replace />;
  }
  return <>{children}</>;
}
