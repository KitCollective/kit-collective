// @vitest-environment jsdom
import type { IdentityMe } from "@kit/api-contract";
import { act, type ReactElement, StrictMode } from "react";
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
import { AccountPage } from "./AccountPage.js";
import { ClubDrillPage } from "./ClubDrillPage.js";
import { ClubSeasonDrillPage } from "./ClubSeasonDrillPage.js";
import { CollectorJerseyDrillPage } from "./CollectorJerseyDrillPage.js";
import { CollectorUserDrillPage } from "./CollectorUserDrillPage.js";
import { KitDrillPage } from "./KitDrillPage.js";
import { LeagueDrillPage } from "./LeagueDrillPage.js";
import { PlayerDrillPage } from "./PlayerDrillPage.js";
import { SeasonDrillPage } from "./SeasonDrillPage.js";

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

const A = "00000000-0000-4000-9000-00000000000a";
const B = "00000000-0000-4000-9000-00000000000b";
const S1 = "00000000-0000-4000-9000-000000000051";
const S2 = "00000000-0000-4000-9000-000000000052";
const name = (which: string) => (which === A ? "Alpha" : "Beta");

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

const entitlement = { live: false, source: null, expires: null, trialUsed: false };
const noRows = { total: 0, rows: [] };

const collector = (which: string) => ({
  id: which,
  email: `${name(which)}@example.com`,
  role: "user",
  jerseyCount: 0,
  adminCount: 2,
  createdAt: "2026-01-01T00:00:00.000Z",
  monogram: "CO",
  handle: "collector_kits",
  entitlement,
  suspended: null,
});

const bodies: Record<string, (which: string) => unknown> = {
  kits: (which) => ({
    id: which,
    label: `Kit ${name(which)}`,
    kitType: "home",
    seasonLabel: `Season ${name(which)}`,
    hasPhoto: false,
    photos: [],
    variants: [],
  }),
  leagues: (which) => ({ id: which, label: name(which), monogram: "LE", seasons: [] }),
  players: (which) => ({
    id: which,
    label: name(which),
    monogram: "PL",
    dateOfBirth: null,
    clubSeasons: [],
  }),
  seasons: (which) => ({ id: which, label: name(which), monogram: "SE" }),
  collectors: (which) => collector(which),
  clubs: (which) => ({
    id: which,
    label: name(which),
    monogram: "CL",
    kind: "club",
    foundedOn: null,
    stadiumName: null,
    stadiumCapacity: null,
    websiteUrl: null,
    validFrom: null,
    validTo: null,
    seasons: [
      { id: S1, label: "2024/25" },
      { id: S2, label: "2023/24" },
    ],
    honours: [],
  }),
};

/** Path parts whose answers wait until released. */
let held: Map<string, () => void>;
let waits: Map<string, Promise<void>>;
let failing: string | null;
let reads: string[];
let host: HTMLElement;
let root: Root;
let router: ReturnType<typeof createMemoryRouter>;

function hold(part: string) {
  waits.set(part, new Promise((resolve) => held.set(part, () => resolve())));
}

function body(path: string): unknown {
  if (path === "/identity/me") {
    return STAFF;
  }
  if (path === "/identity/auth-events" || path.endsWith("/auth-events")) {
    return { events: [] };
  }
  const jersey = path.match(/^\/admin\/collectors\/[^/]+\/jerseys\/([^/]+)$/);
  if (jersey) {
    return {
      id: jersey[1],
      clubLabel: name(jersey[1] ?? ""),
      seasonLabel: "2024/25",
      type: "home",
      size: "m",
      condition: 8,
      photos: [],
      hiddenByStaff: null,
    };
  }
  if (path === "/admin/collectors/jerseys") {
    return { total: 0, totalAll: 0, facets: { visibility: [], state: [] }, rows: [] };
  }
  if (path.endsWith("/jerseys")) {
    return noRows;
  }
  if (path === "/admin/audit") {
    return { ...noRows, totalAll: 0, facets: { action: [], targetType: [], actor: [] } };
  }
  const clubSeason = path.match(/^\/admin\/catalog\/club-seasons\/([^/]+)\/([^/]+)$/);
  if (clubSeason) {
    return {
      clubId: clubSeason[1],
      seasonId: clubSeason[2],
      clubLabel: name(clubSeason[1] ?? ""),
      seasonLabel: clubSeason[2] === S1 ? "2024/25" : "2023/24",
      squadCount: 0,
      squad: [],
      kits: [],
    };
  }
  const one = path.match(/^\/admin\/(?:catalog\/)?([a-z]+)\/([^/]+)$/);
  const make = one?.[1] ? bodies[one[1]] : undefined;
  if (!make || !one?.[2]) {
    throw new Error(`Unexpected request ${path}`);
  }
  return make(one[2]);
}

async function settle() {
  for (let turn = 0; turn < 3; turn += 1) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  }
}

async function release(part: string) {
  held.get(part)?.();
  await settle();
}

async function open(entry: string) {
  const routes: Array<[string, ReactElement]> = [
    ["/account", <AccountPage key="account" />],
    ["/stamdata/kits/:kitId", <KitDrillPage key="kit" />],
    ["/stamdata/leagues/:leagueId", <LeagueDrillPage key="league" />],
    ["/stamdata/players/:playerId", <PlayerDrillPage key="player" />],
    ["/stamdata/seasons/:seasonId", <SeasonDrillPage key="season" />],
    ["/stamdata/clubs/:clubId", <ClubDrillPage key="club" />],
    ["/stamdata/club-seasons/:clubId/:seasonId", <ClubSeasonDrillPage key="club-season" />],
    ["/collectors/:userId", <CollectorUserDrillPage key="collector" />],
    ["/collectors/:userId/jerseys/:jerseyId", <CollectorJerseyDrillPage key="jersey" />],
  ];
  router = createMemoryRouter(
    createRoutesFromElements(
      <Route element={<AdminShell />}>
        {routes.map(([path, element]) => (
          <Route key={path} path={path} element={element} />
        ))}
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

async function go(path: string) {
  await act(async () => router.navigate(path));
  await settle();
}

const text = () => host.querySelector(".drill-page")?.textContent ?? "";

beforeEach(() => {
  held = new Map();
  waits = new Map();
  failing = null;
  reads = [];
  sessionStorage.setItem(
    "kit.admin.session",
    JSON.stringify({ token: "staff-token", user: STAFF }),
  );
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("fetch", async (input: string, init?: RequestInit) => {
    const path = new URL(input, "http://localhost").pathname.replace(/^.*\/v1/, "");
    reads.push(path);
    for (const [part, wait] of waits) {
      if (path.endsWith(part)) {
        await wait;
      }
    }
    if (init?.method === "PATCH") {
      return json({ ...collector(A), role: "admin" });
    }
    return failing && path.endsWith(failing)
      ? json({ message: "It is down." }, 503)
      : json(body(path));
  });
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

describe("Loading", () => {
  it.each([
    ["/account", "/identity/auth-events", "No Auth events"],
    [`/collectors/${A}`, `${A}/auth-events`, "No Auth events"],
    [`/stamdata/leagues/${A}`, A, "No seasons"],
    [`/stamdata/players/${A}`, A, "No club seasons"],
  ])("on %s is not %s empty", async (entry, part, empty) => {
    hold(part);
    await open(entry);
    expect(text()).not.toContain(empty);
    expect(text()).toContain("Loading");
    await release(part);
    expect(text()).toContain(empty);
    expect(text()).not.toContain("Loading");
  });

  // A Collector's jerseys are the shared data table: busy rows while loading, no text (ticket 46).
  it("keeps a Collector's jerseys busy, not empty, while they load", async () => {
    hold("/jerseys");
    await open(`/collectors/${A}`);
    expect(text()).not.toContain("No jerseys");
    expect(host.querySelector('table[aria-busy="true"]')).not.toBeNull();
    await release("/jerseys");
    expect(text()).toContain("No jerseys yet");
    expect(host.querySelector('table[aria-busy="true"]')).toBeNull();
  });

  it("is a skeleton on the club page, not an empty squad", async () => {
    hold(S1);
    await open(`/stamdata/clubs/${A}`);
    expect(text()).not.toContain("No players");
    expect(host.querySelector('[aria-busy="true"]')).not.toBeNull();
    await release(S1);
    expect(text()).toContain("No players");
  });

  it.each([
    [`/stamdata/seasons/${A}`, A],
    [`/stamdata/club-seasons/${A}/${S1}`, S1],
    [`/collectors/${A}/jerseys/${B}`, B],
    [`/collectors/${A}`, A],
  ])("shows on %s", async (entry, part) => {
    hold(part);
    await open(entry);
    expect(text()).toContain("Loading");
    await release(part);
    expect(text()).not.toContain("Loading");
  });
});

describe("A part that could not be read", () => {
  it.each([
    ["/account", "/auth-events", "No Auth events"],
    [`/collectors/${A}`, "/auth-events", "No Auth events"],
  ])("on %s is not empty (%s)", async (entry, part, empty) => {
    failing = part;
    await open(entry);
    expect(host.querySelector(".banner-error")?.textContent).toBe("It is down.");
    expect(text()).not.toContain(empty);
  });

  // The jerseys' table says so in its own body, with Retry (Admin 2.0 · 5, Data table).
  it("says a Collector's jerseys could not be read, in their table, and keeps the rest", async () => {
    failing = "/jerseys";
    await open(`/collectors/${A}`);
    expect(host.querySelector(".data-table-message")?.textContent).toContain("It is down.");
    expect(text()).not.toContain("No jerseys");
    expect(text()).toContain("Grant comp");
  });

  it("does not hide the collector when only the Auth events are down", async () => {
    failing = "/auth-events";
    await open(`/collectors/${A}`);
    expect(text()).toContain("Grant comp");
  });
});

describe("Moving from one record to the next", () => {
  it.each([
    "/stamdata/kits/",
    "/stamdata/leagues/",
    "/stamdata/players/",
    "/stamdata/seasons/",
    "/stamdata/clubs/",
    "/collectors/",
    `/collectors/${A}/jerseys/`,
  ])("on %s never shows the wrong one", async (path) => {
    hold(A);
    await open(`${path}${A}`);
    await go(`${path}${B}`);
    expect(text()).toContain("Beta");
    await release(A);
    expect(text()).toContain("Beta");
    expect(text()).not.toContain("Alpha");
  });

  it("does not keep the one before while the next loads", async () => {
    await open(`/stamdata/kits/${A}`);
    expect(text()).toContain("Alpha");
    hold(B);
    await go(`/stamdata/kits/${B}`);
    expect(text()).not.toContain("Alpha");
    await release(B);
    expect(text()).toContain("Beta");
  });

  it("drops the message of the one before", async () => {
    failing = A;
    await open(`/stamdata/leagues/${A}`);
    expect(host.querySelector(".banner-error")).not.toBeNull();
    await go(`/stamdata/leagues/${B}`);
    expect(host.querySelector(".banner-error")).toBeNull();
    expect(text()).toContain("Beta");
  });
});

describe("A change on the page", () => {
  async function grant() {
    // Staff access sits in the record page's More actions menu (ticket 46).
    const more = host.querySelector<HTMLButtonElement>('button[aria-label="More actions"]');
    await act(async () => more?.click());
    for (const label of ["Grant Staff access", "Grant access"]) {
      const target = [...host.querySelectorAll("button")].find(
        (element) => element.textContent === label,
      );
      await act(async () => target?.click());
    }
    await settle();
  }

  it("shows at once, without reading the collector again", async () => {
    await open(`/collectors/${A}`);
    reads = [];
    await grant();
    // The Staff actions section reads the audit log again; the collector is not read again.
    expect(reads).toEqual([`/admin/collectors/${A}/role`, "/admin/audit"]);
    expect(host.querySelector(".record-rail")?.textContent).toContain("RoleStaff");
  });

  it("does not replace the collector that was opened meanwhile", async () => {
    await open(`/collectors/${A}`);
    hold("/role");
    await grant();
    await go(`/collectors/${B}`);
    await release("/role");
    expect(text()).toContain("Beta@example.com");
    expect(text()).not.toContain("Alpha");
  });
});

describe("The club page's address", () => {
  it("holds the tab and the season", async () => {
    await open(`/stamdata/clubs/${A}`);
    const views = () => [
      ...host.querySelectorAll<HTMLElement>("fieldset.segmented button[aria-pressed]"),
    ];
    expect(host.querySelector("fieldset.segmented legend")?.textContent).toBe("Club records");
    expect(views().map((view) => view.textContent)).toEqual(["Players", "Jerseys", "Honours"]);
    const tab = views().find((element) => element.textContent === "Jerseys");
    await act(async () => tab?.click());
    // The season is the shared Select (ticket 53): open it and pick 2023/24 (S2).
    const season = () => host.querySelector<HTMLButtonElement>("#club-season");
    await act(async () => season()?.click());
    const option = [...document.querySelectorAll<HTMLElement>('[role="option"]')].find(
      (element) => element.textContent === "2023/24",
    );
    await act(async () => option?.click());
    await settle();
    const { pathname, search } = router.state.location;
    await act(async () => root.unmount());
    root = createRoot(host);
    reads = [];
    await open(`${pathname}${search}`);
    expect(
      views()
        .filter((view) => view.getAttribute("aria-pressed") === "true")
        .map((view) => view.textContent),
    ).toEqual(["Jerseys"]);
    expect(season()?.textContent).toBe("2023/24");
    expect(reads.filter((read) => read.includes("club-seasons"))).not.toContain(
      `/admin/catalog/club-seasons/${A}/${S1}`,
    );
  });
});
