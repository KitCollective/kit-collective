import {
  type AdminIngestCoverageRow,
  adminIngestCoverageListSchema,
  INGEST_COVERAGE_STATUSES,
} from "@kit/api-contract";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useApiResource } from "../api/use-api-resource.js";
import { DataTable, type DataTableColumn } from "../components/DataTable.js";
import { CountryName } from "../components/Flag.js";
import { oneOf, onlyPicked, useListAddress } from "../components/list-address.js";
import { type Picked, StartIngestJobSheet } from "../components/StartIngestJob.js";
import { PAGE_SIZE, pageParams } from "../components/TablePagination.js";
import { formatAuthDateTime } from "./auth-event-labels.js";

const KINDS = ["club", "national_team"] as const;

const KIND_LABELS: Record<(typeof KINDS)[number], string> = {
  club: "Club",
  national_team: "National team",
};

function columns(
  countryNames: ReadonlyMap<string, string>,
  onStart: (picked: Picked) => void,
): DataTableColumn<AdminIngestCoverageRow>[] {
  return [
    {
      key: "name",
      header: "Club or national team",
      identity: true,
      cell: (row) => (
        <div className="data-table-primary">
          <div>{row.name ?? "Unnamed"}</div>
          {row.countryIso ? (
            <div className="data-table-meta">
              <CountryName
                code={row.countryIso}
                name={countryNames.get(row.countryIso) ?? row.countryIso}
              />
            </div>
          ) : null}
        </div>
      ),
    },
    { key: "kind", header: "Kind", cell: (row) => KIND_LABELS[row.kind] },
    {
      key: "found",
      header: "Found",
      numeric: true,
      cell: (row) => <span className="data-table-mono">{row.kitsFound}</span>,
    },
    {
      key: "ingested",
      header: "Ingested",
      numeric: true,
      cell: (row) => <span className="data-table-mono">{row.kitsIngested}</span>,
    },
    {
      key: "image",
      header: "With image",
      numeric: true,
      cell: (row) => <span className="data-table-mono">{row.kitsWithImage}</span>,
    },
    {
      key: "fetched",
      header: "Last fetched",
      cell: (row) => (
        <span className="data-table-meta">
          {row.lastFetchedAt ? formatAuthDateTime(row.lastFetchedAt) : "—"}
        </span>
      ),
    },
    {
      key: "action",
      header: "",
      cell: (row) => {
        const name = row.name ?? "Unnamed";
        return (
          <button
            type="button"
            className="btn btn-secondary"
            aria-label={`Start job for ${name}`}
            onClick={(event) => {
              event.stopPropagation();
              onStart({ id: row.organizationId, name });
            }}
          >
            Start job
          </button>
        );
      },
    },
  ];
}

/** What "complete" means on this page, in one line (spec, Settings table). */
export const COMPLETE_MEANS =
  "Complete: every kit page found at the source is linked to a kit in master data.";

function formatCoverageStatus(status: (typeof INGEST_COVERAGE_STATUSES)[number]): string {
  switch (status) {
    case "missing":
      return "Missing kits";
    case "failed":
      return "Has failed pages";
    case "complete":
      return "Complete";
    default: {
      const exhaustive: never = status;
      return exhaustive;
    }
  }
}

/** Master-data coverage per club or national team (ticket 38). */
export function IngestCoverageTable({ onStarted }: { onStarted: () => void }) {
  const navigate = useNavigate();
  const { params: address, page, change } = useListAddress();
  const status = oneOf(INGEST_COVERAGE_STATUSES, address.get("coverage"));
  const kind = oneOf(KINDS, address.get("kind"));
  const country = address.get("country")?.trim() ?? "";
  const [starting, setStarting] = useState<Picked | null>(null);
  const [revision, setRevision] = useState(0);

  const query = pageParams(page);
  if (status) query.set("status", status);
  if (kind) query.set("kind", kind);
  if (country) query.set("country", country);
  const { data, error, loading } = useApiResource(
    `/admin/ingest/coverage?${query}`,
    adminIngestCoverageListSchema,
    { failure: "Failed to load the coverage", revision },
  );

  // A country's name from the filter's values; the code stands for one with no name yet.
  const countryNames = new Map(
    (data?.facets.country ?? []).map((facet) => [facet.value, facet.label ?? facet.value]),
  );

  return (
    <>
      <p className="type-caption">{COMPLETE_MEANS}</p>
      <DataTable
        label="Coverage"
        noun="clubs"
        columns={columns(countryNames, setStarting)}
        rows={data?.rows ?? null}
        rowKey={(row) => row.organizationId}
        rowLabel={(row) => `${row.name ?? "Unnamed"}'s seasons`}
        onOpen={(row) => navigate(`/ingest/coverage/${row.organizationId}`)}
        loading={loading}
        error={error}
        onRetry={() => setRevision((value) => value + 1)}
        sort={null}
        onSort={() => {}}
        page={page}
        pageSize={PAGE_SIZE}
        total={data?.total ?? 0}
        totalAll={data?.totalAll ?? 0}
        onPage={(next) => change({ page: next })}
        filters={[
          {
            key: "coverage",
            label: "Coverage",
            values: (data?.facets.status ?? []).map((facet) => ({
              value: facet.value,
              label: formatCoverageStatus(facet.value),
              count: facet.count,
            })),
            selected: status ? [status] : [],
            onChange: (next) => change({ set: { coverage: onlyPicked(status ?? null, next) } }),
          },
          {
            key: "kind",
            label: "Kind",
            values: (data?.facets.kind ?? []).map((facet) => ({
              value: facet.value,
              label: KIND_LABELS[facet.value],
              count: facet.count,
            })),
            selected: kind ? [kind] : [],
            onChange: (next) => change({ set: { kind: onlyPicked(kind ?? null, next) } }),
          },
          {
            key: "country",
            label: "Country",
            values: (data?.facets.country ?? []).map((facet) => ({
              value: facet.value,
              label: facet.label ?? facet.value,
              flag: facet.value,
              count: facet.count,
            })),
            selected: country ? [country] : [],
            onChange: (next) => change({ set: { country: onlyPicked(country || null, next) } }),
          },
        ]}
        onClearFilters={() => change({ set: { coverage: null, kind: null, country: null } })}
        empty={{
          title: "No clubs or national teams",
          body: "Clubs and national teams appear here once master data has them.",
        }}
      />

      <StartIngestJobSheet
        open={starting !== null}
        preset={starting}
        onClose={() => setStarting(null)}
        onStarted={() => {
          setStarting(null);
          onStarted();
        }}
      />
    </>
  );
}
