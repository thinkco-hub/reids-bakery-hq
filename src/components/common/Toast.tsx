import { useEffect, useRef } from "react";

interface ToastProps {
  message: string;
  onClose: () => void;
}

/**
 * One persistent toast for a completed action. `popover="manual"` keeps it in
 * the top layer until the user closes it, and a browser without the Popover
 * API shows the same fixed card.
 */
export default function Toast({ message, onClose }: ToastProps) {
  const ref = useRef<HTMLDivElement>(null);
  const returnFocus = useRef<HTMLElement | null>(null);

  useEffect(() => {
    returnFocus.current = document.activeElement as HTMLElement | null;
    const el = ref.current;
    if (!el || typeof el.showPopover !== "function") return;
    try {
      el.showPopover();
    } catch {
      // Already open: the message changed while the toast was visible.
    }
  }, [message]);

  const handleClose = () => {
    const focused = document.activeElement;
    const inside = ref.current?.contains(focused) ?? false;
    onClose();
    if (inside) returnFocus.current?.focus();
  };

  return (
    <div
      ref={ref}
      {...({ popover: "manual" } as Record<string, string>)}
      role="region"
      aria-label="Notifications"
      className="fixed top-auto bottom-4 left-4 right-4 m-0 w-auto z-[120] rounded-xl border border-green-200 bg-green-50 px-4 py-3 shadow-lg animate-fadeIn sm:left-auto sm:w-96"
    >
      <div className="flex items-start gap-3">
        <p className="min-w-0 flex-1 text-sm font-medium text-green-700">{message}</p>
        <button
          type="button"
          onClick={handleClose}
          className="shrink-0 rounded-md px-2 py-1 text-sm font-semibold text-green-700 transition-colors hover:bg-green-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-strong pointer-coarse:min-h-[2.75rem]"
        >
          Close
        </button>
      </div>
    </div>
  );
}
