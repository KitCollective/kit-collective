import {
  type ADMIN_STAMDATA_LIST_ENTITY_TYPES,
  type AdminStamdataRow,
  adminStamdataListSchema,
} from "@kit/api-contract";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useApiResource } from "../api/use-api-resource.js";
import { useAuth } from "../auth/AuthProvider.js";
import { CatalogMark } from "../components/CatalogMark.js";
import { DataTable, type DataTableColumn, type DataTableFilter } from "../components/DataTable.js";
import { CountryName, Flag } from "../components/Flag.js";
import { oneOf, useListAddress } from "../components/list-address.js";
import { Segmented } from "../components/Segmented.js";

/** Rows per page on the shared data table (docs/design-system.md, Revision 2026-12-04). */
export const CATALOG_PAGE_SIZE = 25;

/** The catalog place: Clubs and teams, Competitions or Players. */
type MasterDataTable = (typeof ADMIN_STAMDATA_LIST_ENTITY_TYPES)[number];

/** What one list shows: Clubs and teams is two lists, a Club and a National team view. */
type CatalogList = MasterDataTable | "national_team";

const TEAM_VIEWS = ["club", "national_team"] as const;

const LISTS: Record<
  CatalogList,
  { header: string; noun: string; search: string; empty: string; league: boolean }
> = {
  club: {
    header: "Club",
    noun: "clubs",
    search: "Search clubs, countries or leagues",
    empty: "No clubs yet",
    league: true,
  },
  national_team: {
    header: "National team",
    noun: "national teams",
    search: "Search national teams or countries",
    empty: "No national teams yet",
    league: false,
  },
  league: {
    header: "Competition",
    noun: "competitions",
    search: "Search competitions or countries",
    empty: "No competitions yet",
    league: false,
  },
  player: {
    header: "Player",
    noun: "players",
    search: "Search players, countries or clubs",
    empty: "No players yet",
    league: true,
  },
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** A filter's chosen ids from the address, comma separated; anything else is dropped. */
function chosenIds(raw: string | null): string[] {
  return (raw ?? "").split(",").filter((value) => UUID.test(value));
}

/** The mark slot: the stored mark, else a national team's flag, else the monogram. */
function Mark({ row, token }: { row: AdminStamdataRow; token: string | null }) {
  if (row.entityType === "national_team" && !row.markPath && row.countryCode) {
    return <Flag code={row.countryCode} size="mark" />;
  }
  return <CatalogMark markPath={row.markPath} monogram={row.monogram ?? "?"} token={token} />;
}

function columns(list: CatalogList, token: string | null): DataTableColumn<AdminStamdataRow>[] {
  const identity: DataTableColumn<AdminStamdataRow> = {
    key: "name",
    header: LISTS[list].header,
    identity: true,
    cell: (row, mark) => (
      <div className="identity-cell">
        <Mark row={row} token={token} />
        <div>
          <div className="data-table-primary">{mark(row.label)}</div>
          <div className="data-table-meta">
            {row.countryLabel || row.countryCode ? (
              // A country with no name yet is named by its code, never as no country.
              <CountryName
                code={row.countryCode ?? null}
                name={row.countryLabel ?? row.countryCode ?? ""}
              />
            ) : (
              "No country"
            )}
          </div>
        </div>
      </div>
    ),
  };
  if (list !== "player") {
    return [identity];
  }
  return [
    identity,
    {
      key: "born",
      header: "Born",
      cell: (row) => <span className="data-table-mono">{row.dateOfBirth ?? "—"}</span>,
    },
  ];
}

/**
 * Where a row opens; a national team has no record page yet. Ratchet
 * (scripts/check-admin-stamdata-navigation.mjs): every list type the API emits opens its page here.
 */
function recordPath(row: AdminStamdataRow): string | null {
  switch (row.entityType) {
    case "club":
      return `/stamdata/clubs/${row.id}`;
    case "league":
      return `/stamdata/leagues/${row.id}`;
    case "player":
      return `/stamdata/players/${row.id}`;
    default:
      return null;
  }
}

/**
 * One catalog place on the shared data table (ticket 47): Clubs and teams with its Club and
 * National team views, Competitions, or Players.
 */
export function MasterDataPage({ table }: { table: MasterDataTable }) {
  const navigate = useNavigate();
  const { token } = useAuth();
  const { params: address, page, q, change } = useListAddress();
  const view = table === "club" ? (oneOf(TEAM_VIEWS, address.get("view")) ?? "club") : null;
  const list: CatalogList = view ?? table;
  const countries = chosenIds(address.get("country"));
  const leagues = LISTS[list].league ? chosenIds(address.get("league")) : [];
  const [revision, setRevision] = useState(0);

  const query = new URLSearchParams({
    limit: String(CATALOG_PAGE_SIZE),
    offset: String(page * CATALOG_PAGE_SIZE),
    entityType: list,
  });
  if (q) query.set("q", q);
  if (countries.length > 0) query.set("countryIds", countries.join(","));
  if (leagues.length > 0) query.set("leagueIds", leagues.join(","));
  const { data, error, loading } = useApiResource(
    `/admin/catalog/stamdata?${query}`,
    adminStamdataListSchema,
    { failure: `Failed to load the ${LISTS[list].noun}`, revision },
  );

  const filters: DataTableFilter[] = [
    {
      key: "country",
      label: "Country",
      values: (data?.facets.country ?? []).map((facet) => ({
        value: facet.value,
        label: facet.label ?? facet.code,
        flag: facet.code,
        count: facet.count,
      })),
      selected: countries,
      onChange: (next) => change({ set: { country: next.join(",") || null } }),
    },
  ];
  if (LISTS[list].league) {
    filters.push({
      key: "league",
      label: "League",
      values: (data?.facets.league ?? []).map((facet) => ({
        value: facet.value,
        label: facet.label ?? "Unnamed league",
        count: facet.count,
      })),
      selected: leagues,
      onChange: (next) => change({ set: { league: next.join(",") || null } }),
    });
  }

  function open(row: AdminStamdataRow) {
    const path = recordPath(row);
    if (path) {
      navigate(path);
    }
  }

  return (
    <div className="list-page">
      <DataTable
        key={list}
        label={LISTS[list].noun}
        noun={LISTS[list].noun}
        columns={columns(list, token)}
        rows={data?.rows ?? null}
        rowKey={(row) => row.id}
        rowLabel={(row) => row.label}
        onOpen={list === "national_team" ? undefined : open}
        loading={loading}
        error={error}
        onRetry={() => setRevision((value) => value + 1)}
        search={{
          value: q,
          placeholder: LISTS[list].search,
          onChange: (next) => change({ set: { q: next || null }, replace: true }),
        }}
        sort={null}
        onSort={() => {}}
        page={page}
        pageSize={CATALOG_PAGE_SIZE}
        total={data?.total ?? 0}
        totalAll={data?.totalAll ?? 0}
        onPage={(next) => change({ page: next })}
        above={
          view ? (
            <Segmented
              label="Clubs and teams views"
              value={view}
              options={[
                { value: "club", label: "Club", count: data?.views?.club },
                {
                  value: "national_team",
                  label: "National team",
                  count: data?.views?.national_team,
                },
              ]}
              onChange={(next) => change({ set: { view: next === "club" ? null : next } })}
            />
          ) : undefined
        }
        filters={filters}
        onClearFilters={() => change({ set: { country: null, league: null } })}
        empty={{ title: LISTS[list].empty, body: "They appear here when Ingest adds them." }}
      />
    </div>
  );
}
