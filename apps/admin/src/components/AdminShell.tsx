import { adminReportTableSchema } from "@kit/api-contract";
import { type KeyboardEvent, useCallback, useEffect, useRef, useState } from "react";
import { Link, Outlet, useLocation, useNavigate, useOutletContext } from "react-router-dom";
import { useApiResource } from "../api/use-api-resource.js";
import { useAuth } from "../auth/AuthProvider.js";
import { BrandLogo } from "../brand/BrandLogo.js";
import { Find } from "./Find.js";
import { PLACE_GROUPS, PLACES, placeFor } from "./places.js";
import { ToastProvider } from "./Toast.js";

export type AdminChromeContext = {
  /** Where the page's HeaderSearch goes. */
  searchSlot: HTMLElement | null;
  /** The path with the view it last had in this shell: its table, page, search and filters. */
  lastView: (path: string) => string;
  /** Open reports, or null while unknown. */
  openReports: number | null;
  /** Reads the open count again after a page closed a report. */
  reportsChanged: () => void;
};

/** "2 open reports", or null when there are none to show. */
export function openReportsPhrase(count: number | null): string | null {
  if (!count) {
    return null;
  }
  return count === 1 ? "1 open report" : `${count} open reports`;
}

export function useAdminChrome(): AdminChromeContext {
  return useOutletContext<AdminChromeContext>();
}

function operatorMonogram(email: string): string {
  const local = email.split("@")[0] ?? "?";
  const parts = local.split(/[._-]+/).filter(Boolean);
  if (parts.length >= 2) {
    const first = parts[0]?.[0];
    const second = parts[1]?.[0];
    if (first && second) {
      return `${first}${second}`.toUpperCase();
    }
  }
  return local.slice(0, 2).toUpperCase() || "?";
}

/**
 * The Admin 2.0 shell (docs/design-system.md, Revision 2026-12-04; ticket 41): a left rail with every
 * place in its group, the open-report count beside Reports, the signed-in Staff member at the bottom,
 * and a top bar. Below 900 px the rail is a drawer.
 */
export function AdminShell() {
  const { logout, user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const accountRef = useRef<HTMLDivElement>(null);
  const [accountOpen, setAccountOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [searchSlot, setSearchSlot] = useState<HTMLElement | null>(null);
  const views = useRef(new Map<string, string>());
  const [reportRevision, setReportRevision] = useState(0);
  const openReportList = useApiResource(
    "/admin/reports?status=open&limit=1&offset=0",
    adminReportTableSchema,
    { failure: "Failed to count open reports", revision: reportRevision },
  );
  const openReports = openReportList.data?.total ?? null;
  const openReportsLabel = openReportsPhrase(openReports);
  const reportsChanged = useCallback(() => setReportRevision((value) => value + 1), []);
  const currentPlace = placeFor(location.pathname);

  useEffect(() => {
    views.current.set(location.pathname, location.search);
  }, [location.pathname, location.search]);

  const lastView = useCallback((path: string) => `${path}${views.current.get(path) ?? ""}`, []);

  // A new page closes the drawer and the account menu.
  useEffect(() => {
    if (location.pathname) {
      setDrawerOpen(false);
      setAccountOpen(false);
    }
  }, [location.pathname]);

  useEffect(() => {
    if (!accountOpen && !drawerOpen) {
      return;
    }

    function onPointerDown(event: PointerEvent) {
      const target = event.target;
      if (accountRef.current && target instanceof Node && !accountRef.current.contains(target)) {
        setAccountOpen(false);
      }
    }

    function onKeyDown(event: globalThis.KeyboardEvent) {
      if (event.key === "Escape") {
        setAccountOpen(false);
        setDrawerOpen(false);
      }
    }

    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [accountOpen, drawerOpen]);

  function handleMenuKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") {
      return;
    }
    const items = [...event.currentTarget.querySelectorAll<HTMLElement>('[role="menuitem"]')];
    const active = document.activeElement;
    const index = active instanceof HTMLElement ? items.indexOf(active) : -1;
    if (items.length === 0) {
      return;
    }
    event.preventDefault();
    const delta = event.key === "ArrowDown" ? 1 : -1;
    const nextIndex = index === -1 ? 0 : (index + delta + items.length) % items.length;
    items[nextIndex]?.focus();
  }

  const operatorEmail = user?.email ?? "Account";

  return (
    <ToastProvider>
      <div className="app-shell" data-drawer={drawerOpen ? "open" : "closed"}>
        <nav id="admin-rail" className="app-rail" aria-label="Admin places">
          <div className="rail-brand">
            <BrandLogo variant="lockup" />
          </div>
          <div className="rail-places">
            {PLACE_GROUPS.map((group) => (
              <section key={group} className="rail-group" aria-labelledby={`rail-group-${group}`}>
                <h2 id={`rail-group-${group}`} className="rail-group-label">
                  {group}
                </h2>
                <ul className="rail-list">
                  {PLACES.filter((place) => place.group === group).map((place) => {
                    const counted = place.path === "/reports" && openReports ? openReports : null;
                    return (
                      <li key={place.path}>
                        <Link
                          to={lastView(place.path)}
                          className="rail-link"
                          data-place={place.label}
                          aria-current={currentPlace === place ? "page" : undefined}
                          aria-label={
                            counted && openReportsLabel
                              ? `${place.label}, ${openReportsLabel}`
                              : undefined
                          }
                        >
                          <span className="rail-link-label">{place.label}</span>
                          {counted ? (
                            <span className="rail-count" aria-hidden="true">
                              {counted}
                            </span>
                          ) : null}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </div>
          <div className="rail-account" ref={accountRef}>
            {accountOpen ? (
              <div
                className="header-menu-list rail-account-menu"
                role="menu"
                aria-label="Account"
                onKeyDown={handleMenuKeyDown}
              >
                <button
                  type="button"
                  role="menuitem"
                  className="header-menu-item"
                  onClick={() => {
                    setAccountOpen(false);
                    navigate("/account");
                  }}
                >
                  Account
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="header-menu-item"
                  onClick={() => {
                    setAccountOpen(false);
                    logout();
                  }}
                >
                  Sign out
                </button>
              </div>
            ) : null}
            <button
              type="button"
              className="rail-account-button"
              aria-label="Account menu"
              aria-haspopup="menu"
              aria-expanded={accountOpen}
              onClick={() => setAccountOpen((open) => !open)}
            >
              <span className="profile-avatar" aria-hidden="true">
                {operatorMonogram(operatorEmail)}
              </span>
              <span className="rail-account-email">{operatorEmail}</span>
              <ChevronIcon />
            </button>
          </div>
        </nav>

        {drawerOpen ? (
          <button
            type="button"
            className="rail-scrim"
            aria-label="Close places"
            tabIndex={-1}
            onClick={() => setDrawerOpen(false)}
          />
        ) : null}

        <div className="app-body">
          <header className="app-topbar">
            <button
              type="button"
              className="icon-btn rail-toggle"
              aria-label="Open places"
              aria-controls="admin-rail"
              aria-expanded={drawerOpen}
              onClick={() => setDrawerOpen((open) => !open)}
            >
              <MenuIcon />
            </button>
            <Find lastView={lastView} />
            {/* A page's own search sits here until the data table carries it (ticket 43). */}
            <div className="topbar-search" ref={setSearchSlot} />
          </header>

          <main className="app-main">
            <Outlet
              context={
                { searchSlot, lastView, openReports, reportsChanged } satisfies AdminChromeContext
              }
            />
          </main>
        </div>
      </div>
    </ToastProvider>
  );
}

function MenuIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
      <path
        d="M2.5 4h11M2.5 8h11M2.5 12h11"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

function ChevronIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true" focusable="false">
      <path
        d="M2.5 4.5L6 8l3.5-3.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
