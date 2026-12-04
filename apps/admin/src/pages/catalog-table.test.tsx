// @vitest-environment jsdom
import type { AdminStamdataRow, IdentityMe } from "@kit/api-contract";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { createMemoryRouter, Outlet, RouterProvider } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider } from "../auth/AuthProvider.js";
import { ToastProvider } from "../components/Toast.js";
import { MasterDataPage } from "./MasterDataPage.js";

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

const DENMARK = "00000000-0000-4000-9100-000000000045";
const NORWAY = "00000000-0000-4000-9100-000000000047";
const SUPERLIGA = "00000000-0000-4000-9200-000000000001";
const id = (index: number) => `00000000-0000-4000-9000-${String(index).padStart(12, "0")}`;

const ROWS: Record<string, AdminStamdataRow[]> = {
  club: [
    {
      entityType: "club",
      id: id(1),
      label: "FC Copenhagen",
      monogram: "FC",
      countryLabel: "Denmark",
      countryCode: "DK",
    },
    { entityType: "club", id: id(2), label: "Unknown Club", monogram: "UC" },
  ],
  national_team: [
    {
      entityType: "national_team",
      id: id(3),
      label: "Denmark men",
      monogram: "DM",
      countryLabel: "Denmark",
      countryCode: "DK",
    },
    {
      entityType: "national_team",
      id: id(4),
      label: "Norway men",
      monogram: "NM",
      countryLabel: "Norway",
      countryCode: "NO",
      markPath: `/admin/catalog/national-teams/${id(4)}/mark`,
    },
    {
      entityType: "national_team",
      id: id(7),
      label: "Scotland men",
      monogram: "SM",
      countryCode: "GB-SCT",
    },
  ],
  league: [
    {
      entityType: "league",
      id: id(5),
      label: "Superliga",
      monogram: "SU",
      countryLabel: "Denmark",
      countryCode: "DK",
    },
  ],
  player: [
    {
      entityType: "player",
      id: id(6),
      label: "Test Player",
      monogram: "TP",
      countryLabel: "Norway",
      countryCode: "NO",
      dateOfBirth: "1999-04-02",
    },
  ],
};

let reads: URLSearchParams[];
let host: HTMLElement;
let root: Root;
let router: ReturnType<typeof createMemoryRouter>;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

async function answer(url: URL): Promise<Response> {
  const path = url.pathname.replace(/^.*\/v1/, "");
  if (path === "/identity/me") {
    return json(STAFF);
  }
  if (path === "/admin/catalog/stamdata") {
    reads.push(url.searchParams);
    const entityType = url.searchParams.get("entityType") ?? "club";
    const rows = ROWS[entityType] ?? [];
    const teams = entityType === "club" || entityType === "national_team";
    return json({
      total: rows.length,
      totalAll: 120,
      views: teams ? { club: 2, national_team: 2 } : undefined,
      facets: {
        country: [
          { value: DENMARK, label: "Denmark", code: "DK", count: 2 },
          { value: NORWAY, label: "Norway", code: "NO", count: 1 },
        ],
        league:
          entityType === "club" || entityType === "player"
            ? [{ value: SUPERLIGA, label: "Superliga", count: 2 }]
            : undefined,
      },
      rows,
    });
  }
  if (path.endsWith("/mark")) {
    return new Response(new Uint8Array([0x89, 0x50]), { headers: { "content-type": "image/png" } });
  }
  throw new Error(`Unexpected request ${path}`);
}

async function settle() {
  for (let turn = 0; turn < 6; turn += 1) {
    await act(async () => {
      await new Promise((resolve) => setImmediate(resolve));
    });
  }
}

async function open(entry: string) {
  router = createMemoryRouter(
    [
      {
        element: (
          <ToastProvider>
            <Outlet />
          </ToastProvider>
        ),
        children: [
          { path: "/clubs", element: <MasterDataPage table="club" /> },
          { path: "/competitions", element: <MasterDataPage table="league" /> },
          { path: "/players", element: <MasterDataPage table="player" /> },
          { path: "/stamdata/clubs/:clubId", element: <p>Club page</p> },
          { path: "/stamdata/leagues/:leagueId", element: <p>League page</p> },
          { path: "/stamdata/players/:playerId", element: <p>Player page</p> },
        ],
      },
    ],
    { initialEntries: [entry] },
  );
  await act(async () => {
    root.render(
      <AuthProvider>
        <RouterProvider router={router} />
      </AuthProvider>,
    );
  });
  await settle();
}

const last = () => reads[reads.length - 1];
const bodyRows = () => [...host.querySelectorAll<HTMLTableRowElement>("tbody tr[data-row]")];
const headers = () =>
  [...host.querySelectorAll("thead th")].map((th) => th.textContent?.replace(/[↑↓]/g, "").trim());
const button = (name: string) =>
  [...document.querySelectorAll<HTMLButtonElement>("button")].find(
    (element) => (element.getAttribute("aria-label") ?? element.textContent?.trim()) === name,
  );
const views = () =>
  [...host.querySelectorAll(".segmented-option")].map((option) => option.textContent);
const filterButton = () =>
  [...host.querySelectorAll<HTMLButtonElement>(".data-table-filters button")].find(
    (b) => b.textContent === "Filter",
  );
const items = () =>
  [...document.querySelectorAll<HTMLButtonElement>('[role="menu"] button')].map(
    (item) => item.textContent,
  );
const item = (text: string) =>
  [...document.querySelectorAll<HTMLButtonElement>('[role="menu"] button')].find(
    (b) => b.textContent === text,
  );
const flagOf = (element: Element | null | undefined) =>
  element?.querySelector("img.flag")?.getAttribute("src") ?? null;

async function click(element: Element | undefined | null) {
  if (!(element instanceof HTMLElement)) {
    throw new Error("Nothing to click");
  }
  await act(async () => element.click());
  await settle();
}

beforeEach(() => {
  reads = [];
  sessionStorage.setItem(
    "kit.admin.session",
    JSON.stringify({ token: "staff-token", user: STAFF }),
  );
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("fetch", (input: string) => answer(new URL(input, "http://localhost")));
  vi.stubGlobal("URL", Object.assign(URL, { createObjectURL: () => "blob:mark" }));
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

describe("Clubs and teams on the shared data table (ticket 47)", () => {
  it("shows each club as its mark and name over its country with the flag", async () => {
    await open("/clubs");
    expect(last()?.get("entityType")).toBe("club");
    expect(last()?.get("limit")).toBe("25");
    expect(last()?.get("offset")).toBe("0");
    expect(headers()).toEqual(["Club"]);
    const [club, unknown] = bodyRows();
    expect(club?.querySelector(".data-table-primary")?.textContent).toBe("FC Copenhagen");
    expect(club?.querySelector(".data-table-meta")?.textContent).toBe("Denmark");
    expect(flagOf(club?.querySelector(".data-table-meta"))).toMatch(/dk\.svg/);
    expect(club?.querySelector(".monogram-slot")?.textContent).toBe("FC");
    // No country: no flag and no placeholder.
    expect(unknown?.querySelector(".data-table-meta")?.textContent).toBe("No country");
    expect(flagOf(unknown)).toBeNull();
    expect(host.querySelector(".record-count")?.textContent).toBe("1–2 of 2 · filtered from 120");
  });

  it("opens a club's record page", async () => {
    await open("/clubs");
    await click(bodyRows()[0]);
    expect(router.state.location.pathname).toBe(`/stamdata/clubs/${id(1)}`);
  });

  it("switches between Club and National team with counts, in the address, from page one", async () => {
    await open("/clubs?page=2");
    expect(views()).toEqual(["Club2", "National team2"]);
    await click(button("National team2"));
    expect(router.state.location.search).toContain("view=national_team");
    expect(last()?.get("entityType")).toBe("national_team");
    expect(last()?.get("offset")).toBe("0");
    expect(headers()).toEqual(["National team"]);
    await click(button("Club2"));
    expect(router.state.location.search).not.toContain("view=");
    expect(last()?.get("entityType")).toBe("club");
  });

  it("marks a national team with no mark by its flag, and its rows do not open", async () => {
    await open("/clubs?view=national_team");
    const [denmark, norway] = bodyRows();
    const mark = denmark?.querySelector("img.flag--mark");
    expect(mark?.getAttribute("src")).toMatch(/dk\.svg/);
    expect(mark?.getAttribute("width")).toBe("32");
    expect(denmark?.querySelector(".monogram-slot")).toBeNull();
    // A national team with a stored mark shows the mark, not the flag.
    expect(norway?.querySelector("img.flag--mark")).toBeNull();
    expect(norway?.querySelector(".monogram-slot")).not.toBeNull();
    // A country with no name yet is named by its code, never as no country.
    const scotland = bodyRows()[2];
    expect(scotland?.querySelector(".data-table-meta")?.textContent).toBe("GB-SCT");
    expect(flagOf(scotland?.querySelector(".data-table-meta"))).toMatch(/gb-sct\.svg/);
    // There is no national team record page yet: the row stays put.
    await click(denmark);
    expect(router.state.location.pathname).toBe("/clubs");
    expect(denmark?.className).toBe("data-table-row--static");
  });

  it("filters by country with flags and by league, in the address", async () => {
    await open("/clubs");
    await click(filterButton());
    expect(items()).toEqual(["Country", "League"]);
    await click(item("Country"));
    expect(items()).toEqual(["Denmark2", "Norway1"]);
    expect(flagOf(item("Norway1"))).toMatch(/no\.svg/);
    await click(item("Norway1"));
    expect(last()?.get("countryIds")).toBe(NORWAY);
    expect(last()?.get("offset")).toBe("0");
    expect(router.state.location.search).toContain(`country=${NORWAY}`);
    expect(flagOf(button("Country: Norway"))).toMatch(/no\.svg/);

    await click(filterButton());
    await click(item("League"));
    await click(item("Superliga2"));
    expect(last()?.get("leagueIds")).toBe(SUPERLIGA);
    expect(last()?.get("countryIds")).toBe(NORWAY);
    await click(button("Clear all"));
    expect(last()?.has("countryIds")).toBe(false);
    expect(last()?.has("leagueIds")).toBe(false);
  });

  it("offers national teams only the country filter, and keeps a chosen league off them", async () => {
    await open(`/clubs?view=national_team&country=${DENMARK}&league=${SUPERLIGA}`);
    expect(last()?.get("countryIds")).toBe(DENMARK);
    expect(last()?.has("leagueIds")).toBe(false);
    await click(filterButton());
    expect(items()).toEqual(["Country"]);
  });

  it("drops filter values from the address that cannot be ids", async () => {
    await open(`/clubs?country=${DENMARK},denmark&league=superliga`);
    expect(last()?.get("countryIds")).toBe(DENMARK);
    expect(last()?.has("leagueIds")).toBe(false);
  });

  it("searches clubs and teams", async () => {
    await open("/clubs?q=copenhagen");
    expect(last()?.get("q")).toBe("copenhagen");
    expect(host.querySelector("mark")?.textContent).toBe("Copenhagen");
  });
});

describe("Competitions and players on the shared data table (ticket 47)", () => {
  it("shows competitions with a country filter only, and opens their record page", async () => {
    await open(`/competitions?league=${SUPERLIGA}`);
    expect(last()?.get("entityType")).toBe("league");
    expect(last()?.has("leagueIds")).toBe(false);
    expect(views()).toEqual([]);
    expect(headers()).toEqual(["Competition"]);
    expect(flagOf(bodyRows()[0])).toMatch(/dk\.svg/);
    await click(filterButton());
    expect(items()).toEqual(["Country"]);
    await click(bodyRows()[0]);
    expect(router.state.location.pathname).toBe(`/stamdata/leagues/${id(5)}`);
  });

  it("shows players with their birth date, country and league filters, and opens them", async () => {
    await open("/players");
    expect(last()?.get("entityType")).toBe("player");
    expect(headers()).toEqual(["Player", "Born"]);
    expect(bodyRows()[0]?.querySelector(".data-table-mono")?.textContent).toBe("1999-04-02");
    expect(flagOf(bodyRows()[0])).toMatch(/no\.svg/);
    await click(filterButton());
    expect(items()).toEqual(["Country", "League"]);
    await click(bodyRows()[0]);
    expect(router.state.location.pathname).toBe(`/stamdata/players/${id(6)}`);
  });
});
