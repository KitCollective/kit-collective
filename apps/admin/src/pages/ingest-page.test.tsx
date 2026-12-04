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
    return json({ total: shown.length, rows: shown });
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

async function choose(label: string, value: string) {
  const select = [...host.querySelectorAll<HTMLSelectElement>("select")].find(
    (element) => host.querySelector(`label[for="${element.id}"]`)?.textContent === label,
  );
  if (!select) {
    throw new Error(`No select ${label}`);
  }
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")?.set?.call(select, value);
    select.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await settle();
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
  it("is in the place menu beside Master Data and User Data, and opens the Ingest page", async () => {
    await open("/stamdata");
    const menu = host.querySelector<HTMLButtonElement>('button[aria-label^="Open place menu"]');
    if (!menu) {
      throw new Error("No place menu");
    }
    await act(async () => menu.click());
    await settle();
    const tiles = [...document.querySelectorAll<HTMLElement>(".place-tile")];
    expect(tiles.map((tile) => tile.textContent?.trim())).toEqual([
      "Master Data",
      "User Data",
      "Ingest",
    ]);
    await act(async () => tiles[2]?.click());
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

  it("filters by status in the address", async () => {
    await open();
    await choose("Status", "paused_blocked");
    expect(lastRead()?.get("status")).toBe("paused_blocked");
    expect(router.state.location.search).toContain("status=paused_blocked");
    expect(bodyRows()).toHaveLength(1);

    await choose("Status", "");
    expect(lastRead()?.has("status")).toBe(false);
  });

  it("says when there are no jobs", async () => {
    rows = [];
    await open();
    expect(text()).toContain("No ingest jobs");
    expect(text()).not.toContain("Could not be loaded.");
  });

  it("does not look empty when the jobs could not be read", async () => {
    failing = true;
    await open();
    expect(text()).toContain("Could not be loaded.");
    expect(text()).not.toContain("No ingest jobs");
  });
});
