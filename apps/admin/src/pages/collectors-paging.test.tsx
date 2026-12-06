// @vitest-environment jsdom
import type { AdminCollectorRow, IdentityMe } from "@kit/api-contract";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider } from "../auth/AuthProvider.js";
import { AdminShell } from "../components/AdminShell.js";
import { CollectorsTable } from "./CollectorsTable.js";
import { CollectorUserDrillPage } from "./CollectorUserDrillPage.js";
import { UserJerseysTable } from "./UserJerseysTable.js";

const OWNER = "00000000-0000-4000-8000-000000000002";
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

const page = <T,>(url: URL, total: number, row: (index: number) => T) => {
  const offset = Number(url.searchParams.get("offset"));
  const limit = Number(url.searchParams.get("limit"));
  const length = Math.max(0, Math.min(limit, total - offset));
  return { total, rows: Array.from({ length }, (_, index) => row(offset + index)) };
};

const collectorRow = (index: number): AdminCollectorRow => ({
  id: id(index),
  email: `row-${index}@example.com`,
  role: "user",
  jerseyCount: 0,
  createdAt: "2026-01-01T00:00:00.000Z",
  monogram: "RO",
  handle: `row_${index}`,
  plan: null,
  suspended: false,
});

const jerseyRow = (index: number) => ({
  id: id(index),
  clubLabel: index === 0 ? "" : `Club ${index}`,
  seasonLabel: "2024/25",
  type: "home",
});

/** A row of the Jerseys list since ticket 46: the owner, visibility and Hidden by Staff. */
const jerseyIndexRow = (index: number) => ({
  ...jerseyRow(index),
  userId: OWNER,
  userEmail: "owner@example.com",
  userHandle: "owner_kits",
  userRole: "user",
  visibility: "visible",
  hiddenByStaff: false,
  createdAt: "2026-01-01T00:00:00.000Z",
});

let totals: { users: number; jerseys: number };
let listRequests: string[];
let host: HTMLElement;
let root: Root;

function answer(url: URL): unknown {
  switch (url.pathname.replace(/^.*\/v1/, "")) {
    case "/identity/me":
      return STAFF;
    case "/admin/collectors":
      // The Collectors table's answer since ticket 43.
      return {
        ...page(url, totals.users, collectorRow),
        totalAll: totals.users,
        views: { all: totals.users, plan: 0, suspended: 0 },
        facets: { plan: [], country: [], role: [] },
      };
    case "/admin/collectors/jerseys":
      return {
        ...page(url, totals.jerseys, jerseyIndexRow),
        totalAll: totals.jerseys,
        facets: { visibility: [], state: [] },
      };
    case `/admin/collectors/${OWNER}`:
      return {
        id: OWNER,
        email: "owner@example.com",
        role: "user",
        jerseyCount: totals.jerseys,
        adminCount: 2,
        createdAt: "2026-01-01T00:00:00.000Z",
        monogram: "OW",
        handle: "owner_kits",
        entitlement: { live: false, source: null, expires: null, trialUsed: false },
        suspended: null,
      };
    case `/admin/collectors/${OWNER}/jerseys`:
      return page(url, totals.jerseys, jerseyRow);
    case `/admin/collectors/${OWNER}/auth-events`:
      return { events: [] };
    default:
      throw new Error(`Unexpected request ${url.pathname}`);
  }
}

async function settle() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

async function open(path: string) {
  await act(async () => {
    root.render(
      <AuthProvider>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route element={<AdminShell />}>
              <Route path="/collectors" element={<CollectorsTable />} />
              <Route path="/jerseys" element={<UserJerseysTable />} />
              <Route path="/collectors/:userId" element={<CollectorUserDrillPage />} />
            </Route>
          </Routes>
        </MemoryRouter>
      </AuthProvider>,
    );
  });
  await settle();
}

const button = (name: string) =>
  [...host.querySelectorAll("button")].find((element) => element.textContent?.trim() === name);

async function press(name: string) {
  await act(async () => {
    button(name)?.click();
  });
  await settle();
}

async function search(value: string) {
  await act(async () => {
    const input = host.querySelector<HTMLInputElement>("input[type=search]");
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, value);
    input?.dispatchEvent(new Event("input", { bubbles: true }));
    // The search waits until typing stops.
    await new Promise((resolve) => setTimeout(resolve, 400));
  });
  await settle();
}

const range = () => host.querySelector(".table-pagination .record-count")?.textContent;
const firstRow = () => host.querySelector("tbody tr")?.textContent;

beforeEach(() => {
  totals = { users: 120, jerseys: 60 };
  listRequests = [];
  sessionStorage.setItem(
    "kit.admin.session",
    JSON.stringify({ token: "staff-token", user: STAFF }),
  );
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("fetch", async (input: string) => {
    const url = new URL(input, "http://localhost");
    if (/\/admin\/collectors(\/jerseys|\/[^/]+\/jerseys)?$/.test(url.pathname)) {
      listRequests.push(url.search);
    }
    return new Response(JSON.stringify(answer(url)), {
      headers: { "content-type": "application/json" },
    });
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

describe("User Data paging", () => {
  // The Collectors table reads 25 at a time and says "1–25 of 120" (ticket 43).
  it("shows the range, and Previous / Next walk the pages", async () => {
    await open("/collectors");
    expect(range()).toBe("1–25 of 120");
    expect(button("Previous")?.disabled).toBe(true);

    await press("Next");
    expect(range()).toBe("26–50 of 120");
    expect(firstRow()).toContain("row-25@example.com");

    await press("Previous");
    expect(range()).toBe("1–25 of 120");
  });

  it("stops at the last page", async () => {
    await open("/collectors?page=5");
    expect(range()).toBe("101–120 of 120");
    expect(button("Next")?.disabled).toBe(true);
  });

  it("starts at the first page, with one request, when the search changes", async () => {
    await open("/collectors");
    await press("Next");
    listRequests = [];

    await search("row");
    expect(listRequests).toEqual(["?limit=25&offset=0&q=row"]);
    expect(range()).toBe("1–25 of 120");
  });

  // The old User Data tables behind chips are places of their own in the rail (ticket 53).
  it("starts at the first page in another place", async () => {
    await open("/collectors");
    await press("Next");
    await act(async () => {
      [...host.querySelectorAll("a")].find((link) => link.textContent === "Jerseys")?.click();
    });
    await settle();
    expect(range()).toBe("1–25 of 60");
  });

  it("can go back from a page whose rows are gone", async () => {
    await open("/collectors");
    totals.users = 25;
    await press("Next");
    expect(range()).toBe("0 of 25");
    // The page is empty, the list is not: no "No collectors yet".
    expect(host.querySelector("tbody")?.textContent).not.toContain("No collectors");
    await press("Previous");
    expect(range()).toBe("1–25 of 25");
  });

  it("shows a dash for a jersey without a club label", async () => {
    await open("/jerseys");
    expect(host.querySelector("tbody .data-table-primary")?.textContent).toBe("—");
  });
});

// A Collector's jerseys are the shared data table since ticket 46: 25 a page, the footer always.
describe("One collector's jerseys", () => {
  it("pages past the first 25", async () => {
    await open(`/collectors/${OWNER}`);
    expect(range()).toBe("1–25 of 60");
    expect(firstRow()).toContain("—");

    await press("Next");
    expect(range()).toBe("26–50 of 60");
    expect(firstRow()).toContain("Club 25");
  });

  it("cannot page on when one page holds them all", async () => {
    totals.jerseys = 3;
    await open(`/collectors/${OWNER}`);
    expect(host.querySelectorAll("tbody")[0]?.children).toHaveLength(3);
    expect(button("Next")?.disabled).toBe(true);
  });
});
