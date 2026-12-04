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

const REPORTED = "00000000-0000-4000-9000-0000000000c2";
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

let reads: URLSearchParams[];
let closes: { id: string; body: unknown }[];
let rows: AdminReportRow[];
let failing: boolean;
let refuseClose: boolean;
let host: HTMLElement;
let root: Root;
let router: ReturnType<typeof createMemoryRouter>;

let photoReads: { path: string; auth: string | null }[] = [];

async function answer(url: URL, init?: RequestInit): Promise<Response> {
  const path = url.pathname.replace(/^.*\/v1/, "");
  if (path.includes("/photos/")) {
    photoReads.push({ path, auth: new Headers(init?.headers).get("authorization") });
    return new Response(new Blob(["jpeg"], { type: "image/jpeg" }), { status: 200 });
  }
  if (path === "/identity/me") {
    return json(STAFF);
  }
  if (path === "/admin/reports") {
    reads.push(url.searchParams);
    if (failing) {
      return json({ message: "It is down." }, 503);
    }
    const status = url.searchParams.get("status") ?? "open";
    const shown = rows.filter((row) => row.status === status);
    return json({ total: shown.length, rows: shown });
  }
  const closing = path.match(/^\/admin\/reports\/([^/]+)\/close$/);
  if (closing && init?.method === "POST") {
    const id = closing[1] ?? "";
    const body = JSON.parse(String(init.body));
    closes.push({ id, body });
    if (refuseClose) {
      return json({ message: "This report is already dismissed." }, 409);
    }
    rows = rows.map((row) =>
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
    return json(rows.find((row) => row.id === id));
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

async function open(entry = "/collectors?table=reports") {
  router = createMemoryRouter(
    createRoutesFromElements(
      <Route element={<AdminShell />}>
        <Route path="/collectors" element={<CollectorsPage />} />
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

const lastRead = () => reads[reads.length - 1];
const bodyRows = () => [...host.querySelectorAll<HTMLTableRowElement>("tbody > tr.report-row")];
const cells = (row: HTMLTableRowElement | undefined) =>
  [...(row?.querySelectorAll(":scope > td") ?? [])].map((cell) => cell.textContent?.trim());

function control(name: string): HTMLElement {
  const found = [...document.querySelectorAll<HTMLElement>("button, a, select")].find(
    (element) => (element.getAttribute("aria-label") ?? element.textContent?.trim()) === name,
  );
  if (!found) {
    throw new Error(`No control ${name}`);
  }
  return found;
}

function closeButtonDisabled(): boolean {
  const button = control("Close report");
  if (!(button instanceof HTMLButtonElement)) {
    throw new Error("Close report is not a button");
  }
  return button.disabled;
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

async function typeNote(text: string) {
  const area = document.querySelector<HTMLTextAreaElement>("#report-close-note");
  if (!area) {
    throw new Error("No note field");
  }
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set?.call(area, text);
    area.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

async function pick(outcome: string) {
  await pickOutcome(outcome);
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

beforeEach(() => {
  reads = [];
  closes = [];
  rows = [
    report(1),
    report(2, { reason: null, conversationId: CONVERSATION }),
    report(3, {
      status: "actioned",
      closedBy: { id: STAFF.id, email: STAFF.email },
      closedAt: "2026-12-02T11:00:00.000Z",
      note: "Hid the jersey",
    }),
  ];
  failing = false;
  refuseClose = false;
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

describe("Reports on User Data", () => {
  it("lists open reports with who, about whom, why and where from", async () => {
    await open();

    expect(lastRead()?.get("status")).toBe("open");
    expect(bodyRows()).toHaveLength(2);
    const [first, second] = bodyRows().map(cells);
    expect(first).toEqual(expect.arrayContaining(["@anna", "@bo", "Selling fakes", "Profile"]));
    expect(second).toEqual(expect.arrayContaining(["—", "Conversation"]));
    expect(host.textContent).toContain("2 reports");
  });

  it("shows closed reports under their status with who closed them and the note", async () => {
    await open();

    await choose("Status", "actioned");

    expect(lastRead()?.get("status")).toBe("actioned");
    expect(router.state.location.search).toContain("report_status=actioned");
    const [row] = bodyRows().map(cells);
    expect(row?.[5]).toContain("staff@example.com");
    expect(row?.[5]).toContain("Hid the jersey");
    expect(() => control(`Close report from @anna`)).toThrow();
  });

  it("closes a report with an outcome and a note and reads the queue again", async () => {
    await open();
    const before = reads.length;

    await press("Close report from @anna");
    expect(closeButtonDisabled()).toBe(true);
    await typeNote("  Hid the jersey  ");
    expect(closeButtonDisabled()).toBe(true);
    await pick("actioned");
    expect(closeButtonDisabled()).toBe(false);
    await press("Close report");

    expect(closes).toEqual([
      { id: report(1).id, body: { outcome: "actioned", note: "Hid the jersey" } },
    ]);
    expect(reads.length).toBeGreaterThan(before);
    expect(bodyRows()).toHaveLength(1);
    expect(document.querySelector("#report-close-note")).toBeNull();
  });

  it("starts the Sheet empty for the next report after a cancel", async () => {
    rows = [report(1), report(4, { reporter: { ...report(4).reporter, handle: "carl" } })];
    await open();

    await press("Close report from @anna");
    await pick("actioned");
    await typeNote("Half written");
    await press("Cancel");
    await press("Close report from @carl");

    expect(document.querySelector<HTMLTextAreaElement>("#report-close-note")?.value).toBe("");
    // No outcome chosen: the Select shows its placeholder (ticket 42).
    expect(document.querySelector("#report-outcome .select-placeholder")?.textContent).toBe(
      "Choose what came of it",
    );
    expect(closeButtonDisabled()).toBe(true);
  });

  it("dismisses when dismissed is chosen", async () => {
    await open();

    await press("Close report from @anna");
    await pick("dismissed");
    await typeNote("Nothing wrong");
    await press("Close report");

    expect(closes[0]?.body).toEqual({ outcome: "dismissed", note: "Nothing wrong" });
  });

  it("keeps the Sheet open with the answer and the note when the close is refused", async () => {
    refuseClose = true;
    await open();

    await press("Close report from @anna");
    await pick("actioned");
    await typeNote("Hid it");
    await press("Close report");

    expect(document.body.textContent).toContain("This report is already dismissed.");
    expect(document.querySelector<HTMLTextAreaElement>("#report-close-note")?.value).toBe("Hid it");
  });

  it("names a Collector who deleted their account as deleted, with no link to open", async () => {
    rows = [
      report(1, { reporter: { id: report(1).reporter.id, email: null, handle: null } }),
      report(2, { reported: { id: REPORTED, email: null, handle: null } }),
    ];
    await open();

    const [first, second] = bodyRows().map(cells);
    expect(first?.[1]).toBe("Deleted collector");
    expect(second?.[2]).toBe("Deleted collector");
    expect(host.textContent).not.toContain("@null");
    expect(() => control("Open Deleted collector")).toThrow();
    expect(control("Close report from Deleted collector")).toBeTruthy();
  });

  it("shows the jersey a report was filed from, opens it, and says when it is gone", async () => {
    const JERSEY = "00000000-0000-4000-9000-0000000000e1";
    const photoPath = `/admin/collectors/${REPORTED}/jerseys/${JERSEY}/photos/p1`;
    photoReads = [];
    rows = [
      report(1, {
        userJersey: {
          id: JERSEY,
          row: {
            id: JERSEY,
            clubLabel: "FC Copenhagen",
            seasonLabel: "2024/25",
            type: "away",
            photoPath,
          },
        },
      }),
      report(2, { userJersey: { id: JERSEY, row: null } }),
    ];
    await open();

    const [first, second] = bodyRows().map(cells);
    expect(first?.[4]).toBe("FC Copenhagen · 2024/25 · away");
    expect(second?.[4]).toBe("Jersey removed");
    expect(photoReads).toEqual([{ path: photoPath, auth: "Bearer staff-token" }]);

    await press("Open jersey FC Copenhagen 2024/25 away");
    expect(router.state.location.pathname).toBe(`/collectors/${REPORTED}/jerseys/${JERSEY}`);
  });

  it("opens the reported Collector from the row", async () => {
    await open();

    await press("Open @bo");

    expect(router.state.location.pathname).toBe(`/collectors/${REPORTED}`);
  });

  it("says when the queue is empty and when it could not be loaded", async () => {
    rows = [];
    await open();
    expect(host.textContent).toContain("No open reports");

    await act(async () => root.unmount());
    root = createRoot(host);
    failing = true;
    await open();
    expect(host.textContent).toContain("Could not be loaded.");
  });
});
