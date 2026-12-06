import {
  ADMIN_FIND_GROUP_SIZE,
  ADMIN_FIND_MIN_LENGTH,
  type AdminFindCollector,
  type AdminFindJersey,
  type AdminFindKit,
  type AdminFindPlayer,
  type AdminFindReport,
  type AdminFindResult,
  type AdminFindTeam,
  adminFindResultSchema,
} from "@kit/api-contract";
import { type KeyboardEvent, type ReactNode, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import { useApiResource } from "../api/use-api-resource.js";
import { useAuth } from "../auth/AuthProvider.js";
import { formatReportStatus } from "../pages/report-labels.js";
import { AuthenticatedImage } from "./AuthenticatedImage.js";
import { CatalogMark } from "./CatalogMark.js";
import { CountryName, Flag } from "./Flag.js";
import { PLACES, type Place } from "./places.js";

/** How long Find waits for typing to pause before it asks the API. */
export const FIND_PAUSE_MS = 150;

/** One line in Find: its identity cell and the page it opens, or none. */
type FindResult = { key: string; path: string | null; identity: ReactNode };

type FindGroup = { label: string; results: FindResult[] };

/** Places whose name holds the term, in the rail's order, at most a group's worth. */
export function matchPlaces(term: string): Place[] {
  const needle = term.trim().toLowerCase();
  if (!needle) {
    return [];
  }
  return PLACES.filter((place) => place.label.toLowerCase().includes(needle)).slice(
    0,
    ADMIN_FIND_GROUP_SIZE,
  );
}

function Identity({
  slot,
  primary,
  meta,
  trailing,
}: {
  slot: ReactNode;
  primary: ReactNode;
  meta: ReactNode;
  trailing?: ReactNode;
}) {
  return (
    <span className="identity-cell find-identity">
      {slot}
      <span className="find-identity-text">
        <span className="find-primary">{primary}</span>
        <span className="find-meta">{meta}</span>
      </span>
      {trailing}
    </span>
  );
}

function Initials({ text, staff = false }: { text: string; staff?: boolean }) {
  return (
    <span
      className={staff ? "avatar-initials avatar-initials--staff" : "avatar-initials"}
      aria-hidden="true"
    >
      {text.slice(0, 2).toUpperCase() || "?"}
    </span>
  );
}

/** The 36 × 48 photo of the jersey identity cell; an empty slot when there is no photo. */
function Photo({ path, token }: { path: string | undefined; token: string | null }) {
  return (
    <span className="find-photo" aria-hidden="true">
      {path && token ? (
        <AuthenticatedImage path={path} token={token} className="find-photo-img" />
      ) : null}
    </span>
  );
}

function Country({ label, code }: { label: string | undefined; code: string | undefined }) {
  return label || code ? (
    <CountryName code={code ?? null} name={label ?? code ?? ""} />
  ) : (
    "No country"
  );
}

function teamPath(team: AdminFindTeam): string | null {
  // A national team has no record page yet.
  return team.entityType === "club" ? `/stamdata/clubs/${team.id}` : null;
}

/** The groups for a term, in the lock's order; a group with nothing in it is left out. */
function groupsFor(
  places: Place[],
  records: AdminFindResult | null,
  token: string | null,
  lastView: (path: string) => string,
): FindGroup[] {
  const groups: FindGroup[] = [
    {
      label: "Places",
      results: places.map((place) => ({
        key: `place:${place.path}`,
        path: lastView(place.path),
        identity: <Identity slot={null} primary={place.label} meta={place.group} />,
      })),
    },
  ];
  if (records) {
    groups.push(
      {
        label: "Collectors",
        results: records.collectors.map((row: AdminFindCollector) => ({
          key: `collector:${row.id}`,
          path: `/collectors/${row.id}`,
          identity: (
            <Identity
              slot={<Initials text={row.handle} staff={row.role === "admin"} />}
              primary={row.handle}
              meta={row.email}
            />
          ),
        })),
      },
      {
        label: "Jerseys",
        results: records.jerseys.map((row: AdminFindJersey) => ({
          key: `jersey:${row.id}`,
          path: `/collectors/${row.userId}/jerseys/${row.id}`,
          identity: (
            <Identity
              slot={<Photo path={row.photoPath} token={token} />}
              primary={row.sideLabel || "—"}
              meta={<span className="find-mono">{`${row.seasonLabel} · ${row.type}`}</span>}
            />
          ),
        })),
      },
      {
        label: "Reports",
        results: records.reports.map((row: AdminFindReport) => ({
          key: `report:${row.id}`,
          path: `/collectors/reports/${row.id}`,
          identity: (
            <Identity
              slot={
                row.photoPath ? (
                  <Photo path={row.photoPath} token={token} />
                ) : (
                  <Initials text={row.reported.handle ?? ""} />
                )
              }
              primary={row.reported.handle ? `@${row.reported.handle}` : "Deleted collector"}
              meta={row.reason ?? "No reason given"}
              trailing={<span className="status-pill">{formatReportStatus(row.status)}</span>}
            />
          ),
        })),
      },
      {
        label: "Teams",
        results: records.teams.map((row: AdminFindTeam) => {
          const path = teamPath(row);
          return {
            key: `team:${row.id}`,
            path,
            identity: (
              <Identity
                slot={
                  row.entityType === "national_team" && !row.markPath && row.countryCode ? (
                    <Flag code={row.countryCode} size="mark" />
                  ) : (
                    <CatalogMark markPath={row.markPath} monogram={row.monogram} token={token} />
                  )
                }
                primary={row.label}
                meta={<Country label={row.countryLabel} code={row.countryCode} />}
                trailing={path ? null : <span className="find-hint">No record page yet</span>}
              />
            ),
          };
        }),
      },
      {
        label: "Kits",
        results: records.kits.map((row: AdminFindKit) => ({
          key: `kit:${row.id}`,
          path: `/stamdata/kits/${row.id}`,
          identity: (
            <Identity
              slot={<Photo path={row.photoPath} token={token} />}
              primary={row.sideLabel || "—"}
              meta={
                <span className="find-mono">
                  {`${row.seasonLabel} · ${row.type}${row.variant ? ` ${row.variant}` : ""}`}
                </span>
              }
            />
          ),
        })),
      },
      {
        label: "Players",
        results: records.players.map((row: AdminFindPlayer) => ({
          key: `player:${row.id}`,
          path: `/stamdata/players/${row.id}`,
          identity: (
            <Identity
              slot={<CatalogMark markPath={row.photoPath} monogram={row.monogram} token={token} />}
              primary={row.label}
              meta={<Country label={row.countryLabel} code={row.countryCode} />}
            />
          ),
        })),
      },
    );
  }
  return groups.filter((group) => group.results.length > 0);
}

/** The term once typing has paused for `FIND_PAUSE_MS`. */
function usePaused(value: string): string {
  const [paused, setPaused] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setPaused(value), FIND_PAUSE_MS);
    return () => clearTimeout(timer);
  }, [value]);
  return paused;
}

function FindPalette({
  onClose,
  lastView,
}: {
  onClose: () => void;
  lastView: (path: string) => string;
}) {
  const navigate = useNavigate();
  const { token } = useAuth();
  const listId = useId();
  const [term, setTerm] = useState("");
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const trimmed = term.trim();
  const asked = usePaused(trimmed);
  const askable = asked.length >= ADMIN_FIND_MIN_LENGTH;
  const records = useApiResource(
    askable ? `/admin/find?${new URLSearchParams({ q: asked })}` : null,
    adminFindResultSchema,
    { failure: "Find could not read the records" },
  );
  // Records belong to the term on screen; while a newer term waits, only places show.
  const current = asked === trimmed;
  const shownRecords = current ? records.data : null;
  const groups = groupsFor(matchPlaces(trimmed), shownRecords, token, lastView);
  const openable = groups.flatMap((group) => group.results).filter((result) => result.path);
  const active = openable.find((result) => result.key === activeKey) ?? openable[0] ?? null;
  const answered = !askable || shownRecords !== null;
  const failed = current ? records.error : null;
  const nothing = trimmed.length > 0 && current && answered && groups.length === 0;

  const optionId = (key: string) => `${listId}-${key}`;
  const activeId = active ? optionId(active.key) : null;

  // The active result stays in view as the arrows move past the palette's edge.
  useEffect(() => {
    if (activeId) {
      document.getElementById(activeId)?.scrollIntoView?.({ block: "nearest" });
    }
  }, [activeId]);

  function open(result: FindResult) {
    if (!result.path) {
      return;
    }
    onClose();
    navigate(result.path);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const index = active ? openable.indexOf(active) : -1;
      const next =
        event.key === "ArrowDown"
          ? Math.min(index + 1, openable.length - 1)
          : Math.max(index - 1, 0);
      setActiveKey(openable[next]?.key ?? null);
      return;
    }
    if (event.key === "Enter") {
      event.preventDefault();
      if (active) {
        open(active);
      }
      return;
    }
    if (event.key === "Escape") {
      event.preventDefault();
      onClose();
    }
  }

  return createPortal(
    <>
      <div className="find-scrim" aria-hidden="true" onClick={onClose} />
      <div className="find-palette" role="dialog" aria-modal="true" aria-label="Find">
        <input
          className="find-input"
          role="combobox"
          aria-expanded={groups.length > 0}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={activeId ?? undefined}
          aria-label="Find"
          placeholder="Find places, Collectors, jerseys, reports, teams, kits or players"
          // biome-ignore lint/a11y/noAutofocus: the palette exists to be typed in.
          autoFocus
          value={term}
          onChange={(event) => {
            setTerm(event.target.value);
            setActiveKey(null);
          }}
          onKeyDown={handleKeyDown}
        />
        <div className="find-results" id={listId} role="listbox" aria-label="Results">
          {groups.map((group) => (
            // biome-ignore lint/a11y/useSemanticElements: a group of options in a listbox is role group, not a fieldset.
            <div
              key={group.label}
              className="find-group"
              role="group"
              aria-labelledby={optionId(`group-${group.label}`)}
            >
              <div className="find-group-label" id={optionId(`group-${group.label}`)}>
                {group.label}
              </div>
              {group.results.map((result) => (
                <div
                  key={result.key}
                  id={optionId(result.key)}
                  className="find-option"
                  role="option"
                  tabIndex={-1}
                  aria-selected={result === active}
                  aria-disabled={result.path ? undefined : true}
                  onClick={() => open(result)}
                  // The combobox input holds the keys.
                  onKeyDown={() => undefined}
                >
                  {result.identity}
                </div>
              ))}
            </div>
          ))}
        </div>
        {failed ? <p className="find-error">{failed}</p> : null}
        {nothing ? <p className="find-empty">{`Nothing found for “${trimmed}”`}</p> : null}
      </div>
    </>,
    document.body,
  );
}

/**
 * Find (docs/design-system.md, Admin 2.0 · 4 and 5; ticket 51): the field in the top bar, and the
 * command palette it and `⌘K` open. Places match by name here; records come from `/admin/find`.
 */
export function Find({ lastView }: { lastView: (path: string) => string }) {
  const [open, setOpen] = useState(false);
  const fieldRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    function onKeyDown(event: globalThis.KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen((value) => !value);
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);

  function close() {
    setOpen(false);
    fieldRef.current?.focus();
  }

  return (
    <>
      <button
        ref={fieldRef}
        type="button"
        className="find-field"
        aria-haspopup="dialog"
        aria-keyshortcuts="Meta+K Control+K"
        onClick={() => setOpen(true)}
      >
        <SearchIcon />
        <span className="find-field-label">Find</span>
        <kbd className="find-field-key">⌘K</kbd>
      </button>
      {open ? <FindPalette onClose={close} lastView={lastView} /> : null}
    </>
  );
}

function SearchIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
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
