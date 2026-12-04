// @vitest-environment jsdom
import type {
  AdminIngestCoverageDrill,
  AdminIngestCoverageRow,
  IdentityMe,
} from "@kit/api-contract";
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
import { IngestCoveragePage } from "./IngestCoveragePage.js";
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

const INVERNESS = "00000000-0000-4000-9500-000000000001";

const ROW: AdminIngestCoverageRow = {
  organizationId: INVERNESS,
  kind: "club",
  name: "Inverness Caledonian Thistle",
  countryIso: "GB-SCT",
  kitsFound: 3,
  kitsIngested: 1,
  kitsWithImage: 1,
  kitsInMasterData: 1,
  pagesFailed: 1,
  lastFetchedAt: "2026-12-04T10:00:00.000Z",
  pagesWaiting: 1,
  seasonsMissing: ["2010/11"],
};

const DRILL: AdminIngestCoverageDrill = {
  organization: {
    id: INVERNESS,
    kind: "club",
    name: "Inverness Caledonian Thistle",
    countryIso: "GB-SCT",
  },
  seasons: [
    {
      season: "2010/11",
      kitsFound: 2,
      kitsIngested: 1,
      kitsWithImage: 1,
      kitsInMasterData: 1,
      pagesFailed: 1,
      lastFetchedAt: null,
      competitions: ["Scottish Premier League"],
    },
  ],
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

let reads: URLSearchParams[];
let starts: unknown[];
let host: HTMLElement;
let root: Root;
let router: ReturnType<typeof createMemoryRouter>;

async function answer(url: URL, init?: RequestInit): Promise<Response> {
  const path = url.pathname.replace(/^.*\/v1/, "");
  if (path === "/identity/me") {
    return json(STAFF);
  }
  if (path === "/admin/reports") {
    return json({ total: 0, rows: [] });
  }
  if (path === "/admin/ingest/budget") {
    return json({
      monthlyBudget: 3000,
      creditsUsedThisMonth: 0,
      creditsRemainingThisMonth: 3000,
      activeJobs: 0,
    });
  }
  if (path === "/admin/ingest/coverage") {
    reads.push(url.searchParams);
    return json({ total: 1, rows: [ROW] });
  }
  if (path === `/admin/ingest/coverage/${INVERNESS}`) {
    return json(DRILL);
  }
  if (path === "/admin/ingest/jobs" && init?.method === "POST") {
    const body: unknown = JSON.parse(String(init.body));
    starts.push(body);
    if (typeof body === "object" && body !== null && "dryRun" in body && body.dryRun) {
      return json({
        pages: 2,
        creditsEstimated: 2,
        maxCredits: null,
        creditsRemainingThisMonth: 3000,
        refusal: null,
      });
    }
    return json(
      {
        id: "00000000-0000-4000-9500-000000000009",
        scope: { kind: "clubs", orgIds: [INVERNESS] },
        mode: "fetch",
        status: "queued",
        statusReason: null,
        items: { pending: 2 },
        itemTotal: 2,
        creditsUsed: 0,
        creditsEstimated: 2,
        maxCredits: null,
        requestedBy: STAFF.id,
        requestedByEmail: STAFF.email,
        createdAt: "2026-12-04T11:00:00.000Z",
        startedAt: null,
        finishedAt: null,
      },
      201,
    );
  }
  if (path === "/admin/ingest/jobs") {
    return json({ total: 0, rows: [] });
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

async function open(entry = "/ingest?view=coverage") {
  router = createMemoryRouter(
    createRoutesFromElements(
      <Route element={<AdminShell />}>
        <Route path="/ingest" element={<IngestPage />} />
        <Route path="/ingest/coverage/:organizationId" element={<IngestCoveragePage />} />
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

function buttons(name: string): HTMLButtonElement[] {
  return [...document.querySelectorAll<HTMLButtonElement>("button")].filter(
    (button) => (button.getAttribute("aria-label") ?? button.textContent?.trim()) === name,
  );
}

async function click(element: HTMLElement | undefined | null) {
  if (!element) {
    throw new Error("Nothing to click");
  }
  await act(async () => element.click());
  await settle();
}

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

const lastRead = () => reads[reads.length - 1];

beforeEach(() => {
  reads = [];
  starts = [];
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

describe("Ingest coverage (ticket 38)", () => {
  it("is a view beside Jobs and Issues, in the address", async () => {
    await open("/ingest");
    await click(buttons("Coverage")[0]);
    expect(router.state.location.search).toContain("view=coverage");
    expect(reads).toHaveLength(1);
  });

  it("lists each club with found, ingested and with image, and says what complete means", async () => {
    await open();
    const row = host.querySelector("tbody tr")?.textContent ?? "";
    expect(row).toContain("Inverness Caledonian Thistle");
    expect(row).toContain("Club · GB-SCT");
    const cells = [...(host.querySelector("tbody tr")?.querySelectorAll("td") ?? [])].map(
      (cell) => cell.textContent,
    );
    expect(cells.slice(1, 4)).toEqual(["3", "1", "1"]);
    expect(host.textContent).toContain(
      "Complete: every kit page found at the source is linked to a kit in master data.",
    );
  });

  it("filters by coverage and kind in the address", async () => {
    await open();
    await choose("Coverage", "missing");
    expect(lastRead()?.get("status")).toBe("missing");
    expect(router.state.location.search).toContain("coverage=missing");
    await choose("Kind", "national_team");
    expect(lastRead()?.get("kind")).toBe("national_team");
  });

  it("opens a club's seasons from its row", async () => {
    await open();
    await click(host.querySelector<HTMLTableRowElement>("tbody tr"));
    expect(router.state.location.pathname).toBe(`/ingest/coverage/${INVERNESS}`);
    const season = host.querySelector("tbody tr")?.textContent ?? "";
    expect(season).toContain("2010/11");
    expect(season).toContain("Scottish Premier League");
  });

  it("starts a job for a row's club with that club already picked", async () => {
    await open();
    await click(buttons("Start job for Inverness Caledonian Thistle")[0]);
    expect(buttons("Remove Inverness Caledonian Thistle")).toHaveLength(1);
    await click(buttons("Check pages and credits")[0]);
    expect(starts[0]).toEqual({
      scope: { kind: "clubs", orgIds: [INVERNESS] },
      mode: "fetch",
      dryRun: true,
    });
    await click(buttons("Start job").at(-1));
    expect(starts).toHaveLength(2);
    expect(router.state.location.search).not.toContain("view=coverage");
  });

  it("starts a job from a club's seasons with that club picked", async () => {
    await open(`/ingest/coverage/${INVERNESS}`);
    await click(buttons("Start job")[0]);
    expect(buttons("Remove Inverness Caledonian Thistle")).toHaveLength(1);
  });
});
