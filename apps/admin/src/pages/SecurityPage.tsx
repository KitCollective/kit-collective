import {
  ADMIN_DETECTION_SEVERITY_VALUES,
  ADMIN_DETECTION_SORTS,
  ADMIN_SIGN_IN_METHOD_VALUES,
  ADMIN_SIGN_IN_SORTS,
  type AdminSignInRow,
  type AuthSecurityDetection,
  adminAuthEventsSchema,
  authSecurityDetectionsSchema,
  SORT_DIRECTIONS,
} from "@kit/api-contract";
import { AUTH_DETECTION_STATES, AUTH_EVENT_KINDS } from "@kit/domain";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { apiFetch } from "../api/client.js";
import { useApiResource } from "../api/use-api-resource.js";
import { useAuth } from "../auth/AuthProvider.js";
import {
  DataTable,
  type DataTableColumn,
  type DataTableFilter,
  type SortState,
} from "../components/DataTable.js";
import { oneOf, useListAddress } from "../components/list-address.js";
import { ReasonField } from "../components/ReasonField.js";
import { Segmented } from "../components/Segmented.js";
import { Sheet } from "../components/Sheet.js";
import { useToast } from "../components/Toast.js";
import { formatAuthEventKind } from "./auth-event-labels.js";

/** Rows per page on the shared data table (docs/design-system.md, Revision 2026-12-04). */
export const SECURITY_PAGE_SIZE = 25;

const VIEWS = ["sign-ins", "detections"] as const;
type View = (typeof VIEWS)[number];

const METHOD_LABELS: Record<(typeof ADMIN_SIGN_IN_METHOD_VALUES)[number], string> = {
  google: "Google",
  facebook: "Facebook",
  none: "No provider",
};

const SEVERITY_LABELS: Record<(typeof ADMIN_DETECTION_SEVERITY_VALUES)[number], string> = {
  high: "High",
  medium: "Medium",
  low: "Low",
  none: "Unrated",
};

const STATE_LABELS: Record<(typeof AUTH_DETECTION_STATES)[number], string> = {
  open: "Open",
  reviewed: "Reviewed",
};

/** Every parameter a view keeps in the address; switching views clears them. */
const VIEW_PARAMS = ["q", "sort", "direction", "event", "method", "severity", "state"] as const;

const NO_COLLECTOR = "This detection names no collector.";
const SELF = "You cannot end your own sessions here.";

/** A filter's chosen values from the address, comma separated; values it cannot have are dropped. */
function chosen<T extends string>(raw: string | null, allowed: readonly T[]): T[] {
  return (raw ?? "").split(",").flatMap((value) => oneOf(allowed, value) ?? []);
}

/** "2026-11-01 10:05", in UTC as stored. */
function when(iso: string): string {
  return iso.slice(0, 16).replace("T", " ");
}

type Who = { id: string; handle: string; email: string } | null;

function whoCell(who: Who, mark: (text: string) => ReactNode, staffId: string | undefined) {
  if (!who) {
    return <span className="data-table-primary">No account</span>;
  }
  return (
    <div className="identity-cell">
      <span
        className={
          who.id === staffId ? "avatar-initials avatar-initials--staff" : "avatar-initials"
        }
        aria-hidden="true"
      >
        {who.handle.slice(0, 2).toUpperCase() || "?"}
      </span>
      <div>
        <div className="data-table-primary">{mark(who.handle)}</div>
        <div className="data-table-meta">{mark(who.email)}</div>
      </div>
    </div>
  );
}

function severityPill(severity: AuthSecurityDetection["severity"]) {
  const tone =
    severity === "high"
      ? " status-pill--danger"
      : severity === "medium"
        ? " status-pill--warning"
        : "";
  return <span className={`status-pill${tone}`}>{SEVERITY_LABELS[severity ?? "none"]}</span>;
}

/** Asks the API to pull Sentinel. Answers why it failed, or null. */
async function refreshSentinel(token: string): Promise<string | null> {
  try {
    await apiFetch("/admin/auth/security/refresh", { token, method: "POST" });
    return null;
  } catch (error) {
    return error instanceof Error ? error.message : "The request failed.";
  }
}

function filterOf<T extends string>(
  key: string,
  label: string,
  facets: readonly { value: T; count: number }[] | undefined,
  labelOf: (value: T) => string,
  selected: readonly T[],
  onChange: (next: string[]) => void,
): DataTableFilter {
  return {
    key,
    label,
    values: (facets ?? []).map((facet) => ({
      value: facet.value,
      label: labelOf(facet.value),
      count: facet.count,
    })),
    selected,
    onChange,
  };
}

/**
 * The Security place (ticket 49): Sign-ins and Detections, each on the shared data table. An open
 * detection is marked reviewed with a reason, and its Collector's sessions revoked, from its row.
 */
export function SecurityPage() {
  const navigate = useNavigate();
  const toast = useToast();
  const { token, user: currentUser } = useAuth();
  const { params: address, page, q, change } = useListAddress();
  const view: View = oneOf(VIEWS, address.get("view")) ?? "sign-ins";
  const direction = oneOf(SORT_DIRECTIONS, address.get("direction")) ?? "asc";
  const events = chosen(address.get("event"), AUTH_EVENT_KINDS);
  const methods = chosen(address.get("method"), ADMIN_SIGN_IN_METHOD_VALUES);
  const severities = chosen(address.get("severity"), ADMIN_DETECTION_SEVERITY_VALUES);
  const states = chosen(address.get("state"), AUTH_DETECTION_STATES);
  const signInSort = oneOf(ADMIN_SIGN_IN_SORTS, address.get("sort"));
  const detectionSort = oneOf(ADMIN_DETECTION_SORTS, address.get("sort"));
  const sortKey = view === "sign-ins" ? signInSort : detectionSort;
  const sort: SortState = sortKey ? { key: sortKey, direction } : null;

  const [revision, setRevision] = useState(0);
  const [refreshFailure, setRefreshFailure] = useState<string | null>(null);
  // One Sentinel refresh per opening of Detections, whatever re-reads follow.
  const sentinelRefresh = useRef<Promise<string | null> | null>(null);
  const [reviewing, setReviewing] = useState<AuthSecurityDetection | null>(null);
  const [reason, setReason] = useState("");
  const [revoking, setRevoking] = useState<{ id: string; handle: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  // Each opening of a view starts afresh: Detections refreshes again, and its message goes.
  // biome-ignore lint/correctness/useExhaustiveDependencies: the view changing is the trigger.
  useEffect(() => {
    sentinelRefresh.current = null;
    setRefreshFailure(null);
  }, [view]);

  const query = new URLSearchParams({
    limit: String(SECURITY_PAGE_SIZE),
    offset: String(page * SECURITY_PAGE_SIZE),
  });
  if (q) query.set("q", q);
  if (sort) {
    query.set("sort", sort.key);
    query.set("direction", sort.direction);
  }
  const listed = (values: readonly string[], name: string) => {
    for (const value of values) query.append(name, value);
  };
  if (view === "sign-ins") {
    listed(events, "event");
    listed(methods, "method");
  } else {
    listed(severities, "severity");
    listed(states, "state");
  }

  const signIns = useApiResource(
    view === "sign-ins" ? `/admin/auth/events?${query}` : null,
    adminAuthEventsSchema,
    { failure: "Failed to load the sign-ins", revision },
  );
  const detections = useApiResource(
    view === "detections" ? `/admin/auth/security?${query}` : null,
    authSecurityDetectionsSchema,
    {
      failure: "Failed to load the detections",
      revision,
      before: async () => {
        if (!token) {
          return;
        }
        sentinelRefresh.current ??= refreshSentinel(token);
        const refresh = sentinelRefresh.current;
        const failure = await refresh;
        if (sentinelRefresh.current === refresh) {
          setRefreshFailure(failure);
        }
      },
    },
  );
  // The other view's count for its segment; reading it does not refresh Sentinel.
  const otherSignIns = useApiResource(
    view === "detections" ? "/admin/auth/events?limit=1" : null,
    adminAuthEventsSchema,
    { failure: "Failed to count the sign-ins" },
  );
  const otherDetections = useApiResource(
    view === "sign-ins" ? "/admin/auth/security?limit=1" : null,
    authSecurityDetectionsSchema,
    { failure: "Failed to count the detections" },
  );
  const counts: Record<View, number | undefined> = {
    "sign-ins": (signIns.data ?? otherSignIns.data)?.unfilteredTotal,
    detections: (detections.data ?? otherDetections.data)?.unfilteredTotal,
  };

  function openSheet(open: () => void) {
    setActionError(null);
    setReason("");
    open();
  }

  async function act(run: () => Promise<void>) {
    setBusy(true);
    setActionError(null);
    try {
      await run();
    } catch (failure) {
      setActionError(failure instanceof Error ? failure.message : "The request failed.");
    } finally {
      setBusy(false);
    }
  }

  const review = () =>
    act(async () => {
      if (!token || !reviewing) {
        return;
      }
      await apiFetch(`/admin/auth/security/${reviewing.id}/review`, {
        token,
        method: "POST",
        body: JSON.stringify({ reason: reason.trim() }),
      });
      toast.show({
        message: "Detection marked reviewed.",
        audit: {
          action: "auth_detection.reviewed",
          targetType: "auth_detection",
          targetId: reviewing.id,
        },
      });
      setReviewing(null);
      setRevision((value) => value + 1);
    });

  const revoke = () =>
    act(async () => {
      if (!token || !revoking) {
        return;
      }
      await apiFetch(`/admin/collectors/${revoking.id}/sessions/revoke`, { token, method: "POST" });
      toast.show({
        message: `Sessions of @${revoking.handle} revoked.`,
        audit: { action: "sessions.revoked", targetType: "user", targetId: revoking.id },
      });
      setRevoking(null);
    });

  const openCollector = (who: Who) => {
    if (who) {
      navigate(`/collectors/${who.id}`);
    }
  };

  const tableProps = {
    loading: view === "sign-ins" ? signIns.loading : detections.loading,
    error: view === "sign-ins" ? signIns.error : detections.error,
    onRetry: () => setRevision((value) => value + 1),
    search: {
      value: q,
      placeholder:
        view === "sign-ins" ? "Search by e-mail or handle" : "Search what, e-mail or handle",
      onChange: (next: string) => change({ set: { q: next || null }, replace: true }),
    },
    sort,
    onSort: (next: SortState) =>
      change({ set: { sort: next?.key ?? null, direction: next?.direction ?? null } }),
    page,
    pageSize: SECURITY_PAGE_SIZE,
    onPage: (next: number) => change({ page: next }),
    above: (
      <>
        <Segmented
          label="Security views"
          value={view}
          options={[
            { value: "sign-ins", label: "Sign-ins", count: counts["sign-ins"] },
            { value: "detections", label: "Detections", count: counts.detections },
          ]}
          onChange={(next) =>
            change({
              set: {
                view: next === "sign-ins" ? null : next,
                ...Object.fromEntries(VIEW_PARAMS.map((name) => [name, null])),
              },
            })
          }
        />
        {refreshFailure ? (
          <div className="banner-error">
            {`Auth security could not be refreshed. ${refreshFailure} These are the detections stored earlier.`}
          </div>
        ) : null}
      </>
    ),
  };

  const signInColumns: DataTableColumn<AdminSignInRow>[] = [
    {
      key: "who",
      header: "Who",
      sortKey: "who",
      identity: true,
      cell: (row, mark) => whoCell(row.user, mark, currentUser?.id),
    },
    { key: "event", header: "Event", cell: (row) => formatAuthEventKind(row.kind) },
    {
      key: "method",
      header: "Method",
      cell: (row) => (row.provider ? METHOD_LABELS[row.provider] : "—"),
    },
    { key: "device", header: "Device", cell: (row) => row.device ?? "—" },
    {
      key: "address",
      header: "Address",
      cell: (row) => <span className="data-table-mono">{row.address ?? "—"}</span>,
    },
    {
      key: "when",
      header: "When",
      sortKey: "when",
      cell: (row) => <span className="data-table-mono">{when(row.createdAt)}</span>,
    },
  ];

  const detectionColumns: DataTableColumn<AuthSecurityDetection>[] = [
    {
      key: "what",
      header: "What",
      identity: true,
      cell: (row, mark) => (
        <div>
          <div className="data-table-primary">{mark(row.summary)}</div>
          <div className="data-table-meta data-table-mono">{mark(row.kind)}</div>
        </div>
      ),
    },
    {
      key: "who",
      header: "Who",
      cell: (row, mark) => whoCell(row.user, mark, currentUser?.id),
    },
    {
      key: "severity",
      header: "Severity",
      sortKey: "severity",
      cell: (row) => severityPill(row.severity),
    },
    {
      key: "state",
      header: "State",
      cell: (row) => <span className="status-pill">{STATE_LABELS[row.state]}</span>,
    },
    {
      key: "detected",
      header: "Detected",
      sortKey: "detected",
      cell: (row) => <span className="data-table-mono">{when(row.detectedAt)}</span>,
    },
  ];

  const clearFilters = () =>
    change({ set: { event: null, method: null, severity: null, state: null } });

  return (
    <div className="list-page">
      {view === "sign-ins" ? (
        <DataTable
          {...tableProps}
          label="Sign-ins"
          noun="sign-ins"
          columns={signInColumns}
          rows={signIns.data?.rows ?? null}
          rowKey={(row) => row.id}
          rowLabel={(row) => `${formatAuthEventKind(row.kind)} ${when(row.createdAt)}`}
          onOpen={(row) => openCollector(row.user)}
          menu={(row) => [
            {
              label: "Open collector",
              disabledReason: row.user ? undefined : "This sign-in names no collector.",
              onSelect: () => openCollector(row.user),
            },
          ]}
          total={signIns.data?.total ?? 0}
          totalAll={signIns.data?.unfilteredTotal ?? 0}
          filters={[
            filterOf(
              "event",
              "Event",
              signIns.data?.facets.event,
              formatAuthEventKind,
              events,
              (next) => change({ set: { event: next.join(",") || null } }),
            ),
            filterOf(
              "method",
              "Method",
              signIns.data?.facets.method,
              (value) => METHOD_LABELS[value],
              methods,
              (next) => change({ set: { method: next.join(",") || null } }),
            ),
          ]}
          onClearFilters={clearFilters}
          empty={{
            title: "No sign-ins yet",
            body: "Sign-ins appear here when someone signs in, fails to or is locked out.",
          }}
        />
      ) : (
        <DataTable
          {...tableProps}
          label="Detections"
          noun="detections"
          columns={detectionColumns}
          rows={detections.data?.rows ?? null}
          rowKey={(row) => row.id}
          rowLabel={(row) => row.summary}
          onOpen={(row) => openCollector(row.user)}
          menu={(row) => [
            {
              label: "Mark reviewed",
              disabledReason: row.state === "reviewed" ? "Already reviewed." : undefined,
              onSelect: () => openSheet(() => setReviewing(row)),
            },
            {
              label: "Open collector",
              disabledReason: row.user ? undefined : NO_COLLECTOR,
              onSelect: () => openCollector(row.user),
            },
            {
              label: "Staff actions in the audit log",
              onSelect: () =>
                navigate(`/audit?audit_target=auth_detection&audit_target_id=${row.id}`),
            },
            {
              label: "Revoke sessions",
              destructive: true,
              disabledReason: !row.user
                ? NO_COLLECTOR
                : row.user.id === currentUser?.id
                  ? SELF
                  : undefined,
              onSelect: () => {
                const who = row.user;
                if (who) {
                  openSheet(() => setRevoking(who));
                }
              },
            },
          ]}
          total={detections.data?.total ?? 0}
          totalAll={detections.data?.unfilteredTotal ?? 0}
          filters={[
            filterOf(
              "severity",
              "Severity",
              detections.data?.facets.severity,
              (value) => SEVERITY_LABELS[value],
              severities,
              (next) => change({ set: { severity: next.join(",") || null } }),
            ),
            filterOf(
              "state",
              "State",
              detections.data?.facets.state,
              (value) => STATE_LABELS[value],
              states,
              (next) => change({ set: { state: next.join(",") || null } }),
            ),
          ]}
          onClearFilters={clearFilters}
          empty={{
            title: "No detections",
            body: "Detections appear here when Sentinel reports one.",
          }}
        />
      )}

      <Sheet
        open={reviewing !== null}
        title="Mark this detection reviewed?"
        description={`“${reviewing?.summary ?? ""}” leaves the open detections${
          reviewing?.user ? `; nothing changes for @${reviewing.user.handle}` : ""
        }. The reason is kept in the audit log.`}
        confirmLabel="Mark reviewed"
        confirmTone="primary"
        confirming={busy}
        confirmDisabled={reason.trim().length === 0}
        onClose={() => {
          if (!busy) {
            setReviewing(null);
          }
        }}
        onConfirm={() => void review()}
      >
        {actionError ? <div className="banner-error">{actionError}</div> : null}
        <ReasonField
          id="detection-review-reason"
          label="Reason"
          value={reason}
          disabled={busy}
          onChange={setReason}
        />
      </Sheet>

      <Sheet
        open={revoking !== null}
        title="Revoke this collector’s sessions?"
        description={`Every device of @${revoking?.handle ?? ""} is signed out now. Nothing else changes. It is kept in the audit log.`}
        confirmLabel="Revoke sessions"
        confirming={busy}
        onClose={() => {
          if (!busy) {
            setRevoking(null);
          }
        }}
        onConfirm={() => void revoke()}
      >
        {actionError ? <div className="banner-error">{actionError}</div> : null}
      </Sheet>
    </div>
  );
}
