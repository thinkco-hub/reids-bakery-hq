import { render } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import type { ReactNode } from "react";
import { initialUsers } from "../data/initialUsers";
import { AnnouncerProvider } from "../components/common/Announcer";
import { BakeryProvider } from "../store/BakeryProvider";
import type { BakerySeed } from "../store/BakeryProvider";
import { ShellProvider } from "../routes/shell";
import type { ShellContextValue } from "../routes/shell";
import type { User } from "../types/domain";

const defaultUser =
  initialUsers.find((user) => user.role === "admin") ?? initialUsers[0];

export interface RenderBakeryOptions {
  initialPath?: string;
  currentUser?: User;
  seed?: BakerySeed;
}

/** The shell services a route module reads, without the sign-in screen around them. */
export function fixtureShell(currentUser: User): ShellContextValue {
  const noop = () => {};
  return {
    currentUser,
    users: initialUsers,
    updateUserRole: () => ({ ok: true }),
    setUserActive: () => ({ ok: true }),
    logout: noop,
    activeTab: null,
    backToList: noop,
    goToTab: noop,
    openPath: noop,
    isSidebarOpen: false,
    setIsSidebarOpen: noop,
    isInventoryExpanded: false,
    setIsInventoryExpanded: noop,
    isReportsExpanded: false,
    setIsReportsExpanded: noop,
    canUseSidebarRail: true,
    isPhoneViewport: false,
  };
}

/** The same tree `renderWithBakery` mounts, for tests that re-render by hand. */
export function bakeryTree(ui: ReactNode, options: RenderBakeryOptions = {}) {
  const { initialPath = "/", currentUser = defaultUser, seed } = options;
  return (
    <MemoryRouter initialEntries={[initialPath]}>
      <AnnouncerProvider>
        <ShellProvider value={fixtureShell(currentUser)}>
          <BakeryProvider currentUser={currentUser} seed={seed}>
            {ui}
          </BakeryProvider>
        </ShellProvider>
      </AnnouncerProvider>
    </MemoryRouter>
  );
}

/** Route-module harness (memory history, fixture user, store); unlike renderShell it skips App and auth. */
export function renderWithBakery(ui: ReactNode, options: RenderBakeryOptions = {}) {
  const view = render(bakeryTree(ui, options));
  return {
    ...view,
    /** Re-renders under a different session, the way a role change does. */
    rerenderAs: (currentUser: User) =>
      view.rerender(bakeryTree(ui, { ...options, currentUser })),
  };
}
