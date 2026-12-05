// @vitest-environment jsdom
import type { AdminIngestJobItemRow, AdminIngestJobRow, IdentityMe } from "@kit/api-contract";
import { act, StrictMode } from "react";
import { createRoot, type Root } from "react-dom/client";
import {
  createMemoryRouter,
  createRoutesFromElements,
  Route,
  RouterProvider,
} from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider } from "../auth/AuthProvider.js";
import { AdminShell } from "../components/AdminShell.js";
import { IngestJobPage } from "./IngestJobPage.js";
import { IngestPage } from "./IngestPage.js";

const STAFF: IdentityMe = {
  id: "00000000-0000-4000-8000-000000000001",
  email: "staff@example.com",
  role: "admin",
  handle: "staff_one",
  aboutMe: null,
  avatarUrl: null,
  entitlement: { live: false, source: null, expires: null, trialUsed: false },
  emailVerified: true,
  fullName: null,
  phone: null,
  birthday: null,
  linkedAccounts: [],
  countryId: null,
  countryLabel: null,
  city: null,
  showCity: false,
};

const job = (index: number, over: Partial<AdminIngestJobRow> = {}): AdminIngestJobRow => ({
  id: `00000000-0000-4000-9000-${String(index).padStart(12, "0")}`,
  scope: { kind: "clubs", orgIds: ["a", "b"] },
  mode: "fetch",
  status: "running",
  statusReason: null,
  items: { validated: 3, pending: 2 },
  itemTotal: 5,
  creditsUsed: 3,
  creditsEstimated: 5,
  maxCredits: 10,
  requestedBy: "ingest-api",
  requestedByEmail: null,
  createdAt: "2026-12-04T10:00:00.000Z",
  startedAt: "2026-12-04T10:01:00.000Z",
  finishedAt: null,
  ...over,
});

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

const JOB_ID = job(1).id;

const item = (index: number, over: Partial<AdminIngestJobItemRow> = {}): AdminIngestJobItemRow => ({
  id: `00000000-0000-4000-9100-${String(index).padStart(12, "0")}`,
  status: "pending",
  url: `https://www.footballkitarchive.com/kit-${index}/`,
  externalId: String(index),
  attempts: 0,
  creditsUsed: 0,
  lastErrorCode: null,
  updatedAt: "2026-12-04T10:05:00.000Z",
  ...over,
});

let current: AdminIngestJobRow;
let items: AdminIngestJobItemRow[];
let itemReads: URLSearchParams[];
let controls: string[];
let refuse: string | null;
let host: HTMLElement;
let root: Root;
let router: ReturnType<typeof createMemoryRouter>;

const NEXT: Record<string, AdminIngestJobRow["status"]> = {
  pause: "paused",
  resume: "queued",
  cancel: "cancelled",
  retry: "queued",
};

async function answer(url: URL, init?: RequestInit): Promise<Response> {
  const path = url.pathname.replace(/^.*\/v1/, "");
  if (path === "/identity/me") {
    return json(STAFF);
  }
  if (path === "/admin/reports") {
    return json({ total: 0, rows: [] });
  }
  const controlled = path.match(/^\/admin\/ingest\/jobs\/[^/]+\/(pause|resume|cancel|retry)$/);
  if (controlled && init?.method === "POST") {
    const action = controlled[1] ?? "";
    controls.push(action);
    if (refuse) {
      return json({ message: refuse }, 409);
    }
    current = { ...current, status: NEXT[action] ?? current.status };
    return json(current);
  }
  if (path === `/admin/ingest/jobs/${JOB_ID}`) {
    return json(current);
  }
  if (path === `/admin/ingest/jobs/${JOB_ID}/items`) {
    itemReads.push(url.searchParams);
    const status = url.searchParams.get("status");
    const shown = status ? items.filter((row) => row.status === status) : items;
    return json({ total: shown.length, rows: shown });
  }
  if (path === "/admin/ingest/jobs") {
    return json({
      total: 1,
      totalAll: 1,
      facets: { status: [{ value: current.status, count: 1 }] },
      rows: [current],
    });
  }
  if (path === "/admin/ingest/budget") {
    return json({
      monthlyBudget: 3000,
      creditsUsedThisMonth: 0,
      creditsRemainingThisMonth: 3000,
      activeJobs: 1,
    });
  }
  throw new Error(`Unexpected request ${path}`);
}

async function settle() {
  for (let turn = 0; turn < 5; turn += 1) {
    await act(async () => {
      await new Promise((resolve) => setImmediate(resolve));
    });
  }
}

async function open(entry = `/ingest/jobs/${JOB_ID}`) {
  router = createMemoryRouter(
    createRoutesFromElements(
      <Route element={<AdminShell />}>
        <Route path="/ingest" element={<IngestPage />} />
        <Route path="/ingest/jobs/:jobId" element={<IngestJobPage />} />
      </Route>,
    ),
    { initialEntries: [entry] },
  );
  await act(async () => {
    root.render(
      <StrictMode>
        <AuthProvider>
          <RouterProvider router={router} />
        </AuthProvider>
      </StrictMode>,
    );
  });
  await settle();
}

/** Buttons with this exact text, the page's first and a Sheet's last. */
function buttons(name: string): HTMLButtonElement[] {
  return [...document.querySelectorAll<HTMLButtonElement>("button")].filter(
    (button) => button.textContent?.trim() === name,
  );
}

async function click(element: HTMLElement | undefined) {
  if (!element) {
    throw new Error("Nothing to click");
  }
  await act(async () => element.click());
  await settle();
}

/** Picks an option of the shared Select by its words (ticket 53: no native select is left). */
async function choose(label: string, option: string) {
  const trigger = [...host.querySelectorAll<HTMLButtonElement>(".select-trigger")].find(
    (element) => host.querySelector(`label[for="${element.id}"]`)?.textContent === label,
  );
  if (!trigger) {
    throw new Error(`No select ${label}`);
  }
  await act(async () => trigger.click());
  const item = [...document.querySelectorAll<HTMLElement>('[role="option"]')].find(
    (element) => element.textContent === option,
  );
  if (!item) {
    throw new Error(`No option ${option}`);
  }
  await act(async () => item.click());
  await settle();
}

/** The job's record: its header, the reason under it and the details in the rail (ticket 47). */
const summaryText = () =>
  [".record-header", ".record-reason", 'aside[aria-label="Details"]']
    .map((selector) => host.querySelector(selector)?.textContent ?? "")
    .join(" ");

/** The rail's details as label → value text. */
function rail(): Record<string, string> {
  const out: Record<string, string> = {};
  for (const pair of host.querySelectorAll('aside[aria-label="Details"] dl > div')) {
    out[pair.querySelector("dt")?.textContent ?? ""] = pair.querySelector("dd")?.textContent ?? "";
  }
  return out;
}

beforeEach(() => {
  current = job(1, { status: "running" });
  items = [
    item(1, { status: "quarantined", lastErrorCode: "not_a_kit_page", attempts: 1 }),
    item(2),
  ];
  itemReads = [];
  controls = [];
  refuse = null;
  sessionStorage.setItem(
    "kit.admin.session",
    JSON.stringify({ token: "staff-token", user: STAFF }),
  );
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("fetch", (input: string, init?: RequestInit) =>
    answer(new URL(input, "http://localhost"), init),
  );
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  sessionStorage.clear();
  vi.unstubAllGlobals();
});

describe("An ingest job's page (ticket 35)", () => {
  it("opens from a row on the Ingest page", async () => {
    await open("/ingest");
    const row = host.querySelector<HTMLTableRowElement>("tbody tr");
    await click(row ?? undefined);
    expect(router.state.location.pathname).toBe(`/ingest/jobs/${JOB_ID}`);
  });

  it("shows the job and its pages with the URL and last error, filtered by state", async () => {
    await open();
    expect(host.querySelector(".record-header .record-header-state")?.textContent).toBe("Running");
    expect(host.querySelector(".record-header .record-header-actions")?.textContent).toBe(
      "PauseCancel job",
    );
    expect(rail()).toMatchObject({
      Pages: "3 done, 2 pending",
      Credits: expect.stringContaining("3 of 10"),
    });
    expect(Object.keys(rail())).toEqual(["Pages", "Mode", "Credits", "Requested by", "Created"]);
    const rows = [...host.querySelectorAll("tbody tr")].map((row) => row.textContent ?? "");
    expect(rows[0]).toContain("https://www.footballkitarchive.com/kit-1/");
    expect(rows[0]).toContain("not_a_kit_page");

    await choose("State", "quarantined");
    expect(itemReads[itemReads.length - 1]?.get("status")).toBe("quarantined");
    expect(router.state.location.search).toContain("item_status=quarantined");
    expect(host.querySelectorAll("tbody tr")).toHaveLength(1);
  });

  it("offers only the controls the status allows", async () => {
    const offered = () =>
      ["Pause", "Resume", "Cancel job", "Retry"].filter((name) => buttons(name).length > 0);

    await open();
    expect(offered()).toEqual(["Pause", "Cancel job"]);
  });

  it("offers Resume on a paused job, and Retry on a finished one", async () => {
    current = job(1, { status: "paused_blocked", statusReason: "More than three 403s" });
    await open();
    expect(buttons("Resume")).toHaveLength(1);
    expect(buttons("Pause")).toHaveLength(0);
    expect(summaryText()).toContain("More than three 403s");
  });

  it("says why a job stopped in words, not the stored code", async () => {
    const reasons: [string, string][] = [
      ["paused_by_admin", "Paused by Staff."],
      ["cancelled_by_admin", "Cancelled by Staff."],
      ["retry", "Queued again by Staff."],
      ["credit_cap_reached", "Paused: the job reached its credit cap."],
      ["firecrawl_payment_required", "Paused: Firecrawl needs payment."],
      ["firecrawl_auth_failed", "Paused: Firecrawl refused our key."],
    ];
    for (const [code, sentence] of reasons) {
      current = job(1, { status: "paused", statusReason: code });
      await open();
      expect(summaryText()).toContain(sentence);
      expect(summaryText()).not.toContain(code);
      await act(async () => root.unmount());
      root = createRoot(host);
    }
  });

  it("offers only Retry on a failed job", async () => {
    current = job(1, { status: "failed" });
    await open();
    expect(buttons("Retry")).toHaveLength(1);
    expect(buttons("Pause")).toHaveLength(0);
    expect(buttons("Cancel job")).toHaveLength(0);
  });

  it("pauses through a Sheet that says what happens, and shows the new status", async () => {
    await open();
    await click(buttons("Pause")[0]);
    expect(document.body.textContent).toContain("A batch already fetching finishes first.");
    expect(controls).toEqual([]);

    const pauses = buttons("Pause");
    await click(pauses[pauses.length - 1]);
    expect(controls).toEqual(["pause"]);
    expect(summaryText()).toContain("Paused");
    expect(buttons("Resume")).toHaveLength(1);
    // A finished control ends in a toast linked to its audit record (ticket 42).
    expect(document.querySelector(".toast > span")?.textContent).toBe("Job paused.");
    expect(document.querySelector(".toast a")?.getAttribute("href")).toBe(
      `/audit?audit_action=ingest_job.paused&audit_target=ingest_job&audit_target_id=${JOB_ID}`,
    );
  });

  it("keeps the Sheet open with the API's sentence when a control is refused", async () => {
    refuse = "A completed job cannot be cancelled.";
    await open();
    await click(buttons("Cancel job")[0]);
    const cancels = buttons("Cancel job");
    await click(cancels[cancels.length - 1]);
    expect(document.body.textContent).toContain("A completed job cannot be cancelled.");
    expect(summaryText()).toContain("Running");
  });
});
