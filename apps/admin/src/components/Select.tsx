import { type KeyboardEvent, useEffect, useRef, useState } from "react";

export type SelectOption<T extends string> = { value: T; label: string };

/**
 * The Admin 2.0 Select (docs/design-system.md, Revision 2026-12-04; ticket 42): one choice from a
 * closed list in a form. A labelled trigger opens a list as wide as the field with radio marks;
 * the arrow keys move, Enter picks, Esc closes back to the trigger. It replaces every native select element.
 */
export function Select<T extends string>({
  id,
  label,
  value,
  options,
  onChange,
  placeholder = "Choose",
  disabled = false,
}: {
  id: string;
  label: string;
  value: T | null;
  options: readonly SelectOption<T>[];
  onChange: (value: T) => void;
  placeholder?: string;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const fieldRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const chosen = options.find((option) => option.value === value);

  useEffect(() => {
    if (!open) {
      return;
    }
    listRef.current?.focus();
    function onPointerDown(event: PointerEvent) {
      const target = event.target;
      if (fieldRef.current && target instanceof Node && !fieldRef.current.contains(target)) {
        setOpen(false);
      }
    }
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  function openList() {
    const index = options.findIndex((option) => option.value === value);
    setActive(index === -1 ? 0 : index);
    setOpen(true);
  }

  function pick(option: SelectOption<T>) {
    onChange(option.value);
    setOpen(false);
    triggerRef.current?.focus();
  }

  function onListKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      setActive((index) => (index + step + options.length) % options.length);
    } else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      const option = options[active];
      if (option) {
        pick(option);
      }
    } else if (event.key === "Escape") {
      // Closes the list, not the Sheet around it.
      event.preventDefault();
      event.stopPropagation();
      event.nativeEvent.stopImmediatePropagation();
      setOpen(false);
      triggerRef.current?.focus();
    }
  }

  return (
    <div className="field select-field" ref={fieldRef}>
      <label htmlFor={id}>{label}</label>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        className="select-trigger"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={`${id}-list`}
        disabled={disabled}
        onClick={() => (open ? setOpen(false) : openList())}
      >
        <span className={chosen ? undefined : "select-placeholder"}>
          {chosen?.label ?? placeholder}
        </span>
      </button>
      {open ? (
        <div
          ref={listRef}
          id={`${id}-list`}
          className="select-list"
          role="listbox"
          aria-labelledby={id}
          aria-activedescendant={`${id}-option-${active}`}
          tabIndex={-1}
          onKeyDown={onListKeyDown}
        >
          {options.map((option, index) => (
            <div
              key={option.value}
              id={`${id}-option-${index}`}
              role="option"
              tabIndex={-1}
              aria-selected={option.value === value}
              className={index === active ? "select-option select-option--active" : "select-option"}
              onPointerEnter={() => setActive(index)}
              onClick={() => pick(option)}
              onKeyDown={() => undefined}
            >
              {option.label}
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}
