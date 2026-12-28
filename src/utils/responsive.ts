/** Viewport classes shared by the app shells (App, Sidebar, Chams ledger). */

import { useEffect, useState } from "react";

/** Below this width the POS ticket lives in the top bar instead of a side panel. */
const RAIL_QUERY = "(min-width: 1024px)";

/** The phone layout is everything narrower than the md step (768px). */
const PHONE_FLOOR_QUERY = "(min-width: 768px)";

/** Hovering fine pointer; touch-capable laptops report this too, unlike a maxTouchPoints sniff.
 *  Real tablets and phones answer false and keep the drawer. */
const FINE_POINTER_QUERY = "(hover: hover) and (pointer: fine)";

/** Tracks a media query through its own change listener, so re-renders happen only when the answer flips, not per resize pixel. */
function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(() =>
    typeof window === "undefined" ? false : window.matchMedia(query).matches
  );

  useEffect(() => {
    const list = window.matchMedia(query);
    const onChange = () => setMatches(list.matches);
    list.addEventListener("change", onChange);
    return () => list.removeEventListener("change", onChange);
  }, [query]);

  return matches;
}

/** True when the viewport may show the pinned, hover-to-expand sidebar rail. Touch devices never
 *  qualify (no hover, and iPadOS landscape reports desktop width), so they get the phone drawer. */
export function useCanUseSidebarRail(): boolean {
  const wideEnough = useMediaQuery(RAIL_QUERY);
  const finePointer = useMediaQuery(FINE_POINTER_QUERY);
  return wideEnough && finePointer;
}

/** True while the phone POS layout (one column, ticket in the top bar) applies. */
export function useIsPhoneViewport(): boolean {
  return !useMediaQuery(PHONE_FLOOR_QUERY);
}
