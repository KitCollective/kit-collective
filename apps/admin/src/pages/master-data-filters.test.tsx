// @vitest-environment jsdom
import { adminStamdataQuerySchema, type IdentityMe } from "@kit/api-contract";
import { act, StrictMode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider } from "../auth/AuthProvider.js";
import { AdminShell } from "../components/AdminShell.js";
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

const COUNTRY = "00000000-0000-4000-9000-000000000001";
const LEAGUE = "00000000-0000-4000-9000-000000000002";

const json = (body: unknown) =>
  new Response(JSON.stringify(body), { headers: { "content-type": "application/json" } });

let queries: Record<string, string>[];
let host: HTMLElement;
let root: Root;

function answer(url: URL): Response {
  switch (url.pathname.replace(/^.*\/v1/, "")) {
    case "/identity/me":
      return json(STAFF);
    case "/admin/catalog/filter-options":
      return json({
        countries: [{ id: COUNTRY, label: "Denmark" }],
        leagues: [{ id: LEAGUE, label: "Superliga" }],
        seasons: [],
        kitTypes: [],
      });
    case "/admin/catalog/stamdata":
      queries.push(Object.fromEntries(url.searchParams));
      return json({ total: 0, rows: [] });
    default:
      throw new Error(`Unexpected request ${url.pathname}`);
  }
}

async function settle() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

const button = (name: string) =>
  [...host.querySelectorAll("button")].find(
    (element) => (element.getAttribute("aria-label") ?? element.textContent?.trim()) === name,
  );

async function press(name: string) {
  const target = button(name);
  if (!target) {
    throw new Error(`No button ${name}`);
  }
  await act(async () => target.click());
  await settle();
}

const lastQuery = () => queries.at(-1);

beforeEach(async () => {
  queries = [];
  sessionStorage.setItem(
    "kit.admin.session",
    JSON.stringify({ token: "staff-token", user: STAFF }),
  );
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("fetch", async (input: string) => answer(new URL(input, "http://localhost")));
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => {
    root.render(
      <StrictMode>
        <AuthProvider>
          <MemoryRouter initialEntries={["/stamdata"]}>
            <Routes>
              <Route element={<AdminShell />}>
                <Route path="/stamdata" element={<MasterDataPage />} />
              </Route>
            </Routes>
          </MemoryRouter>
        </AuthProvider>
      </StrictMode>,
    );
  });
  await settle();
  await press("Filters");
  await press("Any country");
  await press("Denmark");
  await press("Any league");
  await press("Superliga");
  await press("Apply");
});

afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  sessionStorage.clear();
  vi.unstubAllGlobals();
});

describe("Master Data filters", () => {
  it("sends a table only the filters it has, and keeps the others for the tables that do", async () => {
    expect(lastQuery()).toMatchObject({ countryIds: COUNTRY, leagueIds: LEAGUE });

    await press("Leagues");
    expect(lastQuery()).toMatchObject({ entityType: "league", countryIds: COUNTRY });
    expect(lastQuery()).not.toHaveProperty("leagueIds");

    await press("Players");
    expect(lastQuery()).toMatchObject({ entityType: "player", leagueIds: LEAGUE });
  });

  it("sends nothing the list contract refuses", async () => {
    await press("Leagues");
    await press("Players");
    expect(queries.map((query) => query.entityType)).toContain("league");
    for (const query of queries) {
      expect(adminStamdataQuerySchema.safeParse(query).error).toBeUndefined();
    }
  });

  it("shows filters as on only when the table applies one", async () => {
    await press("Filters on");
    await press("Clear");
    await press("Any league");
    await press("Superliga");
    await press("Apply");
    expect(button("Filters on")).toBeDefined();
    await press("Leagues");
    expect(button("Filters on")).toBeUndefined();
  });
});
