// @vitest-environment jsdom
import type { AdminCollectorJerseyDrill, AdminCollectorUser, IdentityMe } from "@kit/api-contract";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider } from "../auth/AuthProvider.js";
import { CollectorJerseyDrillPage } from "./CollectorJerseyDrillPage.js";
import { CollectorUserDrillPage } from "./CollectorUserDrillPage.js";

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

const COLLECTOR = "00000000-0000-4000-9000-0000000000c1";
const JERSEY = "00000000-0000-4000-9200-0000000000a1";

let collector: AdminCollectorUser;
let jersey: AdminCollectorJerseyDrill;
let jerseyReads: URLSearchParams[];
let host: HTMLElement;
let root: Root;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

async function answer(url: URL): Promise<Response> {
  const path = url.pathname.replace(/^.*\/v1/, "");
  if (path === "/identity/me") {
    return json(STAFF);
  }
  if (path === "/admin/collectors/jerseys") {
    jerseyReads.push(url.searchParams);
    return json({
      total: 1,
      totalAll: 1,
      facets: { visibility: [{ value: "visible", count: 1 }], state: [] },
      rows: [
        {
          id: JERSEY,
          userId: COLLECTOR,
          userEmail: collector.email,
          userHandle: collector.handle,
          userRole: "user",
          clubLabel: "Brøndby IF",
          seasonLabel: "2023/24",
          type: "home",
          visibility: "visible",
          hiddenByStaff: false,
          createdAt: "2026-03-01T12:00:00.000Z",
        },
      ],
    });
  }
  if (path === `/admin/collectors/${COLLECTOR}`) {
    return json(collector);
  }
  if (path === `/admin/collectors/${COLLECTOR}/jerseys/${JERSEY}`) {
    return json(jersey);
  }
  if (path.includes("/photos/")) {
    // Bytes, not a jsdom Blob: Node 22's Response does not read a jsdom Blob as a body.
    return new Response(new Uint8Array([0xff, 0xd8]), {
      headers: { "content-type": "image/jpeg" },
    });
  }
  if (path.endsWith("/auth-events")) {
    return json({ events: [] });
  }
  if (path === "/admin/audit") {
    return json({ total: 0, rows: [] });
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
  const router = createMemoryRouter(
    [
      { path: "/collectors/:userId", element: <CollectorUserDrillPage /> },
      { path: "/collectors/:userId/jerseys/:jerseyId", element: <CollectorJerseyDrillPage /> },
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

const header = () => host.querySelector<HTMLElement>(".record-header");
const rail = () => host.querySelector<HTMLElement>(".record-rail");
const actionNames = () =>
  [...(header()?.querySelectorAll<HTMLButtonElement>(".record-header-actions > button") ?? [])].map(
    (button) => button.getAttribute("aria-label") ?? button.textContent?.trim(),
  );
const details = () =>
  [...(rail()?.querySelectorAll("dl > div") ?? [])].map((row) => [
    row.querySelector("dt")?.textContent,
    row.querySelector("dd")?.textContent,
  ]);

beforeEach(() => {
  collector = {
    id: COLLECTOR,
    email: "bo@example.com",
    role: "user",
    jerseyCount: 7,
    adminCount: 2,
    createdAt: "2026-01-05T09:00:00.000Z",
    monogram: "BO",
    handle: "bo_kits",
    entitlement: {
      live: true,
      source: "comp",
      expires: "2027-01-05T00:00:00.000Z",
      trialUsed: false,
    },
    suspended: null,
  };
  jersey = {
    id: JERSEY,
    clubLabel: "Brøndby IF",
    seasonLabel: "2023/24",
    type: "home",
    size: "m",
    condition: 8,
    photos: [
      {
        id: "00000000-0000-4000-9300-000000000001",
        role: "front",
        photoPath: `/admin/collectors/${COLLECTOR}/jerseys/${JERSEY}/photos/1?variant=grid`,
      },
    ],
    hiddenByStaff: null,
  };
  jerseyReads = [];
  sessionStorage.setItem(
    "kit.admin.session",
    JSON.stringify({ token: "staff-token", user: STAFF }),
  );
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("fetch", (input: string) => answer(new URL(input, "http://localhost")));
  vi.stubGlobal("URL", Object.assign(URL, { createObjectURL: () => "blob:photo" }));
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

describe("A Collector's record page (ticket 46)", () => {
  it("names them in the header: 56 px avatar, handle over e-mail, and their state", async () => {
    await open(`/collectors/${COLLECTOR}`);
    const avatar = header()?.querySelector(".avatar-initials");
    expect(avatar?.classList.contains("avatar-initials--record")).toBe(true);
    expect(avatar?.classList.contains("avatar-initials--staff")).toBe(false);
    expect(avatar?.textContent).toBe("BO");
    expect(header()?.querySelector("h2")?.textContent).toBe("@bo_kits");
    expect(header()?.querySelector(".record-header-subtitle")?.textContent).toBe("bo@example.com");
    const pills = [...(header()?.querySelectorAll(".status-pill") ?? [])].map((p) => p.textContent);
    expect(pills).toEqual(["Active", "Comp"]);
  });

  it("marks a suspended Staff member in the header", async () => {
    collector = {
      ...collector,
      role: "admin",
      handle: "kit_staff",
      entitlement: { live: false, source: null, expires: null, trialUsed: false },
      suspended: {
        at: "2026-02-01T10:00:00.000Z",
        by: { id: STAFF.id, email: STAFF.email },
        reason: "Spam",
      },
    };
    await open(`/collectors/${COLLECTOR}`);
    const avatar = header()?.querySelector(".avatar-initials--staff");
    expect(avatar?.classList.contains("avatar-initials--record")).toBe(true);
    // The initials come from the handle, not the e-mail's monogram.
    expect(avatar?.textContent).toBe("KI");
    const pills = [...(header()?.querySelectorAll(".status-pill") ?? [])].map((p) => p.textContent);
    expect(pills).toEqual(["Suspended"]);
    expect(header()?.querySelector(".status-pill--danger")?.textContent).toBe("Suspended");
    // Who, when and why sits in the rail, not again in the header.
    expect(header()?.textContent).not.toContain("Suspended by");
  });

  it("explains why the last Staff member's access cannot be removed", async () => {
    collector = { ...collector, role: "admin", adminCount: 1 };
    await open(`/collectors/${COLLECTOR}`);
    await act(async () =>
      header()?.querySelector<HTMLButtonElement>('button[aria-label="More actions"]')?.click(),
    );
    const remove = [...document.querySelectorAll('[role="menu"] button')].find((item) =>
      item.textContent?.startsWith("Remove Staff access"),
    );
    expect(remove?.getAttribute("aria-disabled")).toBe("true");
    expect(remove?.querySelector(".menu-item-hint")?.textContent).toBe(
      "At least one Staff access account must remain.",
    );
  });

  it("puts the actions on the right, reversible first, the rest in a menu", async () => {
    await open(`/collectors/${COLLECTOR}`);
    expect(actionNames()).toEqual(["Grant comp", "Suspend"]);
    // Suspend can be lifted, so it is the plain button, not a red one.
    const suspend = [...(header()?.querySelectorAll("button") ?? [])].find(
      (button) => button.textContent === "Suspend",
    );
    expect(suspend?.className).toBe("btn btn-secondary");
    const more = header()?.querySelector<HTMLButtonElement>('button[aria-label="More actions"]');
    await act(async () => more?.click());
    const items = [...document.querySelectorAll('[role="menu"] button')];
    expect(items.map((item) => item.textContent)).toEqual([
      "Grant Staff access",
      "Revoke sessions",
    ]);
    expect(items[1]?.classList.contains("menu-item--danger")).toBe(true);
  });

  it("holds the details and the data requests in the rail", async () => {
    await open(`/collectors/${COLLECTOR}`);
    expect(details()).toEqual([
      ["Plan", "Comp until 2027-01-05"],
      ["Jerseys", "7"],
      ["Joined", "2026-01-05"],
      ["Role", "Collector"],
    ]);
    const requests = rail()?.querySelector(".record-rail-section");
    expect(requests?.querySelector("h3")?.textContent).toBe("Data requests");
    const buttons = [...(requests?.querySelectorAll("button") ?? [])];
    expect(buttons.map((button) => button.textContent)).toEqual(["Export data", "Delete account"]);
    // Deleting is permanent: red text, last.
    expect(buttons[1]?.className).toBe("btn btn-danger-text");
  });

  it("says who suspended them, when and why, in the rail; no plan reads as none", async () => {
    collector = {
      ...collector,
      entitlement: {
        live: false,
        source: "trial",
        expires: "2026-01-01T00:00:00.000Z",
        trialUsed: true,
      },
      suspended: {
        at: "2026-02-01T10:00:00.000Z",
        by: { id: STAFF.id, email: null },
        reason: "Spam",
      },
    };
    await open(`/collectors/${COLLECTOR}`);
    expect(details()[0]).toEqual(["Plan", "No plan"]);
    // A trial that has run out is no plan pill either.
    const pills = [...(header()?.querySelectorAll(".status-pill") ?? [])].map((p) => p.textContent);
    expect(pills).toEqual(["Suspended"]);
    const suspended = details().find(([label]) => label === "Suspended");
    expect(suspended?.[1]).toMatch(/^By Deleted Staff, .*: Spam$/);
  });

  it("names a plan without an end date by its source alone", async () => {
    collector = {
      ...collector,
      entitlement: { live: true, source: "iap_apple", expires: null, trialUsed: false },
    };
    await open(`/collectors/${COLLECTOR}`);
    expect(details()[0]).toEqual(["Plan", "Apple"]);
  });

  it("lists their UserJerseys on the data table, then the Staff actions and Auth events", async () => {
    await open(`/collectors/${COLLECTOR}`);
    expect(jerseyReads.at(-1)?.get("owner")).toBe(COLLECTOR);
    const sections = [...host.querySelectorAll(".record-main > .record-section")].map(
      (section) => section.querySelector(".record-section-title")?.textContent,
    );
    expect(sections).toEqual(["Jerseys", "Staff actions", "Auth events"]);
    const jerseys = host.querySelector(".record-main .record-section");
    expect(jerseys?.querySelector(".jersey-cell .data-table-primary")?.textContent).toBe(
      "Brøndby IF",
    );
  });
});

describe("A UserJersey's record page (ticket 46)", () => {
  it("keeps its photos in the main column and its facts in the rail", async () => {
    await open(`/collectors/${COLLECTOR}/jerseys/${JERSEY}`);
    expect(header()?.querySelector("h2")?.textContent).toBe("Brøndby IF · 2023/24");
    expect(header()?.querySelector('a[aria-label="Back"]')?.getAttribute("href")).toBe(
      `/collectors/${COLLECTOR}`,
    );
    const photos = host.querySelector(".record-main .record-section");
    expect(photos?.querySelector(".record-section-title")?.textContent).toBe("Photos");
    // The photo loads with the session's token, so it can arrive after the page.
    await vi.waitFor(() =>
      expect(photos?.querySelector("img")?.getAttribute("alt")).toBe("front photo"),
    );
    expect(details()).toEqual([
      ["Type", "home"],
      ["Size", "m"],
      ["Condition", "8 / 10"],
    ]);
    expect(header()?.querySelector(".status-pill")).toBeNull();
  });

  it("puts Hide first and Take down last, in red text", async () => {
    await open(`/collectors/${COLLECTOR}/jerseys/${JERSEY}`);
    expect(actionNames()).toEqual(["Hide", "Take down"]);
    const buttons = [...(header()?.querySelectorAll(".record-header-actions > button") ?? [])];
    expect(buttons[0]?.className).toBe("btn btn-secondary");
    expect(buttons[1]?.className).toBe("btn btn-danger-text");
  });

  it("marks a jersey Hidden by Staff, says by whom, and offers Restore", async () => {
    jersey = {
      ...jersey,
      clubLabel: "",
      hiddenByStaff: { at: "2026-02-01T10:00:00.000Z", by: { id: STAFF.id, email: STAFF.email } },
    };
    await open(`/collectors/${COLLECTOR}/jerseys/${JERSEY}`);
    expect(header()?.querySelector("h2")?.textContent).toBe("— · 2023/24");
    expect(header()?.querySelector(".status-pill")?.textContent).toBe("Hidden by Staff");
    expect(actionNames()).toEqual(["Restore", "Take down"]);
    const hidden = details().find(([label]) => label === "Hidden by Staff");
    expect(hidden?.[1]).toMatch(/^staff@example\.com, .*\. Other collectors do not see it\.$/);
  });
});
