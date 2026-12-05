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
import { CollectorsPage } from "./CollectorsPage.js";
import { ReportDrillPage } from "./ReportDrillPage.js";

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
let host: HTMLElement;
let root: Root;
let router: ReturnType<typeof createMemoryRouter>;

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
      earlierReports: { total: earlier.length, rows: earlier },
    };
  }
  return {
    report: current,
    reported: {
      id: REPORTED,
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
      total: 1,
      rows: [{ id: JERSEY, clubLabel: "FC Copenhagen", seasonLabel: "2024/25", type: "home" }],
    },
    earlierReports: { total: earlier.length, rows: earlier },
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
    return json({
      total: shown.length,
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
      handle: "bo_kits",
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
  router = createMemoryRouter(
    createRoutesFromElements(
      <Route element={<AdminShell />}>
        <Route path="/collectors" element={<CollectorsPage />} />
        <Route path="/collectors/reports/:reportId" element={<ReportDrillPage />} />
        <Route path="/collectors/:userId" element={<p>Collector page</p>} />
        <Route path="/collectors/:userId/jerseys/:jerseyId" element={<p>Jersey page</p>} />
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

describe("Report drill", () => {
  it("opens from a row in Reports", async () => {
    await open("/collectors?table=reports");

    await press(`Open report from @anna: Selling fakes`);

    expect(router.state.location.pathname).toBe(`/collectors/reports/${report(1).id}`);
  });

  it("shows the report, the reported Collector, their jerseys and earlier reports", async () => {
    await open(`/collectors/reports/${report(1).id}`);

    expect(page()).toContain("Selling fakes");
    expect(page()).toContain("@anna");
    expect(page()).toContain("Open");
    expect(page()).toContain("@bo");
    expect(page()).toContain("Collects Danish shirts");
    expect(page()).toContain("Aarhus, Denmark");
    expect(page()).toContain("FC Copenhagen");
    expect(page()).toContain("Rude");
    expect(page()).toContain("Spam");
    expect(page()).toContain("Dismissed");
    expect(page()).not.toContain("b@example.com");
  });

  it("opens an earlier report, the jersey and the Collector from the drill", async () => {
    await open(`/collectors/reports/${report(1).id}`);

    await press(`Open report from @anna: Rude`);
    expect(router.state.location.pathname).toBe(`/collectors/reports/${report(2).id}`);
    expect(page()).toContain("Rude");

    await press("Open collector @bo");
    expect(router.state.location.pathname).toBe(`/collectors/${REPORTED}`);

    await act(async () => router.navigate(`/collectors/reports/${report(1).id}`));
    await settle();
    await press("Open jersey FC Copenhagen 2024/25");
    expect(router.state.location.pathname).toBe(`/collectors/${REPORTED}/jerseys/${JERSEY}`);
  });

  it("closes the report from the drill and shows its new status", async () => {
    await open(`/collectors/reports/${report(1).id}`);

    await press("Close report");
    expect(quickReasons()).toEqual(["Nothing against the rules", "Dealt with", "Duplicate report"]);
    await closeAs("actioned", "Hid the jersey");

    expect(closes).toEqual([
      { id: report(1).id, body: { outcome: "actioned", note: "Hid the jersey" } },
    ]);
    expect(page()).toContain("Actioned");
    expect(page()).toContain("Hid the jersey");
    expect(() => control("Close report")).toThrow();
    expect(toast()).toEqual({
      message: "Report closed as actioned.",
      link: `/audit?audit_action=report.closed&audit_target=report&audit_target_id=${report(1).id}`,
    });
  });

  it("suspends the reported Collector with a reason and lifts it again", async () => {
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
    expect(page()).toContain("Suspended by staff@example.com");
    expect(page()).toContain("Sells fakes again");
    expect(toast()).toEqual({
      message: "Collector suspended.",
      link: `/audit?audit_action=user.suspended&audit_target=user&audit_target_id=${REPORTED}`,
    });

    await press("Lift suspension");
    // Lifting has no quick reasons; only the decided ones exist (ticket 42).
    expect(quickReasons()).toEqual([]);
    await writeReason("Proved the shirts real");
    await act(async () => sheetButton("Lift suspension").click());
    await settle();

    expect(suspensions[1]).toEqual({ action: "lift", body: { reason: "Proved the shirts real" } });
    expect(page()).not.toContain("Suspended by");
    expect(toast().message).toBe("Suspension lifted.");
  });

  it("says the reported Collector deleted their account, and still closes", async () => {
    reports = [
      report(1, { reported: { id: REPORTED, email: null, handle: null } }),
      report(2, {
        reporter: { id: report(2).reporter.id, email: null, handle: null },
        reported: { id: REPORTED, email: null, handle: null },
        reason: "Rude",
      }),
    ];
    await open(`/collectors/reports/${report(1).id}`);

    expect(page()).toContain("Report about Deleted collector");
    expect(page()).toContain("This collector deleted their account.");
    expect(page()).not.toContain("@null");
    expect(page()).not.toContain("Jerseys other collectors can see");
    expect(page()).toContain("Rude");
    expect(() => control("Open collector Deleted collector")).toThrow();
    expect(control("Open report from Deleted collector: Rude")).toBeTruthy();

    await press("Close report");
    await closeAs("dismissed", "Account gone");
    expect(closes).toHaveLength(1);
  });

  it("says which jersey the report was filed from and opens it", async () => {
    reports = [
      report(1, {
        userJersey: {
          id: JERSEY,
          row: { id: JERSEY, clubLabel: "FC Copenhagen", seasonLabel: "2024/25", type: "home" },
        },
      }),
    ];
    await open(`/collectors/reports/${report(1).id}`);

    expect(page()).toContain("FC Copenhagen · 2024/25 · home");
    await press("Open reported jersey FC Copenhagen 2024/25 home");
    expect(router.state.location.pathname).toBe(`/collectors/${REPORTED}/jerseys/${JERSEY}`);
  });

  it("opens the reported Conversation's messages with a reason (ticket 33)", async () => {
    messageReads = [];
    reports = [report(1, { conversationId: CONVERSATION })];
    await open(`/collectors/reports/${report(1).id}`);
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
    expect(page()).toContain("@bo");
    expect(page()).toContain("Pay me first");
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
  });
});

describe("Open report count", () => {
  // Admin 2.0 (ticket 41): the count sits beside Reports in the rail, not on a place menu.
  it("shows the count in the rail and on the Reports chip, and updates it after a close", async () => {
    await open("/collectors?table=reports");

    expect(control("Reports, 2 open reports")).toBeTruthy();
    expect(control("Reports, 2 open")).toBeTruthy();
    const readsBefore = countReads;

    await press("Close report from @anna");
    await closeAs("dismissed", "Fine");

    expect(countReads).toBeGreaterThan(readsBefore);
    expect(control("Reports, 1 open report")).toBeTruthy();
    expect(control("Reports, 1 open")).toBeTruthy();
  });

  it("updates the count after a close on the drill", async () => {
    await open(`/collectors/reports/${report(1).id}`);

    await press("Close report");
    await closeAs("dismissed", "Fine");

    expect(control("Reports, 1 open report")).toBeTruthy();
  });

  it("shows nothing when no report is open", async () => {
    reports = reports.map((row) => ({ ...row, status: "dismissed" as const, note: "x" }));
    await open("/collectors?table=reports");

    expect(document.querySelector(".rail-count")).toBeNull();
    expect(control("Reports")).toBeTruthy();
  });
});
