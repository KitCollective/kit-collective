// @vitest-environment jsdom
import type { AdminIngestJobRow, AdminIngestStartPreview, IdentityMe } from "@kit/api-contract";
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

const INVERNESS = "00000000-0000-4000-9200-000000000001";

let rows: AdminIngestJobRow[];
let jobReads: number;
let starts: unknown[];
let preview: AdminIngestStartPreview;
let refuseStart: string | null;
let host: HTMLElement;
let root: Root;

async function answer(url: URL, init?: RequestInit): Promise<Response> {
  const path = url.pathname.replace(/^.*\/v1/, "");
  if (path === "/identity/me") {
    return json(STAFF);
  }
  if (path === "/admin/reports") {
    return json({ total: 0, rows: [] });
  }
  if (path === "/admin/ingest/organizations") {
    const q = (url.searchParams.get("q") ?? "").toLowerCase();
    const all = [
      { id: INVERNESS, kind: "club", name: "Inverness Caledonian Thistle", countryIso: "GB-SCT" },
    ];
    return json({ rows: all.filter((row) => row.name.toLowerCase().includes(q)) });
  }
  if (path === "/admin/ingest/jobs" && init?.method === "POST") {
    const body: unknown = JSON.parse(String(init.body));
    starts.push(body);
    if (typeof body === "object" && body !== null && "dryRun" in body && body.dryRun) {
      return json(preview);
    }
    if (refuseStart) {
      return json({ message: refuseStart }, 422);
    }
    const started = job(9, {
      status: "queued",
      requestedBy: STAFF.id,
      requestedByEmail: STAFF.email,
      scope: { kind: "clubs", orgIds: [INVERNESS] },
    });
    rows = [started, ...rows];
    return json(started, 201);
  }
  if (path === "/admin/ingest/jobs") {
    jobReads += 1;
    return json({ total: rows.length, totalAll: rows.length, facets: { status: [] }, rows });
  }
  if (path === "/admin/ingest/budget") {
    return json({
      monthlyBudget: 3000,
      creditsUsedThisMonth: 0,
      creditsRemainingThisMonth: 3000,
      activeJobs: 0,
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

async function open() {
  const router = createMemoryRouter(
    createRoutesFromElements(
      <Route element={<AdminShell />}>
        <Route path="/ingest" element={<IngestPage />} />
      </Route>,
    ),
    { initialEntries: ["/ingest"] },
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

function buttons(name: string): HTMLButtonElement[] {
  return [...document.querySelectorAll<HTMLButtonElement>("button")].filter(
    (button) => (button.getAttribute("aria-label") ?? button.textContent?.trim()) === name,
  );
}

/** The Sheet's Start job, not the page's. */
const sheetStart = () => buttons("Start job")[1];

async function click(element: HTMLElement | undefined) {
  if (!element) {
    throw new Error("Nothing to click");
  }
  await act(async () => element.click());
  await settle();
}

async function type(id: string, value: string) {
  const input = document.querySelector<HTMLInputElement>(`#${id}`);
  if (!input) {
    throw new Error(`No input ${id}`);
  }
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
    // The name search waits until typing stops.
    await new Promise((resolve) => setTimeout(resolve, 300));
  });
  await settle();
}

async function pickInverness() {
  await type("ingest-org-search", "inver");
  await click(buttons("Add Inverness Caledonian Thistle")[0]);
}

beforeEach(() => {
  rows = [job(1, { status: "completed" })];
  jobReads = 0;
  starts = [];
  preview = {
    pages: 2,
    creditsEstimated: 2,
    maxCredits: null,
    creditsRemainingThisMonth: 3000,
    refusal: null,
  };
  refuseStart = null;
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

describe("Start job on the Ingest page (ticket 36)", () => {
  it("checks a club's pages and credits, then starts the job and shows it", async () => {
    await open();
    await click(buttons("Start job")[0]);
    expect(sheetStart()?.disabled).toBe(true);
    expect(buttons("Check pages and credits")[0]?.disabled).toBe(true);

    await pickInverness();
    expect(buttons("Remove Inverness Caledonian Thistle")).toHaveLength(1);
    await click(buttons("Check pages and credits")[0]);
    expect(starts).toEqual([
      { scope: { kind: "clubs", orgIds: [INVERNESS] }, mode: "fetch", dryRun: true },
    ]);
    expect(document.body.textContent).toContain(
      "2 pages, 2 credits. 3000 credits remain this month.",
    );
    expect(sheetStart()?.disabled).toBe(false);

    const readsBefore = jobReads;
    await click(sheetStart());
    expect(starts[1]).toEqual({
      scope: { kind: "clubs", orgIds: [INVERNESS] },
      mode: "fetch",
      dryRun: false,
    });
    expect(jobReads).toBeGreaterThan(readsBefore);
    expect(host.querySelector("tbody tr")?.textContent).toContain(STAFF.email);
    // Ticket 42: the start ends in a toast linked to the new job's audit record.
    expect(document.querySelector(".toast > span")?.textContent).toBe("Job started.");
    expect(document.querySelector(".toast a")?.getAttribute("href")).toBe(
      `/audit?audit_action=ingest_job.started&audit_target=ingest_job&audit_target_id=${job(9).id}`,
    );
  });

  it("will not start what the check refused, and says why", async () => {
    preview = { ...preview, maxCredits: 1, refusal: "This job needs 2 credits; its cap is 1." };
    await open();
    await click(buttons("Start job")[0]);
    await pickInverness();
    await type("ingest-cap", "1");
    await click(buttons("Check pages and credits")[0]);
    expect(starts[0]).toMatchObject({ maxCredits: 1, dryRun: true });
    expect(document.body.textContent).toContain("This job needs 2 credits; its cap is 1.");
    expect(sheetStart()?.disabled).toBe(true);
  });

  it("asks for a new check when what would be started changes", async () => {
    await open();
    await click(buttons("Start job")[0]);
    await pickInverness();
    await click(buttons("Check pages and credits")[0]);
    expect(sheetStart()?.disabled).toBe(false);
    await type("ingest-season-from", "2010/11");
    expect(sheetStart()?.disabled).toBe(true);
  });

  it("needs both seasons for a season range", async () => {
    await open();
    await click(buttons("Start job")[0]);
    // The scope is a Select since ticket 42.
    await click(document.querySelector<HTMLButtonElement>("#ingest-scope") ?? undefined);
    const range = [...document.querySelectorAll<HTMLElement>('[role="option"]')].find(
      (option) => option.textContent === "Season range",
    );
    await click(range);
    await type("ingest-season-from", "2009/10");
    expect(buttons("Check pages and credits")[0]?.disabled).toBe(true);
    await type("ingest-season-to", "2010/11");
    await click(buttons("Check pages and credits")[0]);
    expect(starts[0]).toEqual({
      scope: { kind: "season_range", from: "2009/10", to: "2010/11" },
      mode: "fetch",
      dryRun: true,
    });
  });

  it("keeps the Sheet open with the API's sentence when the start is refused", async () => {
    refuseStart = "This job needs 2 credits; 1 remain this month.";
    await open();
    await click(buttons("Start job")[0]);
    await pickInverness();
    await click(buttons("Check pages and credits")[0]);
    await click(sheetStart());
    expect(document.body.textContent).toContain("This job needs 2 credits; 1 remain this month.");
    expect(sheetStart()).toBeDefined();
  });
});
