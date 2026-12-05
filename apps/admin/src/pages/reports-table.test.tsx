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
import { AdminShell } from "../components/AdminShell.js";
import { formatOpenFor, ReportsTable } from "./ReportsTable.js";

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

const REPORTED = "00000000-0000-4000-9000-0000000000c2";
const CONVERSATION = "00000000-0000-4000-9000-0000000000d1";
const JERSEY = "00000000-0000-4000-9000-0000000000e1";
const NOW = new Date("2026-12-04T12:00:00.000Z");

const report = (index: number, over: Partial<AdminReportRow> = {}): AdminReportRow => ({
  id: `00000000-0000-4000-9000-${String(index).padStart(12, "0")}`,
  createdAt: "2026-12-02T10:15:00.000Z",
  reporter: { id: "00000000-0000-4000-9000-0000000000c1", email: "a@example.com", handle: "anna" },
  reported: { id: REPORTED, email: "bo@example.com", handle: "bo" },
  reason: "Selling fakes",
  conversationId: null,
  userJersey: null,
  status: "open",
  closedBy: null,
  closedAt: null,
  note: null,
  ...over,
});

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

let reads: URLSearchParams[];
let countReads: number;
let closes: { id: string; body: unknown }[];
let rows: AdminReportRow[];
let failing: boolean;
let host: HTMLElement;
let root: Root;
let router: ReturnType<typeof createMemoryRouter> | undefined;

async function answer(url: URL, init?: RequestInit): Promise<Response> {
  const path = url.pathname.replace(/^.*\/v1/, "");
  if (path.includes("/photos/")) {
    return new Response(new Blob(["jpeg"], { type: "image/jpeg" }), { status: 200 });
  }
  if (path === "/identity/me") {
    return json(STAFF);
  }
  if (path === "/admin/reports") {
    // The rail's count of open reports reads one row; the table reads a page.
    if (url.searchParams.get("limit") !== "1") {
      reads.push(url.searchParams);
    } else {
      countReads += 1;
    }
    if (failing) {
      return json({ message: "The queue is down." }, 503);
    }
    const status = url.searchParams.get("status") ?? "open";
    const shown = rows.filter((row) => row.status === status);
    const offset = Number(url.searchParams.get("offset") ?? 0);
    const limit = Number(url.searchParams.get("limit") ?? 25);
    const count = (value: string) => rows.filter((row) => row.status === value).length;
    return json({
      total: shown.length,
      totalAll: 57,
      views: { open: count("open"), actioned: count("actioned"), dismissed: count("dismissed") },
      facets: {
        reason: [
          { value: "written", count: 4 },
          { value: "none", count: 1 },
        ],
        from: [
          { value: "profile", count: 2 },
          { value: "jersey", count: 2 },
          { value: "conversation", count: 1 },
        ],
      },
      rows: shown.slice(offset, offset + limit),
    });
  }
  const closing = path.match(/^\/admin\/reports\/([^/]+)\/close$/);
  if (closing && init?.method === "POST") {
    const id = closing[1] ?? "";
    const body = JSON.parse(String(init.body));
    closes.push({ id, body });
    rows = rows.map((row) =>
      row.id === id
        ? {
            ...row,
            status: body.outcome,
            closedBy: { id: STAFF.id, email: STAFF.email },
            closedAt: "2026-12-04T11:00:00.000Z",
            note: body.note,
          }
        : row,
    );
    return json(rows.find((row) => row.id === id));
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

async function open(entry = "/reports") {
  if (router) {
    // A second visit in one test starts from a fresh page.
    await act(async () => root.unmount());
    root = createRoot(host);
  }
  const next = createMemoryRouter(
    createRoutesFromElements(
      <Route element={<AdminShell />}>
        <Route path="/reports" element={<ReportsTable />} />
        <Route path="/collectors/reports/:reportId" element={<p>Report page</p>} />
        <Route path="/collectors/:userId" element={<p>Collector page</p>} />
        <Route path="/collectors/:userId/jerseys/:jerseyId" element={<p>Jersey page</p>} />
      </Route>,
    ),
    { initialEntries: [entry] },
  );
  router = next;
  await act(async () => {
    root.render(
      <StrictMode>
        <AuthProvider>
          <RouterProvider router={next} />
        </AuthProvider>
      </StrictMode>,
    );
  });
  await settle();
}

const last = () => reads[reads.length - 1];
const bodyRows = () => [...host.querySelectorAll<HTMLTableRowElement>("tbody tr[data-row]")];
const cells = (row: HTMLTableRowElement | undefined) =>
  [...(row?.querySelectorAll(":scope > td") ?? [])].map((cell) => cell.textContent?.trim());
const headers = () =>
  [...host.querySelectorAll("thead th")].map((th) => th.textContent?.replace(/[↑↓]/g, "").trim());

function control(name: string): HTMLElement {
  const found = [...document.querySelectorAll<HTMLElement>("button, a")].find(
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

async function typeSearch(value: string) {
  const input = host.querySelector<HTMLInputElement>(".data-table-search input");
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, value);
    input?.dispatchEvent(new Event("input", { bubbles: true }));
    await new Promise((resolve) => setTimeout(resolve, 350));
  });
  await settle();
}

async function typeNote(text: string) {
  const area = document.querySelector<HTMLTextAreaElement>("#report-close-note");
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set?.call(area, text);
    area?.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

async function pickOutcome(outcome: string) {
  await act(async () => document.querySelector<HTMLButtonElement>("#report-outcome")?.click());
  const option = [...document.querySelectorAll<HTMLElement>('[role="option"]')].find(
    (element) => element.textContent?.toLowerCase() === outcome,
  );
  await act(async () => option?.click());
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: NOW });
  reads = [];
  countReads = 0;
  closes = [];
  rows = [
    report(1, {
      createdAt: "2026-12-01T12:00:00.000Z",
      userJersey: {
        id: JERSEY,
        row: {
          id: JERSEY,
          clubLabel: "F.C. København",
          seasonLabel: "2023/24",
          type: "home",
          photoPath: `/admin/collectors/${REPORTED}/jerseys/${JERSEY}/photos/p1?variant=grid`,
        },
      },
    }),
    report(2, {
      reason: null,
      conversationId: CONVERSATION,
      createdAt: "2026-12-04T09:00:00.000Z",
    }),
    report(3, {
      status: "actioned",
      createdAt: "2026-11-20T12:00:00.000Z",
      closedBy: { id: STAFF.id, email: STAFF.email },
      closedAt: "2026-11-25T12:00:00.000Z",
      note: "Hid the jersey",
    }),
  ];
  failing = false;
  sessionStorage.setItem(
    "kit.admin.session",
    JSON.stringify({ token: "staff-token", user: STAFF }),
  );
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  // A jersey photo is shown from a blob; not every Node the tests run on has `createObjectURL`.
  vi.stubGlobal("URL", Object.assign(URL, { createObjectURL: () => "blob:photo" }));
  vi.stubGlobal("fetch", (input: string, init?: RequestInit) =>
    answer(new URL(input, "http://localhost"), init),
  );
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  router = undefined;
});

afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  sessionStorage.clear();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("How long a report has been open", () => {
  it.each([
    ["2026-12-04T11:59:30.000Z", "<1 min"],
    ["2026-12-04T11:59:00.000Z", "1 min"],
    ["2026-12-04T11:01:00.000Z", "59 min"],
    ["2026-12-04T11:00:00.000Z", "1 h"],
    ["2026-12-02T12:00:01.000Z", "47 h"],
    ["2026-12-02T12:00:00.000Z", "2 d"],
    ["2026-11-04T12:00:00.000Z", "30 d"],
  ])("from %s to now is %s", (from, shown) => {
    expect(formatOpenFor(from, null)).toBe(shown);
  });

  it("stops at the close", () => {
    expect(formatOpenFor("2026-11-20T12:00:00.000Z", "2026-11-25T12:00:00.000Z")).toBe("5 d");
  });
});

describe("Reports on the data table (ticket 45)", () => {
  it("asks the API for open reports, and shows each status with its count", async () => {
    await open();

    expect(last()?.get("status")).toBe("open");
    expect(last()?.get("limit")).toBe("25");
    expect(last()?.get("offset")).toBe("0");
    const views = [...host.querySelectorAll(".segmented-option")].map((option) => ({
      text: option.textContent,
      pressed: option.getAttribute("aria-pressed"),
    }));
    expect(views).toEqual([
      { text: "Open2", pressed: "true" },
      { text: "Actioned1", pressed: "false" },
      { text: "Dismissed0", pressed: "false" },
    ]);

    await press("Actioned1");
    expect(last()?.get("status")).toBe("actioned");
    expect(router?.state.location.search).toBe("?view=actioned");
    expect(bodyRows()).toHaveLength(1);
    await press("Open2");
    expect(router?.state.location.search).toBe("");
  });

  it("leads each row with the reported photo or Collector, then the reason and how long it is open", async () => {
    await open();

    expect(headers()).toEqual(["Reported", "Reason", "Reporter", "From", "Open for", ""]);
    const [jersey, person] = bodyRows();
    expect(cells(jersey).slice(0, 5)).toEqual([
      "F.C. København2023/24 · home",
      "Selling fakes",
      "@anna",
      "Jersey",
      "3 d",
    ]);
    expect(jersey?.querySelector(".jersey-thumb img")).not.toBeNull();
    expect(person?.querySelector(".jersey-thumb")).toBeNull();
    expect(person?.querySelector(".avatar-initials")?.textContent).toBe("BO");
    expect(cells(person).slice(0, 5)).toEqual([
      "BObobo@example.com",
      "No reason",
      "@anna",
      "Conversation",
      "3 h",
    ]);
    expect(person?.querySelector(".report-reason-line")?.textContent).toBe("No reason");
    expect(jersey?.getAttribute("aria-label")).toBe("Report from @anna: Selling fakes");
  });

  it("shows how long a closed report was open, until it was closed", async () => {
    await open("/reports?view=actioned");
    expect(cells(bodyRows()[0])[4]).toBe("5 d");
  });

  it("names a removed jersey and a deleted Collector", async () => {
    rows = [
      report(4, { userJersey: { id: JERSEY, row: null } }),
      report(5, { reported: { id: REPORTED, email: null, handle: null } }),
    ];
    await open();

    expect(cells(bodyRows()[0])[0]).toBe("Jersey removed");
    expect(cells(bodyRows()[1])[0]).toBe("—Deleted collector");
  });

  it("searches and sorts in the API, and keeps both in the address", async () => {
    await open();

    await typeSearch("fakes");
    expect(last()?.get("q")).toBe("fakes");
    expect(router?.state.location.search).toBe("?q=fakes");
    expect(host.querySelector("tbody mark")?.textContent).toBe("fakes");

    await press("Open for↑");
    expect(last()?.get("sort")).toBe("open_for");
    expect(last()?.get("direction")).toBe("asc");
    await press("Open for↑");
    expect(last()?.get("direction")).toBe("desc");
    expect(router?.state.location.search).toBe("?q=fakes&sort=open_for&direction=desc");
  });

  it("reads search, sort, view and filters back from the address, dropping what it cannot be", async () => {
    await open(
      "/reports?view=dismissed&q=bo&sort=open_for&direction=desc&reason=none,maybe&from=jersey,conversation,email",
    );

    expect(last()?.get("status")).toBe("dismissed");
    expect(last()?.get("q")).toBe("bo");
    expect(last()?.get("sort")).toBe("open_for");
    expect(last()?.get("direction")).toBe("desc");
    expect(last()?.getAll("reason")).toEqual(["none"]);
    expect(last()?.getAll("from")).toEqual(["jersey", "conversation"]);

    await open("/reports?view=closed&sort=filed&direction=sideways");
    expect(last()?.get("status")).toBe("open");
    expect(last()?.has("sort")).toBe(false);
    expect(last()?.has("direction")).toBe(false);
  });

  it("filters on reason and where it was filed from, with the API's counts", async () => {
    await open();

    await press("Filter");
    await press("Reason");
    const values = [...document.querySelectorAll('[role="menuitemcheckbox"]')].map(
      (item) => item.textContent,
    );
    expect(values).toEqual(["Written4", "No reason1"]);
    await press("No reason1");
    expect(last()?.getAll("reason")).toEqual(["none"]);

    await press("Filter");
    await press("Filed from");
    expect(
      [...document.querySelectorAll('[role="menuitemcheckbox"]')].map((item) => item.textContent),
    ).toEqual(["Profile2", "Jersey2", "Conversation1"]);
    await press("Jersey2");
    await press("Conversation1");
    expect(last()?.getAll("from")).toEqual(["jersey", "conversation"]);
    expect(router?.state.location.search).toBe("?reason=none&from=jersey%2Cconversation");

    await press("Clear all");
    expect(router?.state.location.search).toBe("");
  });

  it("says how many reports match out of all", async () => {
    await open();
    expect(host.querySelector(".record-count")?.textContent).toBe("1–2 of 2 · filtered from 57");
  });

  it("opens a report's page from its row", async () => {
    await open();
    await act(async () => bodyRows()[1]?.click());
    await settle();
    expect(router?.state.location.pathname).toBe(`/collectors/reports/${report(2).id}`);
  });

  it("opens the reported Collector and the jersey from the row's menu", async () => {
    await open();
    await press("Actions for Report from @anna: Selling fakes");
    expect(
      [...document.querySelectorAll('[role="menuitem"]')].map((item) => item.textContent),
    ).toEqual(["Open", "Open @bo", "Open jersey", "Close report…"]);
    await press("Open jersey");
    expect(router?.state.location.pathname).toBe(`/collectors/${REPORTED}/jerseys/${JERSEY}`);

    await open();
    await press("Actions for Report from @anna: no reason");
    expect(
      [...document.querySelectorAll('[role="menuitem"]')].map((item) => item.textContent),
    ).toEqual(["Open", "Open @bo", "Close report…"]);
    await press("Open @bo");
    expect(router?.state.location.pathname).toBe(`/collectors/${REPORTED}`);
  });

  it("closes a report from the row's menu, reads the queue again and links the audit log", async () => {
    await open();
    const before = reads.length;
    await press("Actions for Report from @anna: no reason");
    await press("Close report…");
    await pickOutcome("dismissed");
    await typeNote("Nothing in it");
    await press("Close report");

    expect(closes).toEqual([
      { id: report(2).id, body: { outcome: "dismissed", note: "Nothing in it" } },
    ]);
    expect(reads.length).toBeGreaterThan(before);
    expect(bodyRows()).toHaveLength(1);
    expect(document.querySelector(".toast")?.textContent).toContain("Report dismissed.");
  });

  it("asks for the page in the address, and goes back a page when its last report is closed", async () => {
    rows = Array.from({ length: 26 }, (_, index) => report(index + 10));
    await open("/reports?page=2");
    expect(last()?.get("offset")).toBe("25");
    expect(bodyRows()).toHaveLength(1);

    await press("Actions for Report from @anna: Selling fakes");
    await press("Close report…");
    await pickOutcome("dismissed");
    await typeNote("Nothing in it");
    await press("Close report");

    expect(router?.state.location.search).toBe("");
    expect(last()?.get("offset")).toBe("0");
    expect(bodyRows()).toHaveLength(25);
  });

  it("reads the rail's count of open reports again after a close", async () => {
    await open();
    const before = countReads;
    await press("Actions for Report from @anna: no reason");
    await press("Close report…");
    await pickOutcome("dismissed");
    await typeNote("Nothing in it");
    await press("Close report");
    expect(countReads).toBeGreaterThan(before);
  });

  it("keeps two chosen reasons in the address", async () => {
    await open();
    await press("Filter");
    await press("Reason");
    await press("Written4");
    await press("No reason1");
    expect(last()?.getAll("reason")).toEqual(["written", "none"]);
    expect(router?.state.location.search).toBe("?reason=written%2Cnone");
  });

  it("offers no close on a closed report", async () => {
    await open("/reports?view=actioned");
    await press("Actions for Report from @anna: Selling fakes");
    const item = [...document.querySelectorAll('[role="menuitem"]')].find((entry) =>
      entry.textContent?.startsWith("Close report…"),
    );
    expect(item?.getAttribute("aria-disabled")).toBe("true");
    expect(item?.textContent).toBe("Close report…This report is already closed.");
  });

  it("says what is absent, and when the queue could not be loaded", async () => {
    rows = [];
    await open();
    expect(host.querySelector(".data-table-empty h2")?.textContent).toBe("No open reports");
    expect(host.querySelector(".data-table-empty p")?.textContent).toBe(
      "Reports Collectors file in the app appear here.",
    );

    failing = true;
    await open("/reports?view=dismissed");
    expect(host.querySelector('[role="alert"]')?.textContent).toContain("The queue is down.");
  });
});
