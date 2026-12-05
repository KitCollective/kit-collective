// @vitest-environment jsdom
import type { IdentityMe } from "@kit/api-contract";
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
import { CollectorsPage } from "./CollectorsPage.js";
import { CollectorUserDrillPage } from "./CollectorUserDrillPage.js";
import { LeagueDrillPage } from "./LeagueDrillPage.js";
import { MasterDataPage } from "./MasterDataPage.js";

const OWNER = "00000000-0000-4000-8000-000000000002";
const COUNTRY = "00000000-0000-4000-9000-000000000001";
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

const id = (index: number) => `00000000-0000-4000-9000-${String(index).padStart(12, "0")}`;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

function page<T>(url: URL, total: number, row: (index: number) => T) {
  const offset = Number(url.searchParams.get("offset"));
  const length = Math.max(0, Math.min(Number(url.searchParams.get("limit")), total - offset));
  return { total, rows: Array.from({ length }, (_, index) => row(offset + index)) };
}

let total: number;
let reads: string[];
/** The reads that opening the page made. */
let openingReads: string[];
let holds: Map<string, Promise<void>>;
let failLists: boolean;
let host: HTMLElement;
let root: Root;
let router: ReturnType<typeof createMemoryRouter>;

async function answer(url: URL): Promise<Response> {
  const path = url.pathname.replace(/^.*\/v1/, "");
  const q = url.searchParams.get("q") ?? "";
  if (path === "/identity/me") {
    return json(STAFF);
  }
  if (path === "/admin/catalog/filter-options") {
    return json({
      countries: [{ id: COUNTRY, label: "Denmark" }],
      leagues: [],
      seasons: [],
      kitTypes: [],
    });
  }
  if (path === `/admin/collectors/${OWNER}`) {
    return json({
      id: OWNER,
      email: "owner@example.com",
      role: "user",
      jerseyCount: 120,
      adminCount: 2,
      createdAt: "2026-01-01T00:00:00.000Z",
      monogram: "OW",
      handle: "owner_kits",
      entitlement: { live: false, source: null, expires: null, trialUsed: false },
      suspended: null,
    });
  }
  if (path === `/admin/collectors/${OWNER}/auth-events`) {
    return json({ events: [] });
  }
  if (path.startsWith("/admin/catalog/leagues/")) {
    return json({ id: id(7), label: "Superliga", monogram: "SU", seasons: [] });
  }
  reads.push(`${path}${url.search}`);
  await holds.get(q);
  if (failLists) {
    return json({ message: "The list is down." }, 503);
  }
  switch (path) {
    case "/admin/collectors":
      // The Collectors table's answer since ticket 43: totals across every Collector and per view.
      return json({
        ...page(url, total, (index) => ({
          id: index === 0 ? OWNER : id(index),
          email: `${q || "row"}-${index}@example.com`,
          role: "user",
          jerseyCount: 0,
          createdAt: "2026-01-01T00:00:00.000Z",
          monogram: "RO",
          handle: `${q || "row"}_${index}`,
          plan: null,
          suspended: false,
        })),
        totalAll: total,
        views: { all: total, plan: 0, suspended: 0 },
        facets: { plan: [], country: [], role: [] },
      });
    case "/admin/collectors/jerseys":
      // The Jerseys list's answer since ticket 46, also for one Collector's (`owner`).
      return json({
        ...page(url, total, (index) => ({
          id: id(index),
          clubLabel: `Club ${index}`,
          seasonLabel: "2024/25",
          type: "home",
          userId: OWNER,
          userEmail: "owner@example.com",
          userHandle: "owner_kits",
          userRole: "user",
          visibility: "visible",
          hiddenByStaff: false,
          createdAt: "2026-01-01T00:00:00.000Z",
        })),
        totalAll: total,
        facets: { visibility: [], state: [] },
      });
    case `/admin/collectors/${OWNER}/jerseys`:
      return json(
        page(url, total, (index) => ({
          id: id(index),
          clubLabel: `Club ${index}`,
          seasonLabel: "2024/25",
          type: "home",
        })),
      );
    case "/admin/auth/events":
    case "/admin/vision/improve":
      return json({ total: 0, rows: [] });
    case "/admin/vision/labels":
      return json({
        total: 0,
        rows: [],
        hitRateCaption: "0 / 0",
      });
    case "/admin/auth/security":
      return json({ total: 0, rows: [] });
    case "/admin/auth/security/refresh":
      return new Response(null, { status: 204 });
    case "/admin/catalog/stamdata":
      // The catalog lists on the shared data table answer all and the filters too (ticket 47).
      return json({
        ...page(url, total, (index) => ({
          entityType: url.searchParams.get("entityType"),
          id: id(index),
          label: `${q || "Row"} ${index}`,
          monogram: "RO",
        })),
        totalAll: total,
        views: { club: total, national_team: total },
        facets: {
          country: [{ value: COUNTRY, label: "Denmark", code: "DK", count: total }],
          league: [],
        },
      });
    default:
      throw new Error(`Unexpected request ${path}`);
  }
}

/** Moves the clock the search waits on, however slow the machine is. */
async function pass(ms: number) {
  await act(async () => vi.advanceTimersByTime(ms));
}

async function settle() {
  for (let turn = 0; turn < 5; turn += 1) {
    await act(async () => {
      await new Promise((resolve) => setImmediate(resolve));
    });
  }
}

async function pause() {
  await pass(400);
  await settle();
}

async function open(entry: string) {
  router = createMemoryRouter(
    createRoutesFromElements(
      <Route element={<AdminShell />}>
        <Route path="/clubs" element={<MasterDataPage table="club" />} />
        <Route path="/stamdata/leagues/:leagueId" element={<LeagueDrillPage />} />
        <Route path="/collectors" element={<CollectorsPage />} />
        <Route path="/collectors/:userId" element={<CollectorUserDrillPage />} />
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
  openingReads = reads;
  reads = [];
}

/** A refresh: the page starts over with nothing but its address. */
async function refresh() {
  const { pathname, search } = router.state.location;
  await act(async () => root.unmount());
  root = createRoot(host);
  await open(`${pathname}${search}`);
}

/** The page's search: in the header, or in the toolbar of the shared data table (ticket 43). */
const field = () =>
  host.querySelector<HTMLInputElement>("header input[type=search]") ??
  host.querySelector<HTMLInputElement>(".data-table-search input[type=search]");

async function type(value: string) {
  const input = field();
  if (!input) {
    throw new Error("No search field");
  }
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

async function press(name: string) {
  // The page's own controls; the rail names the same places.
  const page = host.querySelector("main") ?? host;
  const target = [...page.querySelectorAll<HTMLElement>("button, a")].find(
    (element) => (element.getAttribute("aria-label") ?? element.textContent?.trim()) === name,
  );
  if (!target) {
    throw new Error(`No control ${name}`);
  }
  await act(async () => target.click());
  await settle();
}

const firstRow = () => host.querySelector<HTMLElement>("tbody tr");
const range = () => host.querySelector(".table-pagination .record-count")?.textContent;

async function openFirstRow() {
  await act(async () => firstRow()?.click());
  await settle();
}

async function back() {
  await act(async () => router.navigate(-1));
  await settle();
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  total = 120;
  reads = [];
  holds = new Map();
  failLists = false;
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
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe.each([
  // The Collectors table reads 25 at a time (ticket 43), and so do the catalog lists (ticket 47).
  ["/collectors", "/admin/collectors?limit=25&offset=0&q=row"],
  ["/clubs", "/admin/catalog/stamdata?limit=25&offset=0&entityType=club&q=row"],
])("Search on %s", (entry, read) => {
  it("sends one request after a pause", async () => {
    await open(entry);
    await type("r");
    await pass(50);
    await type("ro");
    await pass(50);
    await type("row ");
    await pass(50);
    expect(reads).toEqual([]);
    await pause();
    expect(reads).toEqual([read]);
    expect(field()?.value).toBe("row ");
    // Typing is not a step that Back goes through.
    expect(router.state.historyAction).toBe("REPLACE");
  });

  it("never shows a slower earlier answer", async () => {
    let release = () => {};
    holds.set("slow", new Promise((resolve) => (release = () => resolve())));
    await open(entry);
    await type("slow");
    await pause();
    await type("fast");
    await pause();
    expect(firstRow()?.textContent).toContain("fast");
    release();
    await settle();
    expect(firstRow()?.textContent).toContain("fast");
  });

  it("returns to page one with one request", async () => {
    await open(entry);
    await press("Next");
    reads = [];
    await type("row");
    await pause();
    expect(reads).toEqual([read]);
    expect(range()).toContain("1–25 of 120");
  });

  it("is dropped when the place or the table is left before the pause", async () => {
    await open(entry);
    await type("row");
    await act(async () => router.navigate(entry === "/collectors" ? "/clubs" : "/collectors"));
    await pause();
    expect(reads.join()).not.toContain("q=row");
    expect(field()?.value).toBe("");
  });
});

describe("Search belongs to one table", () => {
  it("does not follow from Master Data to User Data, or to the next table", async () => {
    await open("/clubs");
    await type("row");
    await pause();
    await act(async () => router.navigate("/collectors"));
    await settle();
    expect(field()?.value).toBe("");
    expect(reads.at(-1)).toBe("/admin/collectors?limit=25&offset=0");

    await type("row");
    await pause();
    await press("Jerseys");
    expect(field()?.value).toBe("");
    expect(reads.at(-1)).toBe("/admin/collectors/jerseys?limit=50&offset=0");
  });

  // Auth events and Auth security moved to the Security place with its own search (ticket 49).
  it.each(["Vision labels", "Vision improve"])("has no field on %s", async (table) => {
    await open("/collectors?q=row");
    expect(field()).not.toBeNull();
    await press(table);
    expect(field()).toBeNull();
    expect(reads.join()).not.toContain("q=");
  });

  it("sends no search to a table without one, whatever the address says", async () => {
    await open("/collectors?table=vision-labels&q=row");
    expect(openingReads).toContain("/admin/vision/labels?limit=50&offset=0");
    expect(openingReads.join()).not.toContain("q=");
    expect(field()).toBeNull();
  });

  // The catalog's Club and National team are views of one list and keep the search, as the
  // Collectors views do (ticket 47); the old Master Data tables were separate lists.
  it("drops what was typed on /collectors when the table changes to Jerseys", async () => {
    await open("/collectors");
    await type("row");
    await press("Jerseys");
    await pause();
    expect(field()?.value).toBe("");
    expect(reads.join()).not.toContain("q=");

    await type("row");
    await pause();
    expect(reads.at(-1)).toContain("q=row");
    await press("Users");
    expect(field()?.value).toBe("");
    expect(reads.at(-1)).not.toContain("q=");
  });

  it("empties with Clear search", async () => {
    total = 0;
    await open("/clubs?q=nobody");
    await press("Clear search");
    expect(field()?.value).toBe("");
    expect(reads).toHaveLength(1);
    expect(reads[0]).not.toContain("q=");
  });

  // A Collector's page has one field: their jerseys' table's, which starts empty (ticket 46).
  it("has only the jerseys' own field on a Collector's page", async () => {
    await open(`/collectors/${OWNER}`);
    expect(host.querySelector("header input[type=search]")).toBeNull();
    expect(field()?.closest(".record-section")?.textContent).toContain("Jerseys");
    expect(field()?.value).toBe("");
  });

  it("says a search matched nothing, not that there are no users", async () => {
    total = 0;
    await open("/collectors?q=nobody");
    expect(firstRow()?.textContent).toContain("No collectors match “nobody”");
    await press("Jerseys");
    expect(firstRow()?.textContent).toContain("No jerseys yet");
  });
});

describe("The address holds the view", () => {
  it("keeps table, page and search over a refresh", async () => {
    await open("/collectors");
    await press("Jerseys");
    await type("row");
    await pause();
    await press("Next");
    await refresh();
    expect(range()).toBe("51–100 of 120 jerseys");
    expect(field()?.value).toBe("row");
  });

  it("keeps the Vision filters over a refresh", async () => {
    await open("/collectors");
    await press("Vision labels");
    await press("Alias");
    await press("Edited");
    await refresh();
    const pressed = [...host.querySelectorAll('[aria-pressed="true"]')].map(
      (element) => element.textContent,
    );
    expect(pressed).toEqual(["Vision labels", "Alias", "Edited"]);
  });

  it("keeps the Master Data view, page and filters over a refresh", async () => {
    await open("/clubs");
    await press("National team120");
    await press("Filter");
    await press("Country");
    reads = [];
    await press("Denmark120");
    expect(reads).toHaveLength(1);
    await press("Next");
    await refresh();
    expect(range()).toBe("26–50 of 120");
    await press("Next");
    expect(reads.at(-1)).toContain(`countryIds=${COUNTRY}`);
    expect(reads.at(-1)).toContain("entityType=national_team");
    expect(host.querySelector(".filter-token-values")?.textContent).toBe("CountryDenmark");
  });

  it("goes back from a drill to the same view, with the browser and with the Back link", async () => {
    await open("/collectors");
    await type("row");
    await pause();
    await press("Next");
    await press("Previous");
    for (const leave of [back, () => press("Back")]) {
      await openFirstRow();
      expect(router.state.location.pathname).toBe(`/collectors/${OWNER}`);
      await leave();
      expect(field()?.value).toBe("row");
      expect(firstRow()?.textContent).toContain("row-0@example.com");
      expect(router.state.location.search).toContain("q=row");
    }
  });

  it("keeps the page of a collector's jerseys over a refresh", async () => {
    await open(`/collectors/${OWNER}`);
    await press("Next");
    await refresh();
    expect(range()).toBe("26–50 of 120");
  });

  it("goes back through pages, and to the search before", async () => {
    await open("/collectors");
    await press("Next");
    await back();
    expect(range()).toBe("1–25 of 120");

    await type("row");
    await pause();
    await press("Vision labels");
    await back();
    expect(field()?.value).toBe("row");
  });

  it.each(["?page=0", "?page=-2", "?page=x", "?page=1e1", "?page=99999999999", "?table=nope"])(
    "reads the first page for %s",
    async (search) => {
      await open(`/collectors${search}`);
      expect(range()).toBe("1–25 of 120");
    },
  );
});

describe("A list that could not be read", () => {
  it.each(["/collectors", "/clubs"])("does not look empty on %s", async (entry) => {
    failLists = true;
    await open(entry);
    // The shared data table says it in its body with Retry (ticket 43); the old tables in a banner.
    const message =
      host.querySelector("tbody [role=alert] span") ?? host.querySelector(".banner-error");
    expect(message?.textContent).toBe("The list is down.");
    expect(firstRow()?.textContent).not.toMatch(/No |yet|match/);
  });
});
