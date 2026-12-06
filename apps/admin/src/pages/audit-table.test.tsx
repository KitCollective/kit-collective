// @vitest-environment jsdom
import type { AdminStaffAuditList, AdminStaffAuditRow, IdentityMe } from "@kit/api-contract";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { createMemoryRouter, createRoutesFromElements, RouterProvider } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { adminRoutes } from "../AdminRoutes.js";
import { AuthProvider } from "../auth/AuthProvider.js";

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

const FACETS: AdminStaffAuditList["facets"] = {
  action: [
    { value: "offer.changed", count: 1 },
    { value: "staff_access.changed", count: 3 },
  ],
  targetType: [
    { value: "offer", count: 1 },
    { value: "user", count: 3 },
  ],
  actor: [
    { value: STAFF.id, email: STAFF.email, count: 4 },
    { value: GONE_STAFF, email: null, count: 1 },
  ],
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

let audits: URLSearchParams[];
let total: number;
let totalAll: number;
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
    return failing
      ? json({ message: "It is down." }, 503)
      : json({ total, totalAll, facets: FACETS, rows });
  }
  // The shell's count of open reports.
  if (path === "/admin/reports") {
    return json({ message: "Not in this test" }, 503);
  }
  return json({ message: `Not in this test: ${path}` }, 404);
}

async function settle() {
  for (let turn = 0; turn < 6; turn += 1) {
    await act(async () => {
      await new Promise((resolve) => setImmediate(resolve));
    });
  }
}

async function open(entry = "/audit") {
  // The real routes, so the audit addresses other pages link to are tested as they are.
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

const lastAudit = () => audits[audits.length - 1];
const table = () => host.querySelector('table[aria-label="Audit log"]');
const bodyRows = () => [
  ...(table()?.querySelectorAll<HTMLTableRowElement>("tbody tr[data-row]") ?? []),
];
const cells = (row: HTMLTableRowElement | undefined) =>
  [...(row?.querySelectorAll(":scope > td") ?? [])].map((cell) => cell.textContent?.trim());
const headers = () =>
  [...(table()?.querySelectorAll("thead th") ?? [])].map((th) => th.textContent?.trim());
const button = (name: string) =>
  [...document.querySelectorAll<HTMLButtonElement>("button")].find(
    (element) => (element.getAttribute("aria-label") ?? element.textContent?.trim()) === name,
  );
const menuItems = () =>
  [...document.querySelectorAll<HTMLElement>('[role="menu"] [role^="menuitem"]')].map(
    (item) => item.textContent,
  );
const menuItem = (text: string) =>
  [...document.querySelectorAll<HTMLElement>('[role="menu"] [role^="menuitem"]')].find(
    (item) => item.textContent === text || item.firstChild?.textContent === text,
  );
const tokens = () =>
  [...host.querySelectorAll(".filter-token-values")].map((token) => token.textContent);

async function click(element: Element | undefined | null) {
  if (!(element instanceof HTMLElement)) {
    throw new Error("Nothing to click");
  }
  await act(async () => element.click());
  await settle();
}

beforeEach(() => {
  audits = [];
  total = RECORDS.length;
  totalAll = 40;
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

describe("The Audit log on the data table (ticket 53)", () => {
  it("is the shared data table, read 25 at a time, newest first", async () => {
    await open();

    // The shared data table: its toolbar, filters and footer around the one table style.
    expect(
      table()?.closest(".data-table-block")?.querySelector(".data-table-filters"),
    ).not.toBeNull();
    expect(lastAudit()?.toString()).toBe("limit=25&offset=0");
    expect(headers()).toEqual(["When", "Staff", "Action", "Target", "Reason", "Changes", ""]);
    expect(host.querySelector(".record-count")?.textContent).toBe("1–5 of 5 · filtered from 40");
  });

  it("names the Staff member, the action and the target in words, and the time as written", async () => {
    await open();

    expect(bodyRows().map((row) => cells(row).slice(0, 5))).toEqual([
      [
        "2026-12-02 10:15",
        "staff@example.com",
        "Staff access changed",
        "collector@example.com",
        "—",
      ],
      [
        "2026-12-02 10:15",
        "Deleted Staff",
        "Jersey taken down",
        "Deleted collector",
        "Photos from a shop",
      ],
      ["2026-12-02 10:15", "staff@example.com", "Fetch kits started", "Club", "—"],
      ["2026-12-02 10:15", "staff@example.com", "Offer changed", "Offer", "—"],
      ["2026-12-02 10:15", "staff@example.com", "Vision improve applied", "Vision improve", "—"],
    ]);
  });

  it("shows each changed field as before → after in plain words", async () => {
    rows = [
      RECORDS[3] ?? record(4, {}),
      RECORDS[1] ?? record(2, {}),
      record(30, { action: "sessions.revoked", before: null, after: null }),
      record(31, {
        action: "entitlement.comp_granted",
        before: { source: null, expires: null },
        after: { source: "comp", expires: "2027-01-31T12:00:00.000Z" },
      }),
    ];
    await open();
    const changes = (index: number) =>
      [...(bodyRows()[index]?.querySelectorAll(".audit-change") ?? [])].map(
        (change) => change.textContent,
      );

    expect(changes(0)).toEqual(["Trial on: On → Off", "Trial days: 3 → 14"]);
    expect(changes(1)).toEqual([
      `Jersey: ${IMPROVE} → —`,
      "Club: FC Copenhagen → —",
      "Season: 2024/25 → —",
      "Type: away → —",
    ]);
    expect(changes(2)).toEqual([]);
    expect(cells(bodyRows()[2])[5]).toBe("—");
    expect(changes(3)[0]).toBe("Source: — → comp");
    expect(changes(3)[1]).toMatch(/^Expires: — → 31 Jan 2027/);
  });

  it("opens the target from its row", async () => {
    await open();
    await click(bodyRows()[0]);
    expect(router.state.location.pathname).toBe(`/collectors/${COLLECTOR}`);

    await act(async () => router.navigate("/audit"));
    await settle();
    await click(bodyRows()[2]);
    expect(router.state.location.pathname).toBe(`/stamdata/clubs/${CLUB}`);

    await act(async () => router.navigate("/audit"));
    await settle();
    await click(bodyRows()[3]);
    expect(router.state.location.pathname).toBe("/offer");
  });

  it("does not open a target that is gone, or one without a page, and says so in its menu", async () => {
    await open();
    await click(bodyRows()[1]);
    await click(bodyRows()[4]);
    expect(router.state.location.pathname).toBe("/audit");

    await click(button("Actions for Vision improve applied"));
    const openItem = menuItem("Open the target");
    expect(openItem?.getAttribute("aria-disabled")).toBe("true");
    expect(openItem?.textContent).toContain("This target has no page in Admin.");
  });

  it("keeps a row's actions in its menu: open, the same Staff member, the same target", async () => {
    await open();
    await click(button("Actions for Staff access changed"));
    expect(menuItems()).toEqual([
      "Open the target",
      "Actions by the same Staff member",
      "Actions on the same target",
    ]);

    await click(menuItem("Actions by the same Staff member"));
    expect(lastAudit()?.getAll("actorId")).toEqual([STAFF.id]);
    expect(router.state.location.pathname).toBe("/audit");
    expect(tokens()).toEqual(["Staffstaff@example.com"]);

    await click(button("Actions for Staff access changed"));
    await click(menuItem("Actions on the same target"));
    expect(lastAudit()?.get("targetId")).toBe(COLLECTOR);
    expect(lastAudit()?.getAll("actorId")).toEqual([STAFF.id]);
    expect(tokens()).toEqual(["Staffstaff@example.com", "One targetcollector@example.com"]);

    await click(button("Actions for Fetch kits started"));
    await click(menuItem("Open the target"));
    expect(router.state.location.pathname).toBe(`/stamdata/clubs/${CLUB}`);
  });

  it("offers no same target for a record that names none", async () => {
    rows = [
      record(40, { action: "offer.changed", target: { type: "offer", id: null, label: null } }),
    ];
    await open();
    await click(button("Actions for Offer changed"));
    expect(menuItem("Actions on the same target")?.getAttribute("aria-disabled")).toBe("true");
  });

  describe("Filters with counts", () => {
    const filterButton = () =>
      [...host.querySelectorAll<HTMLButtonElement>(".data-table-filters button")].find(
        (b) => b.textContent === "Filter",
      );

    it("lists action, target and Staff with their counts, and ORs the chosen values", async () => {
      await open("/audit?page=3");
      expect(lastAudit()?.get("offset")).toBe("50");
      await click(filterButton());
      expect(menuItems()).toEqual(["Action", "Target", "Staff"]);

      await click(menuItem("Action"));
      expect(menuItems()).toEqual(["Offer changed1", "Staff access changed3"]);
      await click(menuItem("Offer changed1"));
      expect(lastAudit()?.getAll("action")).toEqual(["offer.changed"]);
      expect(lastAudit()?.get("offset")).toBe("0");
      await click(menuItem("Staff access changed3"));
      expect(lastAudit()?.getAll("action")).toEqual(["offer.changed", "staff_access.changed"]);
      expect(router.state.location.search).toBe(
        "?audit_action=offer.changed%2Cstaff_access.changed",
      );
      expect(tokens()).toEqual(["ActionOffer changed, Staff access changed"]);
    });

    it("ANDs the filters, names a deleted Staff member, and clears all", async () => {
      await open("/audit?audit_target=offer");
      expect(lastAudit()?.getAll("targetType")).toEqual(["offer"]);
      expect(tokens()).toEqual(["TargetOffer"]);
      await click(filterButton());
      await click(menuItem("Target"));
      expect(menuItems()).toEqual(["Offer1", "Collector3"]);
      await click(menuItem("Collector3"));
      expect(lastAudit()?.getAll("targetType")).toEqual(["offer", "user"]);
      await click(menuItem("Collector3"));
      expect(lastAudit()?.getAll("targetType")).toEqual(["offer"]);

      await click(filterButton());
      await click(menuItem("Staff"));
      expect(menuItems()).toEqual(["staff@example.com4", "Deleted Staff1"]);
      await click(menuItem("Deleted Staff1"));
      expect(lastAudit()?.getAll("targetType")).toEqual(["offer"]);
      expect(lastAudit()?.getAll("actorId")).toEqual([GONE_STAFF]);

      await click(button("Clear all"));
      expect(lastAudit()?.toString()).toBe("limit=25&offset=0");
      expect(tokens()).toEqual([]);
    });

    it("names a chosen value no record has now, so it can be chosen off", async () => {
      const ABSENT = "00000000-0000-4000-8000-0000000000aa";
      await open(`/audit?audit_action=report.closed&audit_actor=${ABSENT}`);
      expect(tokens()).toEqual(["ActionReport closed", "StaffThis Staff member"]);
      await click(filterButton());
      await click(menuItem("Action"));
      expect(menuItems()).toEqual(["Offer changed1", "Staff access changed3", "Report closed0"]);
      await click(menuItem("Report closed0"));
      expect(lastAudit()?.has("action")).toBe(false);
    });

    it("drops values no filter has from the address", async () => {
      await open(
        "/audit?audit_action=user.renamed,offer.changed&audit_target=photo&audit_actor=someone",
      );
      expect(lastAudit()?.getAll("action")).toEqual(["offer.changed"]);
      expect(lastAudit()?.has("targetType")).toBe(false);
      expect(lastAudit()?.has("actorId")).toBe(false);
    });
  });

  it("opens filtered to one record from a toast, and drops the one target again (ticket 42)", async () => {
    await open(
      `/audit?audit_action=user_jersey.hidden&audit_target=user_jersey&audit_target_id=${STAFF.id}`,
    );
    expect(lastAudit()?.get("targetId")).toBe(STAFF.id);
    expect(lastAudit()?.getAll("action")).toEqual(["user_jersey.hidden"]);
    expect(lastAudit()?.getAll("targetType")).toEqual(["user_jersey"]);
    expect(tokens()).toEqual(["ActionJersey hidden", "TargetJersey", "One targetThis target"]);

    await click(button("Remove the One target filter"));
    expect(lastAudit()?.has("targetId")).toBe(false);
    expect(lastAudit()?.getAll("action")).toEqual(["user_jersey.hidden"]);
  });

  it("opens the Staff actions on one Collector from the Collectors row menu address", async () => {
    total = 3;
    await open(`/audit?audit_target=user&audit_target_id=${COLLECTOR}`);
    expect(lastAudit()?.getAll("targetType")).toEqual(["user"]);
    expect(lastAudit()?.get("targetId")).toBe(COLLECTOR);
    expect(tokens()).toEqual(["TargetCollector", "One targetcollector@example.com"]);

    // The one target's count is the records under the other filters.
    await click(
      [...host.querySelectorAll<HTMLButtonElement>(".data-table-filters button")].find(
        (b) => b.textContent === "Filter",
      ),
    );
    await click(menuItem("One target"));
    expect(menuItems()).toEqual(["collector@example.com3"]);

    await click(button("Clear all"));
    expect(lastAudit()?.toString()).toBe("limit=25&offset=0");
    expect(tokens()).toEqual([]);
  });

  it("moves an old User Data address to the Audit log with its filters", async () => {
    await open("/collectors?table=audit&audit_action=offer.changed");
    expect(router.state.location.pathname).toBe("/audit");
    expect(lastAudit()?.getAll("action")).toEqual(["offer.changed"]);
  });

  it("sends no target that is not an id", async () => {
    await open("/audit?audit_target_id=someone");
    expect(lastAudit()?.has("targetId")).toBe(false);
  });

  it("pages with the table's pager", async () => {
    total = 120;
    rows = Array.from({ length: 25 }, (_, index) => record(index + 10, {}));
    await open();
    expect(host.querySelector(".record-count")?.textContent).toBe("1–25 of 120 · filtered from 40");
    await click(button("Next"));
    expect(lastAudit()?.get("offset")).toBe("25");
    expect(router.state.location.search).toBe("?page=2");
  });

  it("says when there is nothing, and when it could not be read, with Retry", async () => {
    rows = [];
    total = 0;
    await open();
    expect(table()?.querySelector("tbody")?.textContent).toContain("No Staff actions yet");

    await act(async () => root.unmount());
    root = createRoot(host);
    failing = true;
    await open();
    expect(table()?.querySelector('[role="alert"]')?.textContent).toContain("Retry");
    failing = false;
    await click(button("Retry"));
    expect(bodyRows()).toHaveLength(0);
    expect(table()?.querySelector('[role="alert"]')).toBeNull();
  });
});
