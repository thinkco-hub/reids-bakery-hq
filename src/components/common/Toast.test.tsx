import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import Toast from "./Toast";
import { setReducedMotion } from "../../test/media";

afterEach(() => setReducedMotion(false));

// jsdom applies the [popover] UA rule (display: none) but has no showPopover(),
// so the region and its button are only reachable with hidden: true, and the
// hidden element gets no computed accessible name.
const region = () => screen.getByRole("region", { hidden: true });
const closeButton = () => screen.getByRole("button", { hidden: true });

describe("Toast", () => {
  it("shows the message in the Notifications region and animates Close out", async () => {
    const onClose = vi.fn();
    render(<Toast message="Order #1048 updated." onClose={onClose} />);

    expect(region()).toHaveAttribute("aria-label", "Notifications");
    expect(region()).toHaveTextContent("Order #1048 updated.");

    fireEvent.click(closeButton(), { detail: 1 });
    expect(region()).toHaveAttribute("data-phase", "closing");
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
  });

  it("closes at once when Escape is pressed", () => {
    const onClose = vi.fn();
    render(<Toast message="Saved." onClose={onClose} />);

    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("closes at once on a pointer Close when motion is reduced", () => {
    setReducedMotion(true);
    const onClose = vi.fn();
    render(<Toast message="Saved." onClose={onClose} />);

    fireEvent.click(closeButton(), { detail: 1 });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("dismisses on a fast downward drag", () => {
    let now = 0;
    const spy = vi.spyOn(performance, "now").mockImplementation(() => now);
    const onClose = vi.fn();
    render(<Toast message="Restocked Pandesal by 10." onClose={onClose} />);
    const card = screen.getByText("Restocked Pandesal by 10.").closest(".toast-card")!;

    fireEvent.pointerDown(card, { pointerId: 1, button: 0, clientY: 100 });
    now = 50;
    fireEvent.pointerMove(card, { pointerId: 1, clientY: 104 });
    now = 60;
    fireEvent.pointerMove(card, { pointerId: 1, clientY: 180 });
    now = 70;
    fireEvent.pointerUp(card, { pointerId: 1, clientY: 180 });

    expect(onClose).toHaveBeenCalledTimes(1);
    spy.mockRestore();
  });

  it("springs back and stays open below the drag threshold", () => {
    let now = 0;
    const spy = vi.spyOn(performance, "now").mockImplementation(() => now);
    const onClose = vi.fn();
    render(<Toast message="Saved." onClose={onClose} />);
    const card = screen.getByText("Saved.").closest(".toast-card") as HTMLElement;

    fireEvent.pointerDown(card, { pointerId: 1, button: 0, clientY: 100 });
    now = 50;
    fireEvent.pointerMove(card, { pointerId: 1, clientY: 104 });
    now = 500;
    fireEvent.pointerMove(card, { pointerId: 1, clientY: 120 });
    now = 520;
    fireEvent.pointerUp(card, { pointerId: 1, clientY: 120 });

    expect(onClose).not.toHaveBeenCalled();
    expect(card.style.transform).toBe("");
    spy.mockRestore();
  });

  it("burns a 4 second fuse that pauses behind a dialog and closes on timeout", async () => {
    let fuse: FakeAnimation | null = null;
    const animate = vi.fn((_keyframes: unknown, options: unknown) => {
      fuse = {
        onfinish: null,
        playState: "running",
        pause: vi.fn(() => {
          if (fuse) fuse.playState = "paused";
        }),
        play: vi.fn(() => {
          if (fuse) fuse.playState = "running";
        }),
        cancel: vi.fn(),
      };
      return Object.assign(fuse, { options });
    });
    Object.defineProperty(Element.prototype, "animate", { configurable: true, value: animate });

    const root = document.createElement("div");
    root.id = "root";
    document.body.appendChild(root);
    try {
      const onClose = vi.fn();
      render(<Toast message="Saved." onClose={onClose} />, { container: root });

      expect(animate).toHaveBeenCalledTimes(1);
      expect(animate.mock.calls[0][0]).toEqual([{ transform: "scaleX(1)" }, { transform: "scaleX(0)" }]);
      expect(animate.mock.calls[0][1]).toMatchObject({ duration: 4000, easing: "linear", fill: "forwards" });

      root.setAttribute("inert", "");
      await waitFor(() => expect(fuse!.pause).toHaveBeenCalled());
      expect(fuse!.playState).toBe("paused");

      root.removeAttribute("inert");
      await waitFor(() => expect(fuse!.play).toHaveBeenCalled());
      expect(fuse!.playState).toBe("running");

      setReducedMotion(true);
      fuse!.onfinish?.();
      expect(onClose).toHaveBeenCalledTimes(1);
    } finally {
      delete (Element.prototype as { animate?: unknown }).animate;
      root.remove();
    }
  });
});

interface FakeAnimation {
  onfinish: (() => void) | null;
  playState: "running" | "paused";
  pause: ReturnType<typeof vi.fn>;
  play: ReturnType<typeof vi.fn>;
  cancel: ReturnType<typeof vi.fn>;
}
