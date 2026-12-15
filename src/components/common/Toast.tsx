import { useCallback, useEffect, useRef, useState } from "react";
import type { FocusEvent as ReactFocusEvent, MouseEvent as ReactMouseEvent, PointerEvent as ReactPointerEvent } from "react";

const FUSE_MS = 4000;
const SLIDE_MS = 400;
const EASE_OUT = "cubic-bezier(0.23,1,0.32,1)";
const FLICK = 0.11;
const DEAD_ZONE = 3;
const RESIST_PX = 24;
const SWIPE_DISTANCE = 40;

type Sample = [number, number];

interface Drag {
  id: number;
  startY: number;
  grab: number | null;
  moved: boolean;
  hist: Sample[];
}

interface ToastProps {
  message: string;
  onClose: () => void;
}

// React Bits Swipe Toast: a downward drag follows the pointer, an upward drag
// gives less and less.
const rubberband = (over: number, dim: number, c = 0.55) =>
  (over * dim * c) / (dim + c * Math.abs(over));

function velocityOf(hist: Sample[]) {
  if (hist.length < 2) return 0;
  const [t0, y0] = hist[0];
  const [t1, y1] = hist[hist.length - 1];
  return performance.now() - t1 > 100 ? 0 : (y1 - y0) / Math.max(1, t1 - t0);
}

function reducedMotion() {
  return (
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

/**
 * One toast for a completed action. `popover="manual"` keeps it in the top
 * layer, the fuse burns it down after 4 seconds (paused while hovered, focused,
 * dragged, or hidden behind a dialog) and a downward swipe dismisses it early.
 */
export default function Toast({ message, onClose }: ToastProps) {
  const ref = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const fuseRef = useRef<HTMLElement>(null);
  const returnFocus = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  const phaseRef = useRef<"open" | "closing">("open");
  const closedRef = useRef(false);
  const fuseAnim = useRef<Animation | null>(null);
  const dragRef = useRef<Drag | null>(null);
  const closeTimer = useRef<number | undefined>(undefined);
  const yRef = useRef(0);
  const flagsRef = useRef({ hover: false, focus: false, interacting: false, hidden: false, modal: false });
  const [phase, setPhase] = useState<"open" | "closing">("open");

  useEffect(() => {
    onCloseRef.current = onClose;
  });

  const syncFuse = useCallback(() => {
    const a = fuseAnim.current;
    if (!a) return;
    const f = flagsRef.current;
    if (f.hover || f.focus || f.interacting || f.hidden || f.modal) a.pause();
    else if (a.playState === "paused") a.play();
  }, []);

  const finalize = useCallback(() => {
    if (closedRef.current) return;
    closedRef.current = true;
    window.clearTimeout(closeTimer.current);
    fuseAnim.current?.cancel();
    fuseAnim.current = null;
    const focusedInside = ref.current?.contains(document.activeElement) ?? false;
    onCloseRef.current();
    if (focusedInside) returnFocus.current?.focus();
  }, []);

  const close = useCallback(
    ({ instant = false }: { instant?: boolean } = {}) => {
      if (!ref.current || phaseRef.current !== "open") return;
      fuseAnim.current?.pause();
      phaseRef.current = "closing";
      if (instant || reducedMotion()) {
        finalize();
        return;
      }
      setPhase("closing");
      window.clearTimeout(closeTimer.current);
      closeTimer.current = window.setTimeout(finalize, SLIDE_MS * 0.7 + 60);
    },
    [finalize]
  );

  useEffect(() => {
    returnFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const el = ref.current;
    if (!el || typeof el.showPopover !== "function") return;
    try {
      el.showPopover();
    } catch {
      // Already open: StrictMode mounts effects twice.
    }
  }, []);

  useEffect(() => {
    if (phase !== "open") return;
    const fuse = fuseRef.current;
    if (!fuse || typeof fuse.animate !== "function") return;
    const a = fuse.animate(
      [{ transform: "scaleX(1)" }, { transform: "scaleX(0)" }],
      { duration: FUSE_MS, easing: "linear", fill: "forwards" }
    );
    a.onfinish = () => close();
    fuseAnim.current = a;
    syncFuse();
    return () => {
      a.onfinish = null;
      a.cancel();
      if (fuseAnim.current === a) fuseAnim.current = null;
    };
  }, [phase, message, close, syncFuse]);

  useEffect(() => {
    const onVisibility = () => {
      flagsRef.current.hidden = document.hidden;
      syncFuse();
    };
    onVisibility();
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [syncFuse]);

  useEffect(() => {
    const root = document.getElementById("root");
    if (!root) return;
    const update = () => {
      flagsRef.current.modal = root.hasAttribute("inert");
      syncFuse();
    };
    update();
    const observer = new MutationObserver(update);
    observer.observe(root, { attributes: true, attributeFilter: ["inert"] });
    return () => observer.disconnect();
  }, [syncFuse]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (document.getElementById("root")?.hasAttribute("inert")) return;
      if (phaseRef.current !== "open") return;
      e.preventDefault();
      close({ instant: true });
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [close]);

  useEffect(
    () => () => {
      window.clearTimeout(closeTimer.current);
      fuseAnim.current?.cancel();
    },
    []
  );

  const swipeOut = (dy: number) => {
    fuseAnim.current?.pause();
    phaseRef.current = "closing";
    const card = cardRef.current;
    if (!card || reducedMotion() || typeof card.animate !== "function") {
      finalize();
      return;
    }
    card.animate(
      [{ transform: `translateY(${dy}px)` }, { transform: `translateY(${dy + card.offsetHeight}px)` }],
      { duration: 300, easing: EASE_OUT, fill: "forwards" }
    );
    card
      .animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200, easing: EASE_OUT, fill: "forwards" })
      .finished.then(finalize, () => {});
  };

  const handlePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (
      e.button !== 0 ||
      phaseRef.current !== "open" ||
      dragRef.current ||
      (e.target as HTMLElement).closest("button")
    )
      return;
    const card = cardRef.current;
    if (!card) return;
    // Mid-spring-back: grab where the card is on screen, not its last drag offset.
    if (typeof card.getAnimations === "function") {
      const running = card.getAnimations();
      if (running.length) {
        yRef.current = new DOMMatrixReadOnly(getComputedStyle(card).transform).m42 || 0;
        running.forEach((a) => a.cancel());
        card.style.transform = `translateY(${yRef.current}px)`;
      }
    }
    try {
      card.setPointerCapture(e.pointerId);
    } catch {
      // Capture is best-effort; moves outside the card still track.
    }
    dragRef.current = {
      id: e.pointerId,
      startY: e.clientY,
      grab: null,
      moved: false,
      hist: [[performance.now(), yRef.current]],
    };
    flagsRef.current.interacting = true;
    syncFuse();
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    const card = cardRef.current;
    if (!drag || drag.id !== e.pointerId || !card) return;
    let grab = drag.grab;
    if (grab === null) {
      if (Math.abs(e.clientY - drag.startY) < DEAD_ZONE) return;
      grab = e.clientY - yRef.current;
      drag.grab = grab;
      card.dataset.swiping = "";
    }
    const raw = e.clientY - grab;
    const next = raw >= 0 ? raw : rubberband(raw, RESIST_PX);
    yRef.current = next;
    card.style.transform = `translateY(${next}px)`;
    drag.moved = true;
    drag.hist.push([performance.now(), next]);
    if (drag.hist.length > 4) drag.hist.shift();
  };

  const handlePointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    const card = cardRef.current;
    if (!drag || drag.id !== e.pointerId) return;
    dragRef.current = null;
    if (card) {
      delete card.dataset.swiping;
      try {
        card.releasePointerCapture(e.pointerId);
      } catch {
        // Capture was never granted.
      }
    }
    flagsRef.current.interacting = false;
    const dy = yRef.current;
    const v = velocityOf(drag.hist);
    if (dy > 0 && (v > FLICK || (dy >= SWIPE_DISTANCE && v >= 0))) {
      swipeOut(dy);
      return;
    }
    if (drag.moved && card) {
      if (reducedMotion() || typeof card.animate !== "function") {
        card.style.transform = "";
        yRef.current = 0;
      } else {
        const anim = card.animate(
          [{ transform: `translateY(${dy}px)` }, { transform: "translateY(0px)" }],
          { duration: 500, easing: "cubic-bezier(0.34,1.56,0.64,1)" }
        );
        anim.onfinish = () => {
          anim.cancel();
          card.style.transform = "";
          yRef.current = 0;
          syncFuse();
        };
      }
    }
    syncFuse();
  };

  const handlePointerEnter = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== "mouse") return;
    flagsRef.current.hover = true;
    syncFuse();
  };

  const handlePointerLeave = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== "mouse") return;
    flagsRef.current.hover = false;
    syncFuse();
  };

  const handleFocus = () => {
    flagsRef.current.focus = true;
    syncFuse();
  };

  const handleBlur = (e: ReactFocusEvent<HTMLDivElement>) => {
    if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
    flagsRef.current.focus = false;
    syncFuse();
  };

  const handleCloseClick = (e: ReactMouseEvent<HTMLButtonElement>) => {
    // Keyboard activation reports detail 0: skip the exit animation.
    close({ instant: e.detail === 0 });
  };

  return (
    <div
      ref={ref}
      {...({ popover: "manual" } as Record<string, string>)}
      role="region"
      aria-label="Notifications"
      data-phase={phase}
      onFocus={handleFocus}
      onBlur={handleBlur}
      className="toast fixed top-auto bottom-4 left-4 right-4 z-[120] m-0 w-auto overflow-visible bg-transparent p-0 sm:left-auto sm:w-96"
    >
      <div className="toast-lift">
        <div
          ref={cardRef}
          className="toast-card flex items-center gap-3 rounded-xl bg-ink px-4 py-3 text-white shadow-lg"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onPointerEnter={handlePointerEnter}
          onPointerLeave={handlePointerLeave}
        >
          <p className="min-w-0 flex-1 text-sm font-medium">{message}</p>
          <button
            type="button"
            onClick={handleCloseClick}
            className="shrink-0 rounded-md bg-white px-2.5 py-1 text-sm font-semibold text-ink transition-colors hover:bg-caramel focus:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-ink pointer-coarse:min-h-[2.75rem]"
          >
            Close
          </button>
          <i ref={fuseRef} className="toast-fuse" aria-hidden="true" />
        </div>
      </div>
    </div>
  );
}
