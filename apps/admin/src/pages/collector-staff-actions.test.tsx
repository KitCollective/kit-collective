// @vitest-environment jsdom
import type { AdminStaffAuditRow, IdentityMe } from "@kit/api-contract";
import { act, StrictMode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider } from "../auth/AuthProvider.js";
import { ToastProvider } from "../components/Toast.js";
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
const entitlement = { live: false, source: null, expires: null, trialUsed: false };

const record = (index: number, over: Partial<AdminStaffAuditRow> = {}): AdminStaffAuditRow => ({
  id: `00000000-0000-4000-9000-${String(index).padStart(12, "0")}`,
  at: "2026-12-02T10:15:00.000Z",
  actor: { id: STAFF.id, email: STAFF.email },
  action: "entitlement.comp_granted",
  target: { type: "user", id: COLLECTOR, label: "collector@example.com" },
  before: null,
  after: null,
  reason: null,
  ...over,
});

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

let records: AdminStaffAuditRow[];
let total: number;
let auditFails: boolean;
let auditReads: URLSearchParams[];
let held: Promise<void> | null;
let eventReads: number;
let host: HTMLElement;
let root: Root;
let router: ReturnType<typeof createMemoryRouter>;

async function answer(url: URL, init?: RequestInit): Promise<Response> {
  const path = url.pathname.replace(/^.*\/v1/, "");
  const method = init?.method ?? "GET";
  if (path === "/identity/me") {
    return json(STAFF);
  }
  if (path === `/admin/collectors/${COLLECTOR}` && method === "GET") {
    return json({
      id: COLLECTOR,
      email: "collector@example.com",
      role: "user",
      jerseyCount: 0,
      adminCount: 2,
      createdAt: "2026-01-01T00:00:00.000Z",
      monogram: "CO",
      handle: "collector_kits",
      entitlement,
      suspended: null,
    });
  }
  if (path === `/admin/collectors/${COLLECTOR}/auth-events`) {
    eventReads += 1;
    return json({ events: [] });
  }
  if (path === "/admin/collectors/jerseys") {
    return json({ total: 0, totalAll: 0, facets: { visibility: [], state: [] }, rows: [] });
  }
  if (path === "/admin/audit") {
    auditReads.push(url.searchParams);
    if (url.searchParams.get("offset") !== "0") {
      await held;
    }
    return auditFails
      ? json({ message: "It is down." }, 503)
      : json({
          total,
          totalAll: total,
          facets: { action: [], targetType: [], actor: [] },
          rows: records,
        });
  }
  if (path === `/admin/collectors/${COLLECTOR}/entitlement/comp`) {
    records = [record(90, { reason: null }), ...records];
    total += 1;
    return json({
      ...entitlement,
      live: true,
      source: "comp",
      expires: "2027-01-01T00:00:00.000Z",
    });
  }
  if (path === `/admin/collectors/${COLLECTOR}/role`) {
    records = [record(91, { action: "staff_access.changed" }), ...records];
    total += 1;
    return json({
      id: COLLECTOR,
      email: "collector@example.com",
      role: "admin",
      jerseyCount: 0,
      adminCount: 3,
      createdAt: "2026-01-01T00:00:00.000Z",
      monogram: "CO",
      handle: "collector_kits",
      entitlement,
      suspended: null,
    });
  }
  if (path === `/admin/collectors/${COLLECTOR}/sessions/revoke`) {
    records = [record(92, { action: "sessions.revoked" }), ...records];
    total += 1;
    return new Response(null, { status: 204 });
  }
  throw new Error(`Unexpected request ${method} ${path}`);
}

async function settle() {
  for (let turn = 0; turn < 5; turn += 1) {
    await act(async () => {
      await new Promise((resolve) => setImmediate(resolve));
    });
  }
}

async function open(entry = `/collectors/${COLLECTOR}`) {
  router = createMemoryRouter(
    [
      {
        path: "/collectors/:userId",
        element: (
          <ToastProvider>
            <CollectorUserDrillPage />
          </ToastProvider>
        ),
      },
    ],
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

function section(): HTMLElement {
  const found = [...host.querySelectorAll<HTMLElement>("section")].find(
    (element) => element.querySelector("h3")?.textContent === "Staff actions",
  );
  if (!found) {
    throw new Error("No Staff actions section");
  }
  return found;
}

const actionRows = () =>
  [...section().querySelectorAll("tbody tr")].map((row) =>
    [...row.children].map((cell) => cell.textContent?.trim()),
  );

function button(name: string, within: ParentNode = host): HTMLButtonElement {
  const found = [...within.querySelectorAll("button")].find(
    (element) => element.textContent?.trim() === name,
  );
  if (!found) {
    throw new Error(`No button ${name}`);
  }
  return found;
}

/** The record page's menu of actions that are not its first (ticket 46). */
function moreActions(): HTMLButtonElement {
  const found = host.querySelector<HTMLButtonElement>('button[aria-label="More actions"]');
  if (!found) {
    throw new Error("No More actions menu");
  }
  return found;
}

async function press(target: HTMLElement) {
  await act(async () => target.click());
  await settle();
}

const sheet = () => host.querySelector<HTMLElement>('[role="dialog"]') ?? host;
/** The toast's message and its audit link (ticket 42). */
const toast = () => ({
  message: host.querySelector(".toast > span")?.textContent ?? null,
  link: host.querySelector(".toast a")?.getAttribute("href") ?? null,
});
const lastAudit = () => auditReads[auditReads.length - 1];

beforeEach(() => {
  records = [
    record(1, { action: "user_jersey.taken_down", reason: "Photos from a shop" }),
    record(2, { actor: { id: STAFF.id, email: null }, action: "entitlement.comp_granted" }),
  ];
  total = records.length;
  auditFails = false;
  auditReads = [];
  held = null;
  eventReads = 0;
  sessionStorage.setItem(
    "kit.admin.session",
    JSON.stringify({ token: "staff-token", user: STAFF }),
  );
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("fetch", (input: string, init?: RequestInit) =>
    answer(new URL(input, "http://localhost"), init),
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

describe("Staff actions on the Collector page", () => {
  it("lists the records about this Collector, newest first", async () => {
    await open();

    expect(lastAudit()?.get("targetType")).toBe("user");
    expect(lastAudit()?.get("targetId")).toBe(COLLECTOR);
    expect(lastAudit()?.get("limit")).toBe("50");
    expect(lastAudit()?.get("offset")).toBe("0");
    expect(actionRows().map((row) => row.slice(1))).toEqual([
      ["staff@example.com", "Jersey taken down", "Photos from a shop"],
      ["Deleted Staff", "Comp granted", "—"],
    ]);
    expect(actionRows()[0]?.[0]).toMatch(/2 Dec 2026/);
  });

  it("shows a Comp without a reload", async () => {
    await open();
    await press(button("Grant comp"));
    // The confirm is named after the action (ticket 42).
    await press(button("Grant comp", sheet()));

    expect(actionRows()).toHaveLength(3);
    expect(actionRows()[0]?.[2]).toBe("Comp granted");
    expect(toast()).toEqual({
      message: "Comp granted.",
      link: `/audit?audit_action=entitlement.comp_granted&audit_target=user&audit_target_id=${COLLECTOR}`,
    });
  });

  it("shows a role change without a reload", async () => {
    await open();
    await press(moreActions());
    await press(button("Grant Staff access"));
    await press(button("Grant access", sheet()));

    expect(actionRows()[0]?.[2]).toBe("Staff access changed");
    expect(toast()).toEqual({
      message: "Staff access granted.",
      link: `/audit?audit_action=staff_access.changed&audit_target=user&audit_target_id=${COLLECTOR}`,
    });
  });

  it("shows a revoke, and reads the Auth events again", async () => {
    await open();
    const before = eventReads;
    await press(moreActions());
    await press(button("Revoke sessions"));
    await press(button("Revoke sessions", sheet()));

    expect(actionRows()[0]?.[2]).toBe("Sessions ended");
    expect(eventReads).toBeGreaterThan(before);
    expect(toast()).toEqual({
      message: "Sessions revoked.",
      link: `/audit?audit_action=sessions.revoked&audit_target=user&audit_target_id=${COLLECTOR}`,
    });
  });

  it("pages past 50 without moving the jerseys", async () => {
    total = 120;
    records = Array.from({ length: 50 }, (_, index) => record(index + 10));
    await open();
    expect(section().querySelector(".record-count")?.textContent).toMatch(/1–50 of 120/);

    await press(button("Next", section()));
    expect(lastAudit()?.get("offset")).toBe("50");
    expect(router.state.location.search).toBe("");
  });

  it("keeps the pager while the next page loads", async () => {
    total = 120;
    records = Array.from({ length: 50 }, (_, index) => record(index + 10));
    let release = () => {};
    held = new Promise((resolve) => {
      release = resolve;
    });
    await open();

    await press(button("Next", section()));
    expect(section().querySelector(".table-pagination")).not.toBeNull();
    release();
    await settle();
  });

  it("does not show a pager for one page", async () => {
    await open();
    expect(section().querySelector(".table-pagination")).toBeNull();
  });

  it("says when there are none", async () => {
    records = [];
    total = 0;
    await open();
    expect(section().textContent).toContain("No Staff actions");
  });

  it("does not hide the rest of the page when it cannot be read", async () => {
    auditFails = true;
    await open();

    expect(section().textContent).toContain("Could not be loaded.");
    expect(host.querySelector(".record-header h2")?.textContent).toBe("@collector_kits");
    expect(host.querySelector(".banner-error")).toBeNull();
    expect(button("Grant comp")).toBeDefined();
  });
});
