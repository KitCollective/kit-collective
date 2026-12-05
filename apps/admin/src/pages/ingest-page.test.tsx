// @vitest-environment jsdom
import type { AdminIngestBudget, AdminIngestJobRow, IdentityMe } from "@kit/api-contract";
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

let reads: URLSearchParams[];
let rows: AdminIngestJobRow[];
let budget: AdminIngestBudget;
let failing: boolean;
let host: HTMLElement;
let root: Root;
let router: ReturnType<typeof createMemoryRouter>;

async function answer(url: URL): Promise<Response> {
  const path = url.pathname.replace(/^.*\/v1/, "");
  if (path === "/identity/me") {
    return json(STAFF);
  }
  if (path === "/admin/reports") {
    return json({ total: 0, rows: [] });
  }
  if (path === "/admin/ingest/jobs") {
    reads.push(url.searchParams);
    if (failing) {
      return json({ message: "It is down." }, 503);
    }
    const status = url.searchParams.get("status");
    const shown = status ? rows.filter((row) => row.status === status) : rows;
    const statuses = new Map<string, number>();
    for (const row of rows) {
      statuses.set(row.status, (statuses.get(row.status) ?? 0) + 1);
    }
    return json({
      total: shown.length,
      totalAll: rows.length,
      facets: { status: [...statuses].map(([value, count]) => ({ value, count })) },
      rows: shown,
    });
  }
  if (path === "/admin/ingest/budget") {
    return json(budget);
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

async function open(entry = "/ingest") {
  router = createMemoryRouter(
    createRoutesFromElements(
      <Route element={<AdminShell />}>
        <Route path="/ingest" element={<IngestPage />} />
        <Route path="/stamdata" element={<p>Master data</p>} />
        <Route path="/ingest/jobs/:id" element={<p>A job</p>} />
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

const lastRead = () => reads[reads.length - 1];
const bodyRows = () => [...host.querySelectorAll<HTMLTableRowElement>("tbody > tr")];
const text = () => host.textContent ?? "";

/** Opens a filter from the Filter button and toggles one of its values. */
async function pick(filter: string, value: string) {
  const byText = (selector: string, name: string) =>
    [...document.querySelectorAll<HTMLButtonElement>(selector)].find(
      (element) => element.textContent?.trim() === name,
    );
  for (const [selector, name] of [
    ["button", "Filter"],
    ['[role="menuitem"]', filter],
    ['[role="menuitemcheckbox"]', value],
  ] as const) {
    const element = byText(selector, name);
    if (!element) {
      throw new Error(`Nothing to click: ${name}`);
    }
    await act(async () => element.click());
    await settle();
  }
}

beforeEach(() => {
  reads = [];
  rows = [
    job(1),
    job(2, {
      scope: { kind: "url", url: "https://www.footballkitarchive.com/a-kit-1/" },
      status: "paused_blocked",
      statusReason: "More than three 403s in a batch",
      items: { quarantined: 1 },
      maxCredits: null,
      creditsUsed: 1,
    }),
  ];
  budget = {
    monthlyBudget: 3000,
    creditsUsedThisMonth: 40,
    creditsRemainingThisMonth: 2960,
    activeJobs: 1,
  };
  failing = false;
  sessionStorage.setItem(
    "kit.admin.session",
    JSON.stringify({ token: "staff-token", user: STAFF }),
  );
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("fetch", (input: string) => answer(new URL(input, "http://localhost")));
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

describe("The Ingest place (ticket 34)", () => {
  it("is a Catalog place in the rail, and opens the Ingest page", async () => {
    // Admin 2.0 (ticket 41): the rail replaced the place menu.
    await open("/stamdata");
    const ingest = host.querySelector<HTMLAnchorElement>(
      'nav[aria-label="Admin places"] a[data-place="Ingest"]',
    );
    expect(ingest?.closest("section")?.querySelector("h2")?.textContent).toBe("Catalog");
    await act(async () => ingest?.click());
    await settle();
    expect(router.state.location.pathname).toBe("/ingest");
  });

  it("shows the month's credits above the jobs", async () => {
    await open();
    const panel = host.querySelector('section[aria-label="Credit budget"]')?.textContent ?? "";
    expect(panel).toContain("2960 credits");
    expect(panel).toContain("40 credits");
    expect(panel).toContain("3000 credits");
  });

  it("says when no budget is set", async () => {
    budget = { ...budget, monthlyBudget: null, creditsRemainingThisMonth: null };
    await open();
    expect(text()).toContain("No budget set");
  });

  it("lists each job's scope, status and reason, pages by state, credits and who asked", async () => {
    await open();
    const [first, second] = bodyRows().map((row) => row.textContent ?? "");
    expect(first).toContain("2 clubs");
    expect(first).toContain("Running");
    expect(first).toContain("3 done, 2 pending");
    expect(first).toContain("3 of 10");
    expect(first).toContain("Signed API");
    expect(second).toContain("https://www.footballkitarchive.com/a-kit-1/");
    expect(second).toContain("Paused (blocked)");
    expect(second).toContain("More than three 403s in a batch");
    expect(second).toContain("1 quarantined");
  });

  it("filters by status with counts, in the address (ticket 47)", async () => {
    await open();
    await pick("Status", "Paused (blocked)1");
    expect(lastRead()?.get("status")).toBe("paused_blocked");
    expect(router.state.location.search).toContain("status=paused_blocked");
    expect(bodyRows()).toHaveLength(1);
    expect(host.querySelector(".record-count")?.textContent).toBe("1–1 of 1 · filtered from 2");
    expect(host.querySelector("#ingest-status")).toBeNull();

    await pick("Status", "Paused (blocked)1");
    expect(lastRead()?.has("status")).toBe(false);
  });

  it("opens a job from its row", async () => {
    await open();
    await act(async () => bodyRows()[0]?.click());
    await settle();
    expect(router.state.location.pathname).toMatch(/^\/ingest\/jobs\//);
  });

  it("says when there are no jobs", async () => {
    rows = [];
    await open();
    expect(text()).toContain("No ingest jobs");
    expect(text()).not.toContain("Could not be loaded.");
  });

  it("switches Jobs, Issues, Coverage and Mappings with a Segmented control (ticket 47)", async () => {
    await open("/ingest?status=paused_blocked");
    const options = () =>
      [...host.querySelectorAll<HTMLButtonElement>(".segmented-option")].map((option) => [
        option.textContent,
        option.getAttribute("aria-pressed"),
      ]);
    expect(options()).toEqual([
      ["Jobs", "true"],
      ["Issues", "false"],
      ["Coverage", "false"],
      ["Mappings", "false"],
    ]);
    expect(host.querySelector(".chip-group")).toBeNull();
    const issues = [...host.querySelectorAll<HTMLButtonElement>(".segmented-option")].find(
      (option) => option.textContent === "Issues",
    );
    await act(async () => issues?.click());
    await settle();
    // A view keeps none of the other view's filters.
    expect(router.state.location.search).toBe("?view=issues");
  });

  it("shows the budget as label over value, not tiles (ticket 47)", async () => {
    await open();
    const panel = host.querySelector('section[aria-label="Credit budget"]');
    expect(panel?.classList.contains("summary-panel")).toBe(false);
    expect(panel?.querySelector(".stats-row")).toBeNull();
    const details = [...(panel?.querySelectorAll("dl.ingest-budget > div") ?? [])].map((pair) => [
      pair.querySelector("dt")?.textContent,
      pair.querySelector("dd")?.textContent,
    ]);
    expect(details).toEqual([
      ["Remaining this month", "2960 credits"],
      ["Used this month", "40 credits"],
      ["Monthly budget", "3000 credits"],
      ["Active jobs", String(budget.activeJobs)],
    ]);
  });

  it("does not look empty when the jobs could not be read", async () => {
    failing = true;
    await open();
    expect(host.querySelector(".data-table-message")?.textContent).toContain("It is down.");
    expect(text()).not.toContain("No ingest jobs");
  });
});
