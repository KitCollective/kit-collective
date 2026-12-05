import {
  type AdminClubDrill,
  type AdminClubSeasonDrill,
  type AdminKitFetchRun,
  adminClubDrillSchema,
  adminClubSeasonDrillSchema,
} from "@kit/api-contract";
import { Fragment, type KeyboardEvent, useEffect, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { apiFetch } from "../api/client.js";
import { useAuth } from "../auth/AuthProvider.js";
import { AuthenticatedImage } from "../components/AuthenticatedImage.js";
import { prefetchAuthenticatedBlobs } from "../components/authenticated-image-cache.js";
import { CatalogMark } from "../components/CatalogMark.js";
import { oneOf } from "../components/list-address.js";
import { type RecordDetail, RecordPage } from "../components/RecordPage.js";
import { formatAuthDateTime } from "./auth-event-labels.js";
import { ClubAliases } from "./ClubAliases.js";
import { groupSquadPlayers } from "./club-drill-squad.js";
import { peekClubSeasonDrill, putClubSeasonDrill } from "./club-season-cache.js";
import {
  isClubSeasonExpandPending,
  isClubSeasonReadyToExpand,
  resolveSeasonIdForClub,
} from "./club-season-expand.js";
import { useKitFetchRun } from "./use-kit-fetch-run.js";

type ClubTab = "players" | "jerseys" | "honours";

const CLUB_TABS: ClubTab[] = ["players", "jerseys", "honours"];

function clubKindLabel(kind: AdminClubDrill["kind"]): string {
  switch (kind) {
    case "club":
      return "Club";
    case "farm":
      return "Farm";
    case "dissolved":
      return "Dissolved";
    default: {
      const exhaustive: never = kind;
      return exhaustive;
    }
  }
}

function formatDate(value: string | null): string {
  return value && value.length > 0 ? value : "—";
}

function websiteHref(url: string): string | undefined {
  try {
    const parsed = new URL(url);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.href;
    }
  } catch {
    return undefined;
  }
  return undefined;
}

function fetchedSentence(run: Extract<AdminKitFetchRun, { state: "succeeded" }>): string {
  return `${run.kitsUpserted} kits (${run.photosWritten} photos).`;
}

function lastFetchLine(run: Exclude<AdminKitFetchRun, { state: "running" }>): string {
  const outcome = run.state === "succeeded" ? fetchedSentence(run) : run.error;
  return `Last fetch ${formatAuthDateTime(run.finishedAt)}: ${outcome}`;
}

/** The club's facts for the record rail; the ones it does not have are left out. */
function clubDetails(club: AdminClubDrill, website: string | undefined): RecordDetail[] {
  const details: RecordDetail[] = [
    { label: "Current league", value: club.currentLeagueLabel },
    { label: "Country", value: club.countryLabel },
    { label: "Kind", value: clubKindLabel(club.kind) },
  ];
  if (club.foundedOn) {
    details.push({
      label: "Founded",
      value: <span className="type-mono">{formatDate(club.foundedOn)}</span>,
    });
  }
  if (club.stadiumName) {
    details.push({ label: "Stadium", value: club.stadiumName });
  }
  if (club.stadiumCapacity !== null) {
    details.push({
      label: "Capacity",
      value: <span className="type-mono">{club.stadiumCapacity.toLocaleString("en-GB")}</span>,
    });
  }
  if (club.websiteUrl) {
    details.push({
      label: "Website",
      value: website ? (
        <a href={website} rel="noreferrer" target="_blank">
          {club.websiteUrl}
        </a>
      ) : (
        club.websiteUrl
      ),
    });
  }
  if (club.validFrom) {
    details.push({
      label: "Valid from",
      value: <span className="type-mono">{formatDate(club.validFrom)}</span>,
    });
  }
  if (club.validTo) {
    details.push({
      label: "Valid to",
      value: <span className="type-mono">{formatDate(club.validTo)}</span>,
    });
  }
  if (club.successorLabel) {
    details.push({ label: "Successor", value: club.successorLabel });
  }
  return details;
}

function ClubTableSkeleton({ tab }: { tab: ClubTab }) {
  const rows = [0, 1, 2, 3, 4, 5, 6, 7];
  if (tab === "players") {
    return (
      <>
        {rows.map((row) => (
          <tr key={row} className="data-table-skel-row">
            <td className="data-table-numeric">
              <span className="kit-skel kit-skel--cell-sm" />
            </td>
            <td>
              <span className="kit-skel kit-skel--cell" />
            </td>
            <td>
              <span className="kit-skel kit-skel--cell" />
            </td>
          </tr>
        ))}
      </>
    );
  }
  if (tab === "honours") {
    return (
      <>
        {rows.map((row) => (
          <tr key={row} className="data-table-skel-row">
            <td className="data-table-mark">
              <span className="thumb-slot">
                <span className="kit-skel kit-skel--slot" />
              </span>
            </td>
            <td>
              <span className="kit-skel kit-skel--cell-sm" />
            </td>
            <td>
              <span className="kit-skel kit-skel--cell" />
            </td>
          </tr>
        ))}
      </>
    );
  }
  return (
    <>
      {rows.map((row) => (
        <tr key={row} className="data-table-skel-row">
          <td className="data-table-mark">
            <span className="thumb-slot">
              <span className="kit-skel kit-skel--slot" />
            </span>
          </td>
          <td>
            <span className="kit-skel kit-skel--cell" />
          </td>
          <td>
            <span className="kit-skel kit-skel--cell-sm" />
          </td>
          <td>
            <span className="kit-skel kit-skel--cell-sm" />
          </td>
        </tr>
      ))}
    </>
  );
}

export function ClubDrillPage() {
  const { clubId } = useParams();
  const { token } = useAuth();
  const navigate = useNavigate();
  const [club, setClub] = useState<AdminClubDrill | null>(null);
  const [seasonDrill, setSeasonDrill] = useState<AdminClubSeasonDrill | null>(null);
  const [view, setView] = useSearchParams();
  const tab = oneOf(CLUB_TABS, view.get("tab")) ?? "players";
  const seasonId = resolveSeasonIdForClub(
    view.get("season") ?? "",
    club && club.id === clubId ? club.seasons : [],
  );
  const [seasonLoading, setSeasonLoading] = useState(false);
  const [focusedRowIndex, setFocusedRowIndex] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [seasonRevision, setSeasonRevision] = useState(0);
  const kitFetch = useKitFetchRun(
    clubId && isClubSeasonReadyToExpand(club, clubId, seasonId)
      ? `/admin/catalog/clubs/${clubId}/seasons/${seasonId}/kits/fetch`
      : null,
    () => setSeasonRevision((revision) => revision + 1),
  );
  const fetchingKits = kitFetch.busy;

  useEffect(() => {
    if (!token || !clubId) {
      return;
    }
    let cancelled = false;
    apiFetch<AdminClubDrill>(`/admin/catalog/clubs/${clubId}`, { token })
      .then((body) => {
        if (cancelled) {
          return;
        }
        const parsed = adminClubDrillSchema.parse(body);
        setClub(parsed);
        setError(null);
      })
      .catch((fetchError) => {
        if (cancelled) {
          return;
        }
        setClub(null);
        setError(fetchError instanceof Error ? fetchError.message : "Failed to load club");
      });
    return () => {
      cancelled = true;
    };
  }, [token, clubId]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: a new revision reads the season again.
  useEffect(() => {
    if (!token || !clubId) {
      setSeasonDrill(null);
      setSeasonLoading(false);
      return;
    }
    if (!isClubSeasonReadyToExpand(club, clubId, seasonId)) {
      setSeasonDrill(null);
      setSeasonLoading(isClubSeasonExpandPending(club, clubId, seasonId));
      return;
    }
    let cancelled = false;
    const cached = peekClubSeasonDrill(clubId, seasonId);
    if (cached) {
      setSeasonDrill(cached);
      setSeasonLoading(false);
    } else {
      setSeasonDrill(null);
      setSeasonLoading(true);
    }
    apiFetch<AdminClubSeasonDrill>(
      `/admin/catalog/club-seasons/${clubId}/${seasonId}?expand=true`,
      { token },
    )
      .then((body) => {
        if (cancelled) {
          return;
        }
        const parsed = adminClubSeasonDrillSchema.parse(body);
        putClubSeasonDrill(parsed);
        setSeasonDrill(parsed);
        setFocusedRowIndex(0);
        setError(null);
      })
      .catch((fetchError) => {
        if (cancelled) {
          return;
        }
        setSeasonDrill(null);
        setError(fetchError instanceof Error ? fetchError.message : "Failed to load season");
      })
      .finally(() => {
        if (!cancelled) {
          setSeasonLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [token, clubId, seasonId, club, seasonRevision]);

  useEffect(() => {
    if (!token || !seasonDrill) {
      return;
    }
    prefetchAuthenticatedBlobs(
      seasonDrill.kits.map((kit) => kit.photoPath),
      token,
    );
  }, [seasonDrill, token]);

  useEffect(() => {
    if (!token || !club?.honours) {
      return;
    }
    prefetchAuthenticatedBlobs(
      [club.markPath, ...club.honours.map((honour) => honour.markPath)],
      token,
    );
  }, [club, token]);

  const routedClub = club && clubId && club.id === clubId ? club : null;
  const players = seasonDrill?.squad ?? [];
  const jerseys = seasonDrill?.kits ?? [];
  const honours = routedClub?.honours ?? [];
  const tableLoading =
    tab === "honours" ? !routedClub && !error : seasonLoading || (!routedClub && !error);
  const rows = tab === "players" ? players : tab === "jerseys" ? jerseys : honours;
  const columnCount = tab === "players" ? 3 : tab === "jerseys" ? 4 : 3;
  const squadGroups = tab === "players" ? groupSquadPlayers(players) : [];
  const website = routedClub?.websiteUrl ? websiteHref(routedClub.websiteUrl) : undefined;
  const endedRun = kitFetch.run && kitFetch.run.state !== "running" ? kitFetch.run : null;
  const watchedRun = kitFetch.watched && !fetchingKits ? endedRun : null;
  const bannerError =
    error ?? kitFetch.startError ?? (watchedRun?.state === "failed" ? watchedRun.error : null);
  const lastFetch = kitFetch.unread
    ? "The last fetch could not be loaded."
    : endedRun && !watchedRun && !fetchingKits
      ? lastFetchLine(endedRun)
      : null;
  const canFetchKits = Boolean(token && clubId && seasonId && routedClub && !fetchingKits);

  function showView(name: "tab" | "season", value: string) {
    setView(
      (current) => {
        const next = new URLSearchParams(current);
        next.set(name, value);
        return next;
      },
      { replace: true },
    );
  }

  function openJersey(kitId: string) {
    navigate(`/stamdata/kits/${kitId}`);
  }

  function handleTabKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") {
      return;
    }
    event.preventDefault();
    const delta = event.key === "ArrowRight" ? 1 : -1;
    const next = (CLUB_TABS.indexOf(tab) + delta + CLUB_TABS.length) % CLUB_TABS.length;
    showView("tab", CLUB_TABS[next] ?? tab);
  }

  function handleJerseyKeyDown(
    event: KeyboardEvent<HTMLTableRowElement>,
    kitId: string,
    rowIndex: number,
  ) {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      openJersey(kitId);
      return;
    }

    const rowElements = event.currentTarget.parentElement?.children;
    if (!rowElements) {
      return;
    }

    if (event.key === "ArrowDown") {
      event.preventDefault();
      const nextIndex = rowIndex + 1;
      const next = rowElements.item(nextIndex);
      if (next instanceof HTMLTableRowElement) {
        setFocusedRowIndex(nextIndex);
        next.focus();
      }
      return;
    }

    if (event.key === "ArrowUp") {
      event.preventDefault();
      const previousIndex = rowIndex - 1;
      const previous = rowElements.item(previousIndex);
      if (previous instanceof HTMLTableRowElement) {
        setFocusedRowIndex(previousIndex);
        previous.focus();
      }
    }
  }

  return (
    <RecordPage
      back="/clubs"
      noun="Club"
      title={routedClub?.label ?? null}
      mark={
        routedClub ? (
          <CatalogMark
            markPath={routedClub.markPath}
            monogram={routedClub.monogram}
            token={token}
            size="lg"
          />
        ) : null
      }
      details={routedClub ? clubDetails(routedClub, website) : []}
      error={bannerError}
    >
      {!bannerError && watchedRun?.state === "succeeded" ? (
        <div className="banner-success">Fetched {fetchedSentence(watchedRun)}</div>
      ) : null}

      {routedClub ? <ClubAliases clubId={routedClub.id} /> : null}

      <div className="drill-toolbar">
        <div
          className="chip-group toolbar-chips drill-tabs"
          role="tablist"
          aria-label="Club records"
          onKeyDown={handleTabKeyDown}
        >
          <button
            type="button"
            className="chip"
            role="tab"
            id="club-tab-players"
            aria-selected={tab === "players"}
            aria-controls="club-tabpanel"
            tabIndex={tab === "players" ? 0 : -1}
            onClick={() => {
              showView("tab", "players");
              setFocusedRowIndex(0);
            }}
          >
            Players
          </button>
          <button
            type="button"
            className="chip"
            role="tab"
            id="club-tab-jerseys"
            aria-selected={tab === "jerseys"}
            aria-controls="club-tabpanel"
            tabIndex={tab === "jerseys" ? 0 : -1}
            onClick={() => {
              showView("tab", "jerseys");
              setFocusedRowIndex(0);
            }}
          >
            Jerseys
          </button>
          <button
            type="button"
            className="chip"
            role="tab"
            id="club-tab-honours"
            aria-selected={tab === "honours"}
            aria-controls="club-tabpanel"
            tabIndex={tab === "honours" ? 0 : -1}
            onClick={() => {
              showView("tab", "honours");
              setFocusedRowIndex(0);
            }}
          >
            Honours
          </button>
        </div>
        {tab === "honours" ? null : (
          <div className="field season-field">
            <label htmlFor="club-season">Season</label>
            <div className="season-field-row">
              <select
                id="club-season"
                value={routedClub ? seasonId : ""}
                disabled={!routedClub || routedClub.seasons.length === 0}
                onChange={(event) => showView("season", event.target.value)}
              >
                {routedClub && routedClub.seasons.length > 0 ? (
                  routedClub.seasons.map((season) => (
                    <option key={season.id} value={season.id}>
                      {season.label}
                    </option>
                  ))
                ) : (
                  <option value="">No seasons</option>
                )}
              </select>
              <button
                type="button"
                className={
                  fetchingKits
                    ? "icon-btn icon-btn--toolbar icon-btn--sync icon-btn--busy"
                    : "icon-btn icon-btn--toolbar icon-btn--sync"
                }
                disabled={!canFetchKits}
                aria-busy={fetchingKits}
                aria-label={fetchingKits ? "Fetching kits" : "Fetch kits"}
                onClick={() => {
                  void kitFetch.start();
                }}
              >
                <SyncIcon />
              </button>
            </div>
          </div>
        )}
      </div>

      {tab !== "honours" && lastFetch ? (
        <p className="type-caption kit-fetch-last">{lastFetch}</p>
      ) : null}

      <div className="data-table-wrap" id="club-tabpanel" role="tabpanel" aria-busy={tableLoading}>
        <table className="data-table">
          <thead>
            {tab === "players" ? (
              <tr>
                <th className="data-table-numeric" scope="col">
                  #
                </th>
                <th scope="col">Name</th>
                <th scope="col">Position</th>
              </tr>
            ) : tab === "honours" ? (
              <tr>
                <th className="data-table-mark" scope="col">
                  Mark
                </th>
                <th scope="col">Season</th>
                <th scope="col">Title</th>
              </tr>
            ) : (
              <tr>
                <th className="data-table-mark" scope="col">
                  Thumb
                </th>
                <th scope="col">Name</th>
                <th scope="col">Type</th>
                <th scope="col">Meta</th>
              </tr>
            )}
          </thead>
          <tbody className={tableLoading ? undefined : "data-table-body--ready"}>
            {tab === "honours" ? (
              !routedClub && !error ? (
                <ClubTableSkeleton tab="honours" />
              ) : honours.length === 0 ? (
                <tr>
                  <td colSpan={columnCount}>
                    <div className="empty-state data-table-empty">
                      <h2>No honours</h2>
                      <p>No titles are recorded for this club.</p>
                    </div>
                  </td>
                </tr>
              ) : (
                honours.map((row) => (
                  <tr key={row.id}>
                    <td className="data-table-mark">
                      <CatalogMark
                        markPath={row.markPath}
                        monogram={row.title.slice(0, 2).toUpperCase()}
                        token={token}
                      />
                    </td>
                    <td className="data-table-mono">{row.seasonLabel ?? "—"}</td>
                    <td className="data-table-primary">{row.title}</td>
                  </tr>
                ))
              )
            ) : seasonLoading || (!routedClub && !error) ? (
              <ClubTableSkeleton tab={tab} />
            ) : !seasonId ? (
              <tr>
                <td colSpan={columnCount}>
                  <div className="empty-state data-table-empty">
                    <h2>No seasons</h2>
                    <p>This club has no seasons with a squad or jerseys.</p>
                  </div>
                </td>
              </tr>
            ) : rows.length === 0 ? (
              <tr>
                <td colSpan={columnCount}>
                  <div className="empty-state data-table-empty">
                    {tab === "players" ? (
                      <>
                        <h2>No players</h2>
                        <p>No squad is recorded for this season.</p>
                      </>
                    ) : (
                      <>
                        <h2>No jerseys</h2>
                        <p>No kits are recorded for this season.</p>
                        <button
                          type="button"
                          className="btn btn-primary btn-primary--auto"
                          disabled={!canFetchKits}
                          aria-busy={fetchingKits}
                          onClick={() => {
                            void kitFetch.start();
                          }}
                        >
                          {fetchingKits ? "Fetching…" : "Fetch kits"}
                        </button>
                      </>
                    )}
                  </div>
                </td>
              </tr>
            ) : tab === "players" ? (
              squadGroups.map((group) => (
                <Fragment key={group.group}>
                  <tr className="data-table-group">
                    <th className="data-table-group" colSpan={columnCount} scope="colgroup">
                      {group.label}
                    </th>
                  </tr>
                  {group.rows.map((player) => (
                    <tr key={player.id}>
                      <td className="data-table-mono data-table-numeric">
                        {player.squadNumber !== null ? player.squadNumber : "—"}
                      </td>
                      <td className="data-table-primary">{player.label}</td>
                      <td className="data-table-meta">{player.position ?? "—"}</td>
                    </tr>
                  ))}
                </Fragment>
              ))
            ) : (
              jerseys.map((jersey, rowIndex) => (
                <tr
                  key={jersey.id}
                  tabIndex={rowIndex === focusedRowIndex ? 0 : -1}
                  onClick={() => openJersey(jersey.id)}
                  onFocus={() => setFocusedRowIndex(rowIndex)}
                  onKeyDown={(event) => handleJerseyKeyDown(event, jersey.id, rowIndex)}
                >
                  <td className="data-table-mark">
                    {jersey.hasPhoto && jersey.photoPath && token ? (
                      <span className="thumb-slot">
                        <AuthenticatedImage
                          path={jersey.photoPath}
                          token={token}
                          fallback={<span className="kit-skel kit-skel--slot" aria-hidden />}
                        />
                      </span>
                    ) : (
                      <span className="thumb-slot" aria-hidden />
                    )}
                  </td>
                  <td className="data-table-primary">{jersey.label}</td>
                  <td className="data-table-mono">{jersey.kitType}</td>
                  <td className="data-table-meta">
                    {jersey.variantCount > 0
                      ? `${jersey.variantCount} variant${jersey.variantCount === 1 ? "" : "s"}`
                      : (jersey.variant ?? (jersey.hasPhoto ? "—" : "No photo"))}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </RecordPage>
  );
}

function SyncIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M3 8a5 5 0 0 1 8.5-3.5L13 6"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M13 3.5V6h-2.5"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M13 8a5 5 0 0 1-8.5 3.5L3 10"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M3 12.5V10h2.5"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
