// @vitest-environment jsdom
import type { IdentityMe } from "@kit/api-contract";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { createMemoryRouter, createRoutesFromElements, RouterProvider } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { adminRoutes } from "./AdminRoutes.js";
import { AuthProvider } from "./auth/AuthProvider.js";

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

let host: HTMLElement;
let root: Root;
let router: ReturnType<typeof createMemoryRouter>;

const json = (body: unknown) =>
  new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json" },
  });

async function settle() {
  for (let turn = 0; turn < 5; turn += 1) {
    await act(async () => {
      await new Promise((resolve) => setImmediate(resolve));
    });
  }
}

async function open(entry: string) {
  router = createMemoryRouter(createRoutesFromElements(adminRoutes), {
    initialEntries: [entry],
  });
  await act(async () => {
    root.render(
      <AuthProvider>
        <RouterProvider router={router} />
      </AuthProvider>,
    );
  });
  await settle();
}

const address = () => `${router.state.location.pathname}${router.state.location.search}`;
/** The chips that switch a place's tables (not a table's own filter chips). */
const userDataChips = () => {
  const group = [...host.querySelectorAll<HTMLFieldSetElement>("fieldset.chip-group")].find(
    (fieldset) => fieldset.querySelector("legend")?.textContent === "User Data tables",
  );
  return [...(group?.querySelectorAll<HTMLButtonElement>("button") ?? [])].map((b) =>
    b.textContent?.trim(),
  );
};

beforeEach(() => {
  sessionStorage.setItem(
    "kit.admin.session",
    JSON.stringify({ token: "staff-token", user: STAFF }),
  );
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("fetch", (input: string) => {
    const path = new URL(input, "http://localhost").pathname.replace(/^.*\/v1/, "");
    // Every list answers empty; only the address and the shell are under test here.
    return Promise.resolve(json(path === "/identity/me" ? STAFF : { total: 0, rows: [] }));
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

describe("Admin addresses (ticket 41)", () => {
  it.each([
    ["/", "/reports"],
    ["/nowhere", "/reports"],
    ["/stamdata", "/clubs"],
    ["/stamdata?table=league&page=2", "/competitions?page=2"],
    ["/collectors?table=reports", "/reports"],
    ["/collectors?table=conversations&q=anna", "/conversations?q=anna"],
    ["/collectors?table=auth-security", "/security?view=detections"],
    ["/collectors/offers", "/offer"],
  ])("opens %s at %s", async (entry, expected) => {
    await open(entry);
    expect(address()).toBe(expected);
  });

  it("shows a place's own tables and none of the others", async () => {
    await open("/reports");
    expect(userDataChips()).toEqual([]);
    expect(
      host.querySelector('nav[aria-label="Admin places"] a[aria-current="page"]')?.textContent,
    ).toContain("Reports");
    await act(async () => router.navigate("/security"));
    await settle();
    // Security switches its two views with the Segmented control, not table chips (ticket 49).
    expect(userDataChips()).toEqual([]);
    expect(
      [...host.querySelectorAll(".segmented-option span:first-child")].map((s) => s.textContent),
    ).toEqual(["Sign-ins", "Detections"]);
    await act(async () => router.navigate("/vision"));
    await settle();
    // Saves and Proposals (ticket 48), and the failed Vision jobs (ADR-0093), are its views.
    expect(userDataChips()).toEqual([]);
    expect(
      [...host.querySelectorAll(".segmented-option span:first-child")].map((s) => s.textContent),
    ).toEqual(["Saves", "Proposals", "Failed jobs"]);
  });

  it("shows one Master Data table per place, without the old table tabs", async () => {
    await open("/competitions");
    expect(host.querySelector('[role="tablist"][aria-label="Master Data tables"]')).toBeNull();
    // The place is Competitions since the shared table (ticket 47).
    expect(host.textContent).toContain("competitions");
  });

  it("keeps a drill page at its address", async () => {
    await open("/stamdata/leagues/00000000-0000-4000-9000-000000000001");
    expect(address()).toBe("/stamdata/leagues/00000000-0000-4000-9000-000000000001");
  });
});
