// @vitest-environment jsdom
import { adminStamdataQuerySchema, type IdentityMe } from "@kit/api-contract";
import { act, StrictMode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider } from "../auth/AuthProvider.js";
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
    case "/admin/catalog/stamdata":
      queries.push(Object.fromEntries(url.searchParams));
      return json({ total: 0, totalAll: 0, facets: { country: [] }, rows: [] });
    default:
      throw new Error(`Unexpected request ${url.pathname}`);
  }
}

async function settle() {
  for (let turn = 0; turn < 4; turn += 1) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  }
}

/** Opens a catalog place at an address that chooses every filter there is. */
async function open(path: string, table: "club" | "league" | "player", search = "") {
  await act(async () => {
    root.render(
      <StrictMode>
        <AuthProvider>
          <MemoryRouter
            initialEntries={[`${path}?country=${COUNTRY}&league=${LEAGUE}&q=row${search}`]}
          >
            <Routes>
              <Route path={path} element={<MasterDataPage table={table} />} />
            </Routes>
          </MemoryRouter>
        </AuthProvider>
      </StrictMode>,
    );
  });
  await settle();
}

beforeEach(() => {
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
});

afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  sessionStorage.clear();
  vi.unstubAllGlobals();
});

describe("Master Data filters on the shared table (ticket 47)", () => {
  it.each([
    ["/clubs", "club", "", { entityType: "club", countryIds: COUNTRY, leagueIds: LEAGUE }],
    ["/clubs", "club", "&view=national_team", { entityType: "national_team", countryIds: COUNTRY }],
    ["/competitions", "league", "", { entityType: "league", countryIds: COUNTRY }],
    ["/players", "player", "", { entityType: "player", countryIds: COUNTRY, leagueIds: LEAGUE }],
  ] as const)(
    "sends %s%s only the filters it has, and nothing the list contract refuses",
    async (path, table, search, sent) => {
      await open(path, table, search);
      expect(queries.length).toBeGreaterThan(0);
      for (const query of queries) {
        expect(query).toEqual({ limit: "25", offset: "0", q: "row", ...sent });
        expect(adminStamdataQuerySchema.safeParse(query).error).toBeUndefined();
      }
    },
  );
});
