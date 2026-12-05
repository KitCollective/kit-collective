// @vitest-environment jsdom
import type { AdminReportDrill, AdminReportRow, IdentityMe } from "@kit/api-contract";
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
import { ReportDrillPage } from "./ReportDrillPage.js";
import { ReportsTable } from "./ReportsTable.js";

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
const JERSEY = "00000000-0000-4000-9000-0000000000e1";
const CONVERSATION = "00000000-0000-4000-9000-0000000000d1";

const report = (index: number, over: Partial<AdminReportRow> = {}): AdminReportRow => ({
  id: `00000000-0000-4000-9000-${String(index).padStart(12, "0")}`,
  createdAt: "2026-12-02T10:15:00.000Z",
  reporter: { id: "00000000-0000-4000-9000-0000000000c1", email: "a@example.com", handle: "anna" },
  reported: { id: REPORTED, email: "b@example.com", handle: "bo" },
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

let reports: AdminReportRow[];
let countReads: number;
let closes: { id: string; body: unknown }[];
let suspensions: { action: string; body: unknown }[];
let messageReads: { conversationId: string; body: unknown }[] = [];
let suspendedReason: string | null;
/** How many earlier reports the API says there are, when more than it sends. */
let earlierTotal: number | null;
/** How many jerseys others can see, when more than the API sends. */
let jerseyTotal: number;
let host: HTMLElement;
let root: Root;
let router: ReturnType<typeof createMemoryRouter> | undefined;

function drillOf(id: string): AdminReportDrill | null {
  const current = reports.find((row) => row.id === id);
  if (!current) {
    return null;
  }
  const earlier = reports.filter((row) => row.id !== id && row.reported.id === current.reported.id);
  if (current.reported.handle === null) {
    return {
      report: current,
      reported: null,
      jerseys: { total: 0, rows: [] },
      earlierReports: { total: earlierTotal ?? earlier.length, rows: earlier },
    };
  }
  return {
    report: current,
    reported: {
      id: current.reported.id,
      handle: "bo",
      aboutMe: "Collects Danish shirts",
      countryLabel: "Denmark",
      city: "Aarhus",
      avatarPath: null,
      suspended: suspendedReason
        ? {
            at: "2026-12-02T12:00:00.000Z",
            by: { id: STAFF.id, email: STAFF.email },
            reason: suspendedReason,
          }
        : null,
    },
    jerseys: {
      total: jerseyTotal,
      rows: [{ id: JERSEY, clubLabel: "FC Copenhagen", seasonLabel: "2024/25", type: "home" }],
    },
    earlierReports: { total: earlierTotal ?? earlier.length, rows: earlier },
  };
}

async function answer(url: URL, init?: RequestInit): Promise<Response> {
  const path = url.pathname.replace(/^.*\/v1/, "");
  if (path === "/identity/me") {
    return json(STAFF);
  }
  if (path === "/admin/reports") {
    const status = url.searchParams.get("status") ?? "open";
    const shown = reports.filter((row) => row.status === status);
    if (url.searchParams.get("limit") === "1") {
      countReads += 1;
    }
    const count = (value: string) => reports.filter((row) => row.status === value).length;
    // The answer the API gives the data table, which the rail's count reads too.
    return json({
      total: shown.length,
      totalAll: reports.length,
      views: { open: count("open"), actioned: count("actioned"), dismissed: count("dismissed") },
      facets: { reason: [], from: [] },
      rows: shown.slice(0, Number(url.searchParams.get("limit"))),
    });
  }
  const closing = path.match(/^\/admin\/reports\/([^/]+)\/close$/);
  if (closing && init?.method === "POST") {
    const id = closing[1] ?? "";
    const body = JSON.parse(String(init.body));
    closes.push({ id, body });
    reports = reports.map((row) =>
      row.id === id
        ? {
            ...row,
            status: body.outcome,
            closedBy: { id: STAFF.id, email: STAFF.email },
            closedAt: "2026-12-02T11:00:00.000Z",
            note: body.note,
          }
        : row,
    );
    return json(reports.find((row) => row.id === id));
  }
  const suspending = path.match(/^\/admin\/collectors\/([^/]+)\/(suspend|lift)$/);
  if (suspending && init?.method === "POST") {
    const body = JSON.parse(String(init.body));
    suspensions.push({ action: suspending[2] ?? "", body });
    suspendedReason = suspending[2] === "suspend" ? body.reason : null;
    // The page reads the drill again; this answer is the Collector drill, which it ignores.
    return json({
      id: REPORTED,
      email: "b@example.com",
      role: "user",
      jerseyCount: 1,
      adminCount: 1,
      createdAt: "2026-01-01T00:00:00.000Z",
      monogram: "BO",
      entitlement: { live: false, source: null, expires: null, trialUsed: false },
      suspended: null,
    });
  }
  const messages = path.match(/^\/admin\/conversations\/([^/]+)\/messages$/);
  if (messages && init?.method === "POST") {
    messageReads.push({
      conversationId: messages[1] ?? "",
      body: JSON.parse(String(init.body)),
    });
    return json({
      reportId: report(1).id,
      messages: [
        {
          id: "00000000-0000-4000-9000-000000000201",
          senderId: REPORTED,
          kind: "text",
          text: "Pay me first",
          hasPhoto: false,
          bidAmountDkk: null,
          bidStatus: null,
          createdAt: "2026-12-02T10:00:00.000Z",
        },
      ],
    });
  }
  const reading = path.match(/^\/admin\/reports\/([^/]+)$/);
  if (reading) {
    const drill = drillOf(reading[1] ?? "");
    return drill ? json(drill) : json({ message: "Report not found" }, 404);
  }
  if (path === "/admin/collectors") {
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
  if (router) {
    // A second visit in one test starts from a fresh page.
    await act(async () => root.unmount());
    root = createRoot(host);
  }
  const next = createMemoryRouter(
    createRoutesFromElements(
      <Route element={<AdminShell />}>
        <Route path="/reports" element={<ReportsTable />} />
        <Route path="/collectors/reports/:reportId" element={<ReportDrillPage />} />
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

function control(name: string): HTMLElement {
  const found = [...document.querySelectorAll<HTMLElement>("button, a, tr")].find(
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

async function writeReason(value: string) {
  const area = document.querySelector<HTMLTextAreaElement>("#suspend-reason");
  if (!area) {
    throw new Error("No suspend Sheet");
  }
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set?.call(area, value);
    area.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

function sheetButton(name: string): HTMLButtonElement {
  const found = [...document.querySelectorAll<HTMLButtonElement>('[role="dialog"] button')].find(
    (element) => element.textContent?.trim() === name,
  );
  if (!found) {
    throw new Error(`No Sheet button ${name}`);
  }
  return found;
}

async function pickOutcome(outcome: string) {
  const trigger = document.querySelector<HTMLButtonElement>("#report-outcome");
  if (!trigger) {
    throw new Error("No outcome field");
  }
  await act(async () => trigger.click());
  const option = [...document.querySelectorAll<HTMLElement>('[role="option"]')].find(
    (element) => element.textContent?.toLowerCase() === outcome,
  );
  if (!option) {
    throw new Error(`No outcome ${outcome}`);
  }
  await act(async () => option.click());
}

async function closeAs(outcome: string, note: string) {
  const area = document.querySelector<HTMLTextAreaElement>("#report-close-note");
  if (!area) {
    throw new Error("No close Sheet");
  }
  await pickOutcome(outcome);
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set?.call(area, note);
    area.dispatchEvent(new Event("input", { bubbles: true }));
  });
  const confirm = [...document.querySelectorAll<HTMLButtonElement>("[role='dialog'] button")].find(
    (button) => button.textContent?.trim() === "Close report",
  );
  if (!confirm) {
    throw new Error("No confirm button in the Sheet");
  }
  await act(async () => confirm.click());
  await settle();
}

const page = () => host.textContent ?? "";
/** The toast's message and its audit link (ticket 42). */
const toast = () => ({
  message: host.querySelector(".toast > span")?.textContent ?? null,
  link: host.querySelector(".toast a")?.getAttribute("href") ?? null,
});
const quickReasons = () =>
  [...document.querySelectorAll('[role="dialog"] .quick-reasons button')].map(
    (chip) => chip.textContent,
  );

beforeEach(() => {
  reports = [
    report(1, { reason: "Selling fakes" }),
    report(2, { reason: "Rude", createdAt: "2026-12-01T09:00:00.000Z" }),
    report(3, {
      reason: "Spam",
      createdAt: "2026-11-30T09:00:00.000Z",
      status: "dismissed",
      closedBy: { id: STAFF.id, email: STAFF.email },
      closedAt: "2026-11-30T10:00:00.000Z",
      note: "Fine",
    }),
  ];
  countReads = 0;
  closes = [];
  suspensions = [];
  suspendedReason = null;
  earlierTotal = null;
  jerseyTotal = 1;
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
  vi.unstubAllGlobals();
});

const header = () => host.querySelector(".record-header");
const main = () => host.querySelector(".record-main")?.textContent ?? "";
/** The rail's details as label → text. */
const rail = () =>
  Object.fromEntries(
    [...host.querySelectorAll(".record-rail dl > div")].map((entry) => [
      entry.querySelector("dt")?.textContent,
      entry.querySelector("dd")?.textContent,
    ]),
  );
const headerActions = () =>
  [...(header()?.querySelectorAll(".record-header-actions button") ?? [])].map(
    (button) => button.textContent,
  );
const path = () => router?.state.location.pathname;

describe("The report's record page (ticket 45)", () => {
  it("opens from a row in Reports", async () => {
    await open("/reports");
    await press("Report from @anna: Selling fakes");
    expect(path()).toBe(`/collectors/reports/${report(1).id}`);
  });

  it("puts the decisions in the header, the reversible one first", async () => {
    await open(`/collectors/reports/${report(1).id}`);

    expect(header()?.querySelector("h2")?.textContent).toBe("Report about @bo");
    expect(header()?.querySelector(".record-header-state")?.innerHTML).toBe(
      '<span class="status-pill status-pill--warning">Open</span>',
    );
    expect(headerActions()).toEqual(["Suspend", "Close report"]);
    expect(
      [...(header()?.querySelectorAll(".record-header-actions button") ?? [])].map(
        (button) => button.className,
      ),
    ).toEqual(["btn btn-secondary", "btn btn-primary"]);
  });

  it("shows the reporter's words in the main column and the facts in the rail", async () => {
    await open(`/collectors/reports/${report(1).id}`);

    expect(host.querySelector(".record-main .report-words")?.textContent).toBe("Selling fakes");
    expect(host.querySelector(".record-main h3")?.textContent).toBe("What @anna wrote");
    expect(rail()).toEqual({
      "Reported collector": "@boAarhus, DenmarkCollects Danish shirts",
      Filed: "2026-12-02 10:15",
      "Open for": expect.stringMatching(/^\d+ (min|h|d)$/),
      Reporter: "@anna",
      "Filed from": "Profile",
      "Earlier reports": "2026-12-01 · Open · Rude2026-11-30 · Dismissed · Spam",
    });
    // As other Collectors see the reported Collector: no e-mail.
    expect(host.textContent).not.toContain("b@example.com");
    expect(main()).toContain("FC Copenhagen");
  });

  it("opens an earlier report, the reporter, the reported Collector and their jerseys", async () => {
    await open(`/collectors/reports/${report(1).id}`);

    await press("Report from @anna: Rude");
    expect(path()).toBe(`/collectors/reports/${report(2).id}`);
    expect(host.querySelector(".report-words")?.textContent).toBe("Rude");

    await press("Open collector @bo");
    expect(path()).toBe(`/collectors/${REPORTED}`);

    await open(`/collectors/reports/${report(1).id}`);
    await press("Open collector @anna");
    expect(path()).toBe(`/collectors/${report(1).reporter.id}`);

    await open(`/collectors/reports/${report(1).id}`);
    await press("Open jersey FC Copenhagen 2024/25");
    expect(path()).toBe(`/collectors/${REPORTED}/jerseys/${JERSEY}`);
  });

  it("says when no reason was written and there is no earlier report", async () => {
    reports = [report(1, { reason: null })];
    await open(`/collectors/reports/${report(1).id}`);
    expect(host.querySelector(".report-words")?.textContent).toBe("No reason given.");
    expect(rail()["Earlier reports"]).toBe("None");
  });

  it("says how many earlier reports there are when the page shows only some", async () => {
    reports = [report(1), report(2, { reason: "Rude" })];
    earlierTotal = 9;
    await open(`/collectors/reports/${report(1).id}`);
    expect(rail()["Earlier reports"]).toBe("2026-12-02 · Open · RudeShowing 1 of 9.");
  });

  it("says how many jerseys there are when the page shows only some", async () => {
    jerseyTotal = 12;
    await open(`/collectors/reports/${report(1).id}`);
    expect(
      host.querySelector('.record-main section[aria-label="Jerseys"] .type-caption')?.textContent,
    ).toBe("Showing 1 of 12 jerseys.");
  });

  it("closes the report from the header and shows how it was closed", async () => {
    await open(`/collectors/reports/${report(1).id}`);

    await press("Close report");
    expect(quickReasons()).toEqual(["Nothing against the rules", "Dealt with", "Duplicate report"]);
    await closeAs("actioned", "Hid the jersey");

    expect(closes).toEqual([
      { id: report(1).id, body: { outcome: "actioned", note: "Hid the jersey" } },
    ]);
    expect(header()?.querySelector(".record-header-state")?.innerHTML).toBe(
      '<span class="status-pill">Actioned</span>',
    );
    expect(headerActions()).toEqual(["Suspend"]);
    expect(rail().Closed).toBe("2026-12-02 11:00 by staff@example.com");
    expect(rail().Note).toBe("Hid the jersey");
    expect(toast()).toEqual({
      message: "Report closed as actioned.",
      link: `/audit?audit_action=report.closed&audit_target=report&audit_target_id=${report(1).id}`,
    });
  });

  it("suspends the reported Collector from the header and lifts it again", async () => {
    await open(`/collectors/reports/${report(1).id}`);

    await press("Suspend");
    expect(quickReasons()).toEqual([
      "Repeated reports",
      "Harassment in Conversations",
      "Fake deals",
    ]);
    await writeReason("Sells fakes again");
    await act(async () => sheetButton("Suspend").click());
    await settle();

    expect(suspensions).toEqual([{ action: "suspend", body: { reason: "Sells fakes again" } }]);
    expect(rail()["Reported collector"]).toContain("Suspended");
    expect(rail()["Reported collector"]).toContain(
      "Suspended by staff@example.com, 2026-12-02 12:00: Sells fakes again",
    );
    expect(host.querySelector(".record-rail .status-pill--danger")?.textContent).toBe("Suspended");
    expect(toast()).toEqual({
      message: "Collector suspended.",
      link: `/audit?audit_action=user.suspended&audit_target=user&audit_target_id=${REPORTED}`,
    });
    expect(headerActions()).toEqual(["Lift suspension", "Close report"]);

    await press("Lift suspension");
    expect(quickReasons()).toEqual([]);
    await writeReason("Proved the shirts real");
    await act(async () => sheetButton("Lift suspension").click());
    await settle();

    expect(suspensions[1]).toEqual({ action: "lift", body: { reason: "Proved the shirts real" } });
    expect(page()).not.toContain("Suspended by");
    expect(toast().message).toBe("Suspension lifted.");
  });

  it("offers no suspension for one's own account", async () => {
    reports = [report(1, { reported: { id: STAFF.id, email: STAFF.email, handle: "bo" } })];
    await open(`/collectors/reports/${report(1).id}`);
    const suspend = control("Suspend");
    expect(suspend instanceof HTMLButtonElement && suspend.disabled).toBe(true);
    expect(suspend.getAttribute("title")).toBe("You cannot suspend your own account.");
  });

  it("says the reported Collector deleted their account, offers no suspension, and still closes", async () => {
    reports = [
      report(1, { reported: { id: REPORTED, email: null, handle: null } }),
      report(2, {
        reporter: { id: report(2).reporter.id, email: null, handle: null },
        reported: { id: REPORTED, email: null, handle: null },
        reason: "Rude",
      }),
    ];
    await open(`/collectors/reports/${report(1).id}`);

    expect(header()?.querySelector("h2")?.textContent).toBe("Report about Deleted collector");
    expect(rail()["Reported collector"]).toBe("This collector deleted their account.");
    expect(page()).not.toContain("@null");
    expect(page()).not.toContain("Jerseys other collectors can see");
    expect(headerActions()).toEqual(["Close report"]);
    expect(() => control("Open collector Deleted collector")).toThrow();
    expect(control("Report from Deleted collector: Rude")).toBeTruthy();

    await press("Close report");
    await closeAs("dismissed", "Account gone");
    expect(closes).toHaveLength(1);
  });

  it("shows the jersey the report was filed from in the main column and opens it", async () => {
    reports = [
      report(1, {
        userJersey: {
          id: JERSEY,
          row: { id: JERSEY, clubLabel: "FC Copenhagen", seasonLabel: "2024/25", type: "home" },
        },
      }),
    ];
    await open(`/collectors/reports/${report(1).id}`);

    expect(rail()["Filed from"]).toBe("Jersey");
    const section = host.querySelector('.record-main section[aria-label="Reported jersey"]');
    expect(section?.querySelector(".jersey-cell")?.textContent).toBe("FC Copenhagen2024/25 · home");
    await press("Open reported jersey FC Copenhagen 2024/25 home");
    expect(path()).toBe(`/collectors/${REPORTED}/jerseys/${JERSEY}`);
  });

  it("says when the reported jersey is gone", async () => {
    reports = [report(1, { userJersey: { id: JERSEY, row: null } })];
    await open(`/collectors/reports/${report(1).id}`);
    expect(main()).toContain("The jersey was removed.");
    expect(() => control("Open reported jersey")).toThrow();
  });

  it("opens the reported Conversation's messages with a reason (ADR-0075)", async () => {
    messageReads = [];
    reports = [report(1, { conversationId: CONVERSATION })];
    await open(`/collectors/reports/${report(1).id}`);
    expect(rail()["Filed from"]).toBe("Conversation");
    expect(page()).not.toContain("Pay me first");

    await press("Open messages");
    const area = document.querySelector<HTMLTextAreaElement>("#open-messages-reason");
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set?.call(
        area,
        "Checking the report",
      );
      area?.dispatchEvent(new Event("input", { bubbles: true }));
    });
    const confirms = [...document.querySelectorAll<HTMLButtonElement>("button")].filter(
      (button) => button.textContent?.trim() === "Open messages",
    );
    await act(async () => confirms[confirms.length - 1]?.click());
    await settle();

    expect(messageReads).toEqual([
      { conversationId: CONVERSATION, body: { reason: "Checking the report" } },
    ]);
    expect(main()).toContain("Pay me first");
    expect(toast()).toEqual({
      message: "Messages opened.",
      link: `/audit?audit_action=conversation.read&audit_target=conversation&audit_target_id=${CONVERSATION}`,
    });
  });

  it("offers no messages for a report filed from a profile or a jersey", async () => {
    reports = [report(1)];
    await open(`/collectors/reports/${report(1).id}`);
    expect(() => control("Open messages")).toThrow();
  });

  it("says when the report does not exist", async () => {
    await open("/collectors/reports/00000000-0000-4000-9000-000000000099");
    expect(page()).toContain("Report not found");
    expect(headerActions()).toEqual([]);
  });
});

describe("Open report count", () => {
  // Admin 2.0 (ticket 41): the count sits beside Reports in the rail.
  it("reads the table's answer, and updates after a close from the list", async () => {
    await open("/reports");

    expect(control("Reports, 2 open reports")).toBeTruthy();
    const readsBefore = countReads;

    await press("Actions for Report from @anna: Selling fakes");
    await press("Close report…");
    await closeAs("dismissed", "Fine");

    expect(countReads).toBeGreaterThan(readsBefore);
    expect(control("Reports, 1 open report")).toBeTruthy();
  });

  it("updates the count after a close on the report's page", async () => {
    await open(`/collectors/reports/${report(1).id}`);

    await press("Close report");
    await closeAs("dismissed", "Fine");

    expect(control("Reports, 1 open report")).toBeTruthy();
  });

  it("shows nothing when no report is open", async () => {
    reports = reports.map((row) => ({ ...row, status: "dismissed" as const, note: "x" }));
    await open("/reports");

    expect(document.querySelector(".rail-count")).toBeNull();
    expect(control("Reports")).toBeTruthy();
  });
});
