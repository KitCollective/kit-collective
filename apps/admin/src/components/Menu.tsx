import { type KeyboardEvent, useEffect, useRef, useState } from "react";

export type MenuItem = {
  label: string;
  onSelect: () => void;
  /** Takes something away; shown last, below a divider, in danger. */
  destructive?: boolean;
  /** Why Staff may not use it; the item stays visible, disabled, with this as its hint. */
  disabledReason?: string;
};

/**
 * The Admin 2.0 Menu (docs/design-system.md, Revision 2026-12-04; ticket 43): the actions on one
 * thing. Opens from its trigger; the arrow keys move; Esc closes back to the trigger. Destructive
 * items come last below a divider; one Staff may not use stays, disabled, with the reason.
 */
export function Menu({ label, items }: { label: string; items: readonly MenuItem[] }) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const safe = items.filter((item) => !item.destructive);
  const destructive = items.filter((item) => item.destructive);

  useEffect(() => {
    if (!open) {
      return;
    }
    listRef.current
      ?.querySelector<HTMLElement>('[role="menuitem"]:not([aria-disabled="true"])')
      ?.focus();
    function onPointerDown(event: PointerEvent) {
      const target = event.target;
      if (wrapRef.current && target instanceof Node && !wrapRef.current.contains(target)) {
        setOpen(false);
      }
    }
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  function close() {
    setOpen(false);
    triggerRef.current?.focus();
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      close();
      return;
    }
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") {
      return;
    }
    event.preventDefault();
    const entries = [...event.currentTarget.querySelectorAll<HTMLElement>('[role="menuitem"]')];
    const index = entries.findIndex((entry) => entry === document.activeElement);
    const step = event.key === "ArrowDown" ? 1 : -1;
    entries[(index + step + entries.length) % entries.length]?.focus();
  }

  function entry(item: MenuItem) {
    const unavailable = item.disabledReason !== undefined;
    return (
      <button
        key={item.label}
        type="button"
        role="menuitem"
        className={item.destructive ? "menu-item menu-item--danger" : "menu-item"}
        aria-disabled={unavailable}
        title={item.disabledReason}
        onClick={() => {
          if (unavailable) {
            return;
          }
          setOpen(false);
          item.onSelect();
        }}
      >
        <span>{item.label}</span>
        {unavailable ? <span className="menu-item-hint">{item.disabledReason}</span> : null}
      </button>
    );
  }

  return (
    <div className="menu" ref={wrapRef}>
      <button
        ref={triggerRef}
        type="button"
        className="icon-btn menu-trigger"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={(event) => {
          // The row behind the trigger opens on a click; the menu's does not.
          event.stopPropagation();
          setOpen((current) => !current);
        }}
      >
        <span aria-hidden="true">⋯</span>
      </button>
      {open ? (
        <div
          ref={listRef}
          className="menu-list"
          role="menu"
          aria-label={label}
          tabIndex={-1}
          onKeyDown={onKeyDown}
          onClick={(event) => event.stopPropagation()}
        >
          {safe.map(entry)}
          {safe.length > 0 && destructive.length > 0 ? <hr className="menu-divider" /> : null}
          {destructive.map(entry)}
        </div>
      ) : null}
    </div>
  );
}
