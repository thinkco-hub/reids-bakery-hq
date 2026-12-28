import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import type { ReactNode } from "react";
import CrashFallback from "./components/common/CrashFallback";
import { router } from "./router";

/** Builds a data router matching src/router.tsx's shape and throws from its element so the real catch mechanism runs. */
function Boom(): ReactNode {
  throw new Error("threw while rendering");
}

function renderCrash() {
  return render(
    <RouterProvider
      router={createMemoryRouter(
        [{ path: "/*", element: <Boom />, errorElement: <CrashFallback /> }],
        { initialEntries: ["/pos"] }
      )}
    />
  );
}

// React Router logs a boundary's catch to console.error. The throw belongs to
// these tests, and jsdom still prints its own copy of the stack.
beforeEach(() => vi.spyOn(console, "error").mockImplementation(() => {}));
afterEach(() => vi.restoreAllMocks());

describe("crash boundary", () => {
  it("lands an uncaught render throw on the crash screen instead of a blank page", async () => {
    renderCrash();

    expect(
      await screen.findByRole("heading", { name: "Something went wrong" })
    ).toBeInTheDocument();
    // The message the router handed the boundary, printed small and on purpose:
    // a store reporting a crash needs something to read out.
    expect(screen.getByText("threw while rendering")).toBeInTheDocument();
  });

  /** Copy must not imply recovery; the exit works without a shell and lands on `/` (sign-in) since the session is gone. */
  it("says nothing was kept and exits to the sign-in screen", async () => {
    renderCrash();

    await screen.findByRole("heading", { name: "Something went wrong" });
    expect(screen.getByText(/nothing from\s+this session is kept/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to sign in" })).toHaveAttribute(
      "href",
      "/"
    );
  });

  /** Asserts the real router actually mounts the fallback on its catch-all route. */
  it("hangs the fallback on the app's own catch-all route", () => {
    const [root] = router.routes;
    expect(root.path).toBe("/*");
    expect(root.errorElement).toBeDefined();
  });
});
