import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useAdminChrome } from "./AdminShell.js";

const SEARCH_PAUSE_MS = 300;

/**
 * The header search of the table on screen. A page that cannot search renders none. Give it a
 * `key` per table: text typed for one table is never sent to the next.
 */
export function HeaderSearch({
  label,
  value,
  onSearch,
}: {
  label: string;
  value: string;
  onSearch: (value: string) => void;
}) {
  const { searchSlot } = useAdminChrome();
  const [search, setSearch] = useState(value);
  const sent = useRef(value);
  const send = useRef(onSearch);
  send.current = onSearch;

  useEffect(() => {
    // Changed from outside, by Back or Clear filters.
    if (value !== sent.current) {
      sent.current = value;
      setSearch(value);
    }
  }, [value]);

  useEffect(() => {
    const next = search.trim();
    if (next === sent.current) {
      return;
    }
    const timer = setTimeout(() => {
      sent.current = next;
      send.current(next);
    }, SEARCH_PAUSE_MS);
    return () => clearTimeout(timer);
  }, [search]);

  if (!searchSlot) {
    return null;
  }
  return createPortal(
    <label className="header-search">
      <span className="header-search-icon" aria-hidden="true">
        <SearchIcon />
      </span>
      <input
        className="search-field"
        type="search"
        placeholder={label}
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        aria-label={label}
      />
    </label>,
    searchSlot,
  );
}

function SearchIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
      <circle cx="7" cy="7" r="4.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <path
        d="M10.5 10.5L14 14"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}
