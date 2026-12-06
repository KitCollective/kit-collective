import { type ReactNode, useEffect, useRef } from "react";

/** A value a confirmation changes, shown as now → after. */
export type SheetChange = { label: string; now: string; after: string };

type SheetProps = {
  open: boolean;
  /** The question the Sheet asks ("Hide this jersey?"). */
  title: string;
  /** One paragraph of consequence: what happens and to whom. */
  description: string;
  /** Now → after, when the action changes a value. */
  changes?: readonly SheetChange[];
  confirmLabel: string;
  onClose: () => void;
  onConfirm: () => void;
  confirming?: boolean;
  /** The confirm button is off, e.g. while a required field is empty. */
  confirmDisabled?: boolean;
  /** The weight of the confirm button; most confirmations take something away. */
  confirmTone?: "destructive" | "primary";
  children?: ReactNode;
};

const FOCUSABLE_SELECTOR =
  'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])';

/**
 * The Admin 2.0 Sheet (docs/design-system.md, Revision 2026-12-04; ticket 42): from the right, a
 * question, its consequence, now and after, the fields, and a confirm named after the action.
 * ⌘↵ or Ctrl+↵ confirms; while it works the confirm keeps its name and width and refuses a second
 * press.
 */
export function Sheet({
  open,
  title,
  description,
  changes,
  confirmLabel,
  onClose,
  onConfirm,
  confirming = false,
  confirmDisabled = false,
  confirmTone = "destructive",
  children,
}: SheetProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  const confirmRef = useRef({ onConfirm, ready: !confirming && !confirmDisabled });

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    confirmRef.current = { onConfirm, ready: !confirming && !confirmDisabled };
  }, [onConfirm, confirming, confirmDisabled]);

  useEffect(() => {
    if (!open) {
      return;
    }

    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onCloseRef.current();
        return;
      }

      if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
        event.preventDefault();
        if (confirmRef.current.ready) {
          confirmRef.current.onConfirm();
        }
        return;
      }

      if (event.key !== "Tab") {
        return;
      }

      const panel = panelRef.current;
      if (!panel) {
        return;
      }

      const focusable = [...panel.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)].filter(
        (element) => !element.hasAttribute("disabled"),
      );
      if (focusable.length === 0) {
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;

      if (!panel.contains(active)) {
        event.preventDefault();
        first?.focus();
        return;
      }

      if (event.shiftKey && active === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first?.focus();
      }
    }

    const panel = panelRef.current;
    const firstFocusable = panel?.querySelector<HTMLElement>(FOCUSABLE_SELECTOR);
    firstFocusable?.focus();

    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      previousFocusRef.current?.focus();
    };
  }, [open]);

  if (!open) {
    return null;
  }

  return (
    <div className="sheet-layer">
      <button
        type="button"
        className="sheet-backdrop"
        aria-label="Close confirmation"
        onClick={onClose}
      />
      <div
        ref={panelRef}
        className="sheet-panel"
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <h2>{title}</h2>
        <p className="type-body">{description}</p>
        {changes && changes.length > 0 ? (
          <table className="sheet-changes">
            <thead>
              <tr>
                <th scope="col">
                  <span className="sr-only">Value</span>
                </th>
                <th scope="col">Now</th>
                <th scope="col">After</th>
              </tr>
            </thead>
            <tbody>
              {changes.map((change) => (
                <tr key={change.label}>
                  <th scope="row">{change.label}</th>
                  <td className="type-mono">{change.now}</td>
                  <td className="type-mono">{change.after}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : null}
        {children}
        <div className="toolbar">
          <button
            type="button"
            className="btn btn-tertiary"
            onClick={onClose}
            disabled={confirming}
          >
            Cancel
          </button>
          <button
            type="button"
            className={`btn btn-${confirmTone} btn-primary--auto`}
            onClick={onConfirm}
            disabled={confirming || confirmDisabled}
            aria-busy={confirming}
          >
            <span className="btn-label">{confirmLabel}</span>
            {confirming ? <span className="btn-spinner" aria-hidden="true" /> : null}
          </button>
          <kbd className="sheet-shortcut" title="Confirm with ⌘↵ or Ctrl+↵">
            ⌘↵
          </kbd>
        </div>
      </div>
    </div>
  );
}
