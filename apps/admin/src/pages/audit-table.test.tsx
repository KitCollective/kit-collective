// @vitest-environment jsdom
import type { AdminStaffAuditRow, IdentityMe } from "@kit/api-contract";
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
import { AdminShell } from "../components/AdminShell.js";
import { CollectorsPage } from "./CollectorsPage.js";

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
const GONE = "00000000-0000-4000-9000-0000000000c2";
const GONE_STAFF = "00000000-0000-4000-8000-000000000009";
const CLUB = "00000000-0000-4000-9000-0000000000d1";
const OFFER = "00000000-0000-4000-9000-0000000000e1";
const IMPROVE = "00000000-0000-4000-9000-0000000000f1";
const SEASON = "00000000-0000-4000-9000-0000000000a1";
const RUN = "00000000-0000-4000-9000-0000000000a2";

const record = (index: number, over: Partial<AdminStaffAuditRow>): AdminStaffAuditRow => ({
  id: `00000000-0000-4000-9000-${String(index).padStart(12, "0")}`,
  at: "2026-12-02T10:15:00.000Z",
  actor: { id: STAFF.id, email: STAFF.email },
  action: "staff_access.changed",
  target: { type: "user", id: COLLECTOR, label: "collector@example.com" },
  before: { role: "user" },
  after: { role: "admin" },
  reason: null,
  ...over,
});

const RECORDS: AdminStaffAuditRow[] = [
  record(1, {}),
  record(2, {
    actor: { id: GONE_STAFF, email: null },
    action: "user_jersey.taken_down",
    target: { type: "user", id: GONE, label: null },
    before: { userJerseyId: IMPROVE, club: "FC Copenhagen", season: "2024/25", type: "away" },
    after: null,
    reason: "Photos from a shop",
  }),
  record(3, {
    action: "kit_fetch.started",
    target: { type: "club", id: CLUB, label: null },
    before: null,
    after: { seasonId: SEASON, runId: RUN },
  }),
  record(4, {
    action: "offer.changed",
    target: { type: "offer", id: OFFER, label: null },
    before: { trialEnabled: true, trialDays: 3 },
    after: { trialEnabled: false, trialDays: 14 },
  }),
  record(5, {
    action: "vision_improve.applied",
    target: { type: "vision_improve", id: IMPROVE, label: null },
    before: { status: "proposed" },
    after: { status: "applied", aliasText: "FC Kbh" },
  }),
];

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

let audits: URLSearchParams[];
let total: number;
let rows: AdminStaffAuditRow[];
let failing: boolean;
let host: HTMLElement;
let root: Root;
let router: ReturnType<typeof createMemoryRouter>;

async function answer(url: URL): Promise<Response> {
  const path = url.pathname.replace(/^.*\/v1/, "");
  if (path === "/identity/me") {
    return json(STAFF);
  }
  if (path === "/admin/audit") {
    audits.push(url.searchParams);
    return failing ? json({ message: "It is down." }, 503) : json({ total, rows });
  }
  if (path === "/admin/collectors") {
    return json({ total: 0, rows: [] });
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

async function open(entry = "/collectors?table=audit") {
  router = createMemoryRouter(
    createRoutesFromElements(
      <Route element={<AdminShell />}>
        <Route path="/collectors" element={<CollectorsPage />} />
        <Route path="/offer" element={<p>Offer page</p>} />
        <Route path="/collectors/:userId" element={<p>Collector page</p>} />
        <Route path="/stamdata/clubs/:clubId" element={<p>Club page</p>} />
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

const lastAudit = () => audits[audits.length - 1];
const bodyRows = () => [...host.querySelectorAll<HTMLTableRowElement>("tbody > tr.audit-row")];
const cells = (row: HTMLTableRowElement | undefined) =>
  [...(row?.querySelectorAll(":scope > td") ?? [])].map((cell) => cell.textContent?.trim());

function control(name: string): HTMLElement {
  const found = [...host.querySelectorAll<HTMLElement>("button, a, select")].find(
    (element) => (element.getAttribute("aria-label") ?? element.textContent?.trim()) === name,
  );
  if (!found) {
    throw new Error(`No control ${name}`);
  }
  return found;
}

async function press(name: string) {
  await act(async () => control(name).click());
  await settle();
}

async function choose(label: string, value: string) {
  const select = [...host.querySelectorAll<HTMLSelectElement>("select")].find(
    (element) => host.querySelector(`label[for="${element.id}"]`)?.textContent === label,
  );
  if (!select) {
    throw new Error(`No select ${label}`);
  }
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")?.set?.call(select, value);
    select.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await settle();
}

async function click(row: HTMLTableRowElement | undefined) {
  await act(async () => row?.click());
  await settle();
}

beforeEach(() => {
  audits = [];
  total = RECORDS.length;
  rows = RECORDS;
  failing = false;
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

describe("The Audit table", () => {
  it("is a table of User Data, read 50 at a time", async () => {
    await open("/collectors");
    await press("Audit");

    expect(router.state.location.search).toBe("?table=audit");
    expect(lastAudit()?.toString()).toBe("limit=50&offset=0");
    expect([...host.querySelectorAll("thead th")].map((th) => th.textContent)).toEqual([
      "When",
      "Actor",
      "Action",
      "Target",
      "Reason",
      "",
    ]);
  });

  it("names the actor, the action and the target in words", async () => {
    await open();

    expect(bodyRows().map((row) => cells(row).slice(1, 5))).toEqual([
      ["staff@example.com", "Staff access changed", "collector@example.com", "—"],
      ["Deleted Staff", "Jersey taken down", "Deleted collector", "Photos from a shop"],
      ["staff@example.com", "Fetch kits started", "Club", "—"],
      ["staff@example.com", "Offer changed", "Offer", "—"],
      ["staff@example.com", "Vision improve applied", "Vision improve", "—"],
    ]);
    expect(cells(bodyRows()[0])[0]).toMatch(/2 Dec 2026/);
  });

  it("opens the target from its row", async () => {
    await open();
    await click(bodyRows()[0]);
    expect(router.state.location.pathname).toBe(`/collectors/${COLLECTOR}`);

    await act(async () => router.navigate(-1));
    await settle();
    await click(bodyRows()[2]);
    expect(router.state.location.pathname).toBe(`/stamdata/clubs/${CLUB}`);

    await act(async () => router.navigate(-1));
    await settle();
    await click(bodyRows()[3]);
    // The Offer is a place of its own since ticket 41.
    expect(router.state.location.pathname).toBe("/offer");
  });

  it("does not open a target that is gone, or one without a page", async () => {
    await open();
    await click(bodyRows()[1]);
    await click(bodyRows()[4]);
    expect(router.state.location.pathname).toBe("/collectors");
    expect(bodyRows()[1]?.tabIndex).toBe(-1);
  });

  it("shows before and after in plain field names when a row is opened", async () => {
    await open();
    const details = () =>
      [...host.querySelectorAll(".audit-details tbody tr")].map((row) =>
        [...row.children].map((cell) => cell.textContent),
      );

    await press("Details for Offer changed");
    expect(control("Details for Offer changed").getAttribute("aria-expanded")).toBe("true");
    expect(details()).toEqual([
      ["Trial on", "On", "Off"],
      ["Trial days", "3", "14"],
    ]);
    expect(router.state.location.pathname).toBe("/collectors");

    await press("Details for Offer changed");
    expect(details()).toEqual([]);

    await press("Details for Jersey taken down");
    expect(details()).toEqual([
      ["Jersey", IMPROVE, "—"],
      ["Club", "FC Copenhagen", "—"],
      ["Season", "2024/25", "—"],
      ["Type", "away", "—"],
    ]);
  });

  it("filters by action and target type, and returns to page one", async () => {
    total = 120;
    await open("/collectors?table=audit&page=2");
    expect(lastAudit()?.get("offset")).toBe("50");

    await choose("Action", "offer.changed");
    expect(lastAudit()?.get("action")).toBe("offer.changed");
    expect(lastAudit()?.get("offset")).toBe("0");

    await choose("Target", "club");
    expect(lastAudit()?.get("targetType")).toBe("club");
    expect(lastAudit()?.get("action")).toBe("offer.changed");

    await choose("Action", "");
    expect(lastAudit()?.has("action")).toBe(false);
    expect(lastAudit()?.get("targetType")).toBe("club");
  });

  it("filters by an actor from a row, and drops the filter again", async () => {
    await open();
    await press("Show actions by staff@example.com");
    expect(lastAudit()?.get("actorId")).toBe(STAFF.id);
    expect(router.state.location.pathname).toBe("/collectors");

    await press("Clear actor staff@example.com");
    expect(lastAudit()?.has("actorId")).toBe(false);
  });

  it("sends no actor that is not an id", async () => {
    await open("/collectors?table=audit&audit_actor=someone");
    expect(lastAudit()?.has("actorId")).toBe(false);
  });

  it("opens filtered to one target from a toast, and drops it again (ticket 42)", async () => {
    await open(
      `/collectors?table=audit&audit_action=user_jersey.hidden&audit_target=user_jersey&audit_target_id=${STAFF.id}`,
    );
    expect(lastAudit()?.get("targetId")).toBe(STAFF.id);
    expect(lastAudit()?.get("action")).toBe("user_jersey.hidden");
    await press("Clear the one target");
    expect(lastAudit()?.has("targetId")).toBe(false);
    expect(lastAudit()?.get("action")).toBe("user_jersey.hidden");
  });

  it("sends no target that is not an id", async () => {
    await open("/collectors?table=audit&audit_target_id=someone");
    expect(lastAudit()?.has("targetId")).toBe(false);
  });

  it("offers no details for a record without fields, and shows times in words", async () => {
    rows = [
      record(30, { action: "sessions.revoked", before: null, after: null }),
      record(31, {
        action: "entitlement.comp_granted",
        before: { source: null, expires: null },
        after: { source: "comp", expires: "2027-01-31T12:00:00.000Z" },
      }),
    ];
    await open();
    expect(host.querySelector('[aria-label="Details for Sessions ended"]')).toBeNull();

    await press("Details for Comp granted");
    const expires = [...host.querySelectorAll(".audit-details tbody tr")].find(
      (row) => row.firstElementChild?.textContent === "Expires",
    );
    expect(expires?.children[1]?.textContent).toBe("—");
    expect(expires?.children[2]?.textContent).toMatch(/31 Jan 2027/);
  });

  it("keeps its filters over a refresh", async () => {
    await open();
    await choose("Action", "kit_fetch.started");
    await press("Show actions by staff@example.com");
    const { pathname, search } = router.state.location;

    await act(async () => root.unmount());
    root = createRoot(host);
    audits = [];
    await open(`${pathname}${search}`);
    expect(lastAudit()?.get("action")).toBe("kit_fetch.started");
    expect(lastAudit()?.get("actorId")).toBe(STAFF.id);
  });

  it("pages with the shared pager", async () => {
    total = 120;
    rows = Array.from({ length: 50 }, (_, index) => record(index + 10, {}));
    await open();
    expect(host.querySelector(".table-pagination .record-count")?.textContent).toMatch(
      /1–50 of 120/,
    );
    await press("Next");
    expect(lastAudit()?.get("offset")).toBe("50");
  });

  it("says when there is nothing, and when it could not be read", async () => {
    rows = [];
    total = 0;
    await open();
    expect(host.querySelector("tbody")?.textContent).toContain("No Staff actions yet");

    await act(async () => root.unmount());
    root = createRoot(host);
    failing = true;
    await open();
    expect(host.querySelector("tbody")?.textContent).toContain("Could not be loaded.");
  });
});
