// @vitest-environment jsdom
import type {
  AdminClubDrill,
  AdminClubSeasonDrill,
  AdminKitFetchLatest,
  AdminLeagueDrill,
  AdminPlayerDrill,
  AdminSeasonDrill,
  IdentityMe,
} from "@kit/api-contract";
import { act, type ReactElement } from "react";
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
import { ClubDrillPage } from "./ClubDrillPage.js";
import { ClubSeasonDrillPage } from "./ClubSeasonDrillPage.js";
import { LeagueDrillPage } from "./LeagueDrillPage.js";
import { PlayerDrillPage } from "./PlayerDrillPage.js";
import { SeasonDrillPage } from "./SeasonDrillPage.js";

// Ticket 47: the catalog drill pages use the record layout (docs/design-system.md, Revision
// 2026-12-04): a header with the identity, a main column and a right rail of label-over-value
// details.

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

const ID = "00000000-0000-4000-9000-00000000000a";
const SEASON = "00000000-0000-4000-9000-000000000051";

/** What the fake API answers: the contract's own shapes. */
type FakeAnswer =
  | IdentityMe
  | AdminLeagueDrill
  | AdminPlayerDrill
  | AdminSeasonDrill
  | AdminClubDrill
  | AdminClubSeasonDrill
  | AdminKitFetchLatest;

/** The fake API's answer per path. */
const answers: Record<string, FakeAnswer> = {
  "/identity/me": STAFF,
  [`/admin/catalog/leagues/${ID}`]: {
    id: ID,
    label: "Superliga",
    countryLabel: "Denmark",
    monogram: "SU",
    seasons: [{ id: SEASON, label: "2024/25" }],
  },
  [`/admin/catalog/players/${ID}`]: {
    id: ID,
    label: "Kasper Dolberg",
    monogram: "KD",
    dateOfBirth: "1997-10-06",
    countryLabel: "Denmark",
    clubSeasons: [{ clubLabel: "Ajax", seasonLabel: "2024/25", squadNumber: 9 }],
  },
  [`/admin/catalog/seasons/${ID}`]: {
    id: ID,
    label: "2024/25",
    leagueLabel: "Superliga",
    monogram: "SE",
  },
  [`/admin/catalog/clubs/${ID}`]: {
    id: ID,
    label: "FC København",
    countryLabel: "Denmark",
    monogram: "FC",
    kind: "club",
    currentLeagueLabel: "Superliga",
    foundedOn: "1992-07-01",
    stadiumName: "Parken",
    stadiumCapacity: 38065,
    websiteUrl: null,
    validFrom: null,
    validTo: null,
    seasons: [{ id: SEASON, label: "2024/25" }],
    honours: [],
  },
  [`/admin/catalog/clubs/${ID}/seasons/${SEASON}/kits/fetch`]: { run: null },
  [`/admin/catalog/club-seasons/${ID}/${SEASON}`]: {
    clubId: ID,
    seasonId: SEASON,
    clubLabel: "FC København",
    seasonLabel: "2024/25",
    squadCount: 0,
    squad: [],
    kits: [],
  },
};

let host: HTMLElement;
let root: Root;

const json = (body: unknown) =>
  new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json" },
  });

async function settle() {
  for (let turn = 0; turn < 3; turn += 1) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  }
}

async function open(entry: string) {
  const routes: Array<[string, ReactElement]> = [
    ["/stamdata/clubs/:clubId", <ClubDrillPage key="club" />],
    ["/stamdata/leagues/:leagueId", <LeagueDrillPage key="league" />],
    ["/stamdata/players/:playerId", <PlayerDrillPage key="player" />],
    ["/stamdata/seasons/:seasonId", <SeasonDrillPage key="season" />],
    ["/stamdata/club-seasons/:clubId/:seasonId", <ClubSeasonDrillPage key="club-season" />],
  ];
  const router = createMemoryRouter(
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
      <AuthProvider>
        <RouterProvider router={router} />
      </AuthProvider>,
    );
  });
  await settle();
}

/** The rail's details as label → value text. */
function rail(): Record<string, string> {
  const aside = host.querySelector('aside[aria-label="Details"]');
  const out: Record<string, string> = {};
  for (const pair of aside?.querySelectorAll("dl > div") ?? []) {
    out[pair.querySelector("dt")?.textContent ?? ""] = pair.querySelector("dd")?.textContent ?? "";
  }
  return out;
}

const heading = () => host.querySelector(".record-header h2")?.textContent;
const main = () => host.querySelector(".record-main")?.textContent ?? "";

beforeEach(() => {
  sessionStorage.setItem(
    "kit.admin.session",
    JSON.stringify({ token: "staff-token", user: STAFF }),
  );
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL) => {
      const path = new URL(String(input), "http://localhost").pathname.replace(/^\/v1/, "");
      if (!(path in answers)) {
        throw new Error(`Unexpected request ${path}`);
      }
      return json(answers[path]);
    }),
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

describe("catalog record pages", () => {
  it("shows a competition's identity in the header, its seasons in the main column and its details in the rail", async () => {
    await open(`/stamdata/leagues/${ID}`);
    expect(heading()).toBe("Superliga");
    expect(host.querySelector(".record-header a[aria-label='Back']")).not.toBeNull();
    expect(main()).toContain("2024/25");
    expect(rail()).toEqual({ Country: "Denmark" });
  });

  it("shows a player's country and birth date in the rail and club seasons in the main column", async () => {
    await open(`/stamdata/players/${ID}`);
    expect(heading()).toBe("Kasper Dolberg");
    expect(rail()).toEqual({ Country: "Denmark", Born: "1997-10-06" });
    expect(main()).toContain("Ajax");
    expect(main()).not.toContain("Denmark");
  });

  it("names a missing detail with a dash", async () => {
    answers[`/admin/catalog/players/${ID}`] = {
      id: ID,
      label: "Unknown",
      monogram: "UN",
      dateOfBirth: null,
      clubSeasons: [],
    };
    await open(`/stamdata/players/${ID}`);
    expect(rail()).toEqual({ Country: "—", Born: "—" });
  });

  it("shows a season's competition in the rail", async () => {
    await open(`/stamdata/seasons/${ID}`);
    expect(heading()).toBe("2024/25");
    expect(rail()).toEqual({ Competition: "Superliga" });
  });

  it("shows a club's facts in the rail and its players, jerseys and honours in the main column", async () => {
    await open(`/stamdata/clubs/${ID}`);
    expect(heading()).toBe("FC København");
    // Facts a club does not have are left out, as before.
    expect(rail()).toEqual({
      "Current league": "Superliga",
      Country: "Denmark",
      Kind: "Club",
      Founded: "1992-07-01",
      Stadium: "Parken",
      Capacity: "38,065",
    });
    expect(host.querySelector(".record-main fieldset.segmented legend")?.textContent).toBe(
      "Club records",
    );
  });

  it("names a club season by club and season in the header", async () => {
    await open(`/stamdata/club-seasons/${ID}/${SEASON}`);
    expect(heading()).toBe("FC København 2024/25");
    // Back goes to the club the season belongs to, which is how the page is reached.
    expect(host.querySelector(".record-header a[aria-label='Back']")?.getAttribute("href")).toBe(
      `/stamdata/clubs/${ID}`,
    );
    expect(rail()).toMatchObject({ Club: "FC København", Season: "2024/25" });
  });
});
