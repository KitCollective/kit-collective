// @vitest-environment jsdom
import type { AdminReportRow, IdentityMe } from "@kit/api-contract";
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
import { AdminShell, useAdminChrome } from "./AdminShell.js";
import { PLACES } from "./places.js";

const STAFF: IdentityMe = {
  id: "00000000-0000-4000-8000-000000000001",
  email: "staff.one@example.com",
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

let openCount = 2;
let countReads = 0;
let host: HTMLElement;
let root: Root;
let router: ReturnType<typeof createMemoryRouter>;

const json = (body: unknown) =>
  new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json" },
  });

async function answer(url: URL): Promise<Response> {
  const path = url.pathname.replace(/^.*\/v1/, "");
  if (path === "/identity/me") {
    return json(STAFF);
  }
  if (path === "/admin/reports") {
    countReads += 1;
    return json({
      total: openCount,
      totalAll: openCount,
      views: { open: openCount, actioned: 0, dismissed: 0 },
      facets: { reason: [], from: [] },
      rows: [] satisfies AdminReportRow[],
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

/** A page that closes a report, as the Reports page does. */
function ClosesReport() {
  const { reportsChanged } = useAdminChrome();
  return (
    <button
      type="button"
      onClick={() => {
        openCount -= 1;
        reportsChanged();
      }}
    >
      Close one
    </button>
  );
}

async function open(entry: string) {
  router = createMemoryRouter(
    createRoutesFromElements(
      <Route element={<AdminShell />}>
        {PLACES.map((place) => (
          <Route key={place.path} path={place.path} element={<p>{`${place.label} page`}</p>} />
        ))}
        <Route path="/collectors/reports/:reportId" element={<ClosesReport />} />
        <Route path="/stamdata/leagues/:leagueId" element={<p>League page</p>} />
        <Route path="/account" element={<p>Account page</p>} />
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

const rail = () => host.querySelector<HTMLElement>('nav[aria-label="Admin places"]');
const link = (name: string) =>
  [...(rail()?.querySelectorAll<HTMLAnchorElement>("a") ?? [])].find(
    (element) => (element.getAttribute("aria-label") ?? element.textContent?.trim()) === name,
  );
const current = () =>
  [...(rail()?.querySelectorAll<HTMLAnchorElement>('a[aria-current="page"]') ?? [])].map(
    (element) => element.dataset.place,
  );
const button = (name: string) =>
  [...host.querySelectorAll<HTMLButtonElement>("button")].find(
    (element) => (element.getAttribute("aria-label") ?? element.textContent?.trim()) === name,
  );

async function click(element: HTMLElement | undefined) {
  if (!element) {
    throw new Error("Nothing to click");
  }
  await act(async () => element.click());
  await settle();
}

beforeEach(() => {
  openCount = 2;
  countReads = 0;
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

describe("Admin shell (ticket 41)", () => {
  it("names every place in a left rail under its group, with the lockup on top", async () => {
    await open("/clubs");
    const groups = [...(rail()?.querySelectorAll("h2") ?? [])].map((h) => h.textContent);
    expect(groups).toEqual(["Moderation", "Collectors", "Catalog", "System"]);
    const names = [...(rail()?.querySelectorAll("a[data-place]") ?? [])].map(
      (a) => a.querySelector(".rail-link-label")?.textContent,
    );
    expect(names).toEqual(PLACES.map((place) => place.label));
    expect(rail()?.querySelector('img[src$="kitcollective-lockup-black.svg"]')).not.toBeNull();
  });

  it("has no waffle, wordmark header or dead Pin, Notifications and Help buttons", async () => {
    await open("/clubs");
    for (const gone of ["Pin", "Notifications", "Help"]) {
      expect(button(gone)).toBeUndefined();
    }
    expect(host.querySelector('button[aria-label^="Open place menu"]')).toBeNull();
    expect(host.querySelector(".place-tile")).toBeNull();
    expect(host.querySelector('img[src$="kitcollective-wordmark-black.svg"]')).toBeNull();
  });

  it("opens each place from the rail and marks it as the current one", async () => {
    await open("/clubs");
    for (const place of PLACES) {
      await click(link(place.label) ?? link(`${place.label}, ${openCount} open reports`));
      expect(router.state.location.pathname).toBe(place.path);
      expect(current()).toEqual([place.label]);
      expect(host.textContent).toContain(`${place.label} page`);
    }
  });

  it("marks the place a drill page belongs to, and none on a page that is no place", async () => {
    await open("/stamdata/leagues/l1");
    expect(current()).toEqual(["Competitions"]);
    await act(async () => router.navigate("/account"));
    await settle();
    expect(current()).toEqual([]);
  });

  it("counts open reports beside Reports, and reads the count again after a close", async () => {
    await open("/collectors/reports/r1");
    const reports = link("Reports, 2 open reports");
    expect(reports?.querySelector(".rail-count")?.textContent).toBe("2");
    expect(current()).toEqual(["Reports"]);
    const before = countReads;
    await click(button("Close one"));
    expect(countReads).toBeGreaterThan(before);
    expect(link("Reports, 1 open report")?.querySelector(".rail-count")?.textContent).toBe("1");
  });

  it("shows no count when no report is open", async () => {
    openCount = 0;
    await open("/clubs");
    expect(link("Reports")?.querySelector(".rail-count")).toBeNull();
  });

  it("keeps the signed-in Staff member and the account menu at the bottom of the rail", async () => {
    await open("/clubs");
    const account = rail()?.querySelector<HTMLButtonElement>('button[aria-label="Account menu"]');
    expect(account?.textContent).toContain("SO");
    expect(account?.textContent).toContain("staff.one@example.com");
    await click(account ?? undefined);
    await click(button("Account"));
    expect(router.state.location.pathname).toBe("/account");
  });

  it("opens the rail as a drawer from the top bar and closes it with Esc or a place", async () => {
    await open("/clubs");
    const shell = host.querySelector<HTMLElement>(".app-shell");
    const toggle = button("Open places");
    expect(toggle?.getAttribute("aria-expanded")).toBe("false");
    await click(toggle);
    expect(shell?.dataset.drawer).toBe("open");
    expect(toggle?.getAttribute("aria-expanded")).toBe("true");
    await act(async () => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    });
    expect(shell?.dataset.drawer).toBe("closed");
    await click(toggle);
    await click(link("Players"));
    expect(shell?.dataset.drawer).toBe("closed");
  });
});
