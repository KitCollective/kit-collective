// @vitest-environment jsdom
import type { AdminCollectorUser, IdentityMe } from "@kit/api-contract";
import { act, StrictMode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider } from "../auth/AuthProvider.js";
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

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

let actions: { action: string; body: unknown }[];
let suspendedReason: string | null;
let refusal: Response | null;
let eventReads: number;
let host: HTMLElement;
let root: Root;

function collector(id: string): AdminCollectorUser {
  return {
    id,
    email: id === STAFF.id ? STAFF.email : "collector@example.com",
    role: id === STAFF.id ? "admin" : "user",
    jerseyCount: 0,
    adminCount: 2,
    createdAt: "2026-01-01T00:00:00.000Z",
    monogram: "CO",
    handle: "collector_kits",
    entitlement: { live: false, source: null, expires: null, trialUsed: false },
    suspended: suspendedReason
      ? {
          at: "2026-12-02T12:00:00.000Z",
          by: { id: STAFF.id, email: STAFF.email },
          reason: suspendedReason,
        }
      : null,
  };
}

async function answer(url: URL, init?: RequestInit): Promise<Response> {
  const path = url.pathname.replace(/^.*\/v1/, "");
  const method = init?.method ?? "GET";
  if (path === "/identity/me") {
    return json(STAFF);
  }
  const changing = path.match(/^\/admin\/collectors\/([^/]+)\/(suspend|lift)$/);
  if (changing && method === "POST") {
    const body = JSON.parse(String(init?.body));
    actions.push({ action: changing[2] ?? "", body });
    if (refusal) {
      return refusal;
    }
    suspendedReason = changing[2] === "suspend" ? body.reason : null;
    return json(collector(changing[1] ?? ""));
  }
  if (path === "/admin/collectors/jerseys") {
    return json({ total: 0, totalAll: 0, facets: { visibility: [], state: [] }, rows: [] });
  }
  const drill = path.match(/^\/admin\/collectors\/([^/]+)$/);
  if (drill && method === "GET") {
    return json(collector(drill[1] ?? ""));
  }
  if (path.endsWith("/auth-events")) {
    eventReads += 1;
    return json({ events: [] });
  }
  if (path === "/admin/audit") {
    return json({
      total: 0,
      totalAll: 0,
      facets: { action: [], targetType: [], actor: [] },
      rows: [],
    });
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

async function open(userId = COLLECTOR) {
  const router = createMemoryRouter(
    [{ path: "/collectors/:userId", element: <CollectorUserDrillPage /> }],
    { initialEntries: [`/collectors/${userId}`] },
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

const sheet = () => host.querySelector<HTMLElement>('[role="dialog"]');

function button(name: string, within: ParentNode = host): HTMLButtonElement {
  const found = [...within.querySelectorAll("button")].find(
    (element) => element.textContent?.trim() === name,
  );
  if (!found) {
    throw new Error(`No button ${name}`);
  }
  return found;
}

async function press(target: HTMLElement) {
  await act(async () => target.click());
  await settle();
}

async function write(value: string) {
  const field = sheet()?.querySelector<HTMLTextAreaElement>("textarea");
  if (!field) {
    throw new Error("No reason field");
  }
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set?.call(
      field,
      value,
    );
    field.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

beforeEach(() => {
  actions = [];
  suspendedReason = null;
  refusal = null;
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

describe("Suspending a Collector from the Collector drill", () => {
  it("suspends with a reason, shows who, when and why, and reads the Auth events again", async () => {
    await open();
    const readsBefore = eventReads;

    await press(button("Suspend"));
    expect(sheet()?.textContent).toContain("They cannot sign in");
    expect(button("Suspend", sheet() ?? host).disabled).toBe(true);
    await write("  Threatened a buyer  ");
    await press(button("Suspend", sheet() ?? host));

    expect(actions).toEqual([{ action: "suspend", body: { reason: "Threatened a buyer" } }]);
    expect(sheet()).toBeNull();
    // Who suspended them, when and why, in the rail (ticket 46).
    expect(host.querySelector(".record-rail")?.textContent).toContain(
      "SuspendedBy staff@example.com",
    );
    expect(host.querySelector(".record-header .status-pill--danger")?.textContent).toBe(
      "Suspended",
    );
    expect(host.textContent).toContain("Threatened a buyer");
    expect(eventReads).toBeGreaterThan(readsBefore);
    expect(() => button("Suspend")).toThrow();
  });

  it("lifts a suspension with a reason", async () => {
    suspendedReason = "Threatened a buyer";
    await open();

    await press(button("Lift suspension"));
    await write("Apologised");
    await press(button("Lift suspension", sheet() ?? host));

    expect(actions).toEqual([{ action: "lift", body: { reason: "Apologised" } }]);
    expect(host.textContent).not.toContain("Suspended by");
    expect(button("Suspend")).toBeTruthy();
  });

  it("keeps the Sheet open with the answer when it is refused", async () => {
    refusal = json({ message: "This Collector is already suspended." }, 409);
    await open();

    await press(button("Suspend"));
    await write("Again");
    await press(button("Suspend", sheet() ?? host));

    expect(sheet()?.textContent).toContain("This Collector is already suspended.");
  });

  it("cannot suspend your own account", async () => {
    await open(STAFF.id);

    expect(button("Suspend").disabled).toBe(true);
    expect(host.textContent).toContain("You cannot suspend your own account.");
  });
});
