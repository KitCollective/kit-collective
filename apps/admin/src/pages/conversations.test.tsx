// @vitest-environment jsdom
import type { AdminConversationDrill, AdminConversationRow, IdentityMe } from "@kit/api-contract";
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
import { ConversationDrillPage } from "./ConversationDrillPage.js";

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

const ANNA = { id: "00000000-0000-4000-9000-0000000000a1", email: "a@example.com", handle: "anna" };
const BO = { id: "00000000-0000-4000-9000-0000000000b1", email: "b@example.com", handle: "bo" };
const CONVERSATION = "00000000-0000-4000-9000-0000000000c1";
const JERSEY = "00000000-0000-4000-9000-0000000000d1";
const REPORT = "00000000-0000-4000-9000-0000000000e1";
const OTHER = "00000000-0000-4000-9000-0000000000c2";

const jersey = {
  id: JERSEY,
  ownerId: BO.id,
  clubLabel: "F.C. København",
  seasonLabel: "2023/24",
  type: "home" as const,
};
const bid = {
  id: "00000000-0000-4000-9000-0000000000f1",
  senderId: ANNA.id,
  amountDkk: 400,
  status: "declined" as const,
  createdAt: "2026-12-02T10:00:00.000Z",
  userJersey: jersey,
};

const ROW: AdminConversationRow = {
  id: CONVERSATION,
  collectors: [ANNA, BO],
  userJersey: jersey,
  latestBid: bid,
  messageCount: 4,
  reported: true,
  lastActivityAt: "2026-12-02T10:15:00.000Z",
};

const DRILL: AdminConversationDrill = {
  id: CONVERSATION,
  collectors: [ANNA, BO],
  createdAt: "2026-12-01T09:00:00.000Z",
  lastActivityAt: "2026-12-02T10:15:00.000Z",
  messageCount: 4,
  bids: [bid],
  reports: [
    { id: REPORT, createdAt: "2026-12-02T10:20:00.000Z", status: "open", reporterHandle: "anna" },
  ],
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

let reads: URLSearchParams[];
let opens: { path: string; body: unknown }[];
let drill: AdminConversationDrill;
let refuseOpen: boolean;
let host: HTMLElement;
let root: Root;
let router: ReturnType<typeof createMemoryRouter>;

async function answer(url: URL, init?: RequestInit): Promise<Response> {
  const path = url.pathname.replace(/^.*\/v1/, "");
  if (path === `/admin/conversations/${CONVERSATION}/messages` && init?.method === "POST") {
    opens.push({ path, body: JSON.parse(String(init.body)) });
    if (refuseOpen) {
      return json({ message: "No report names this conversation." }, 403);
    }
    return json({
      reportId: REPORT,
      messages: [
        {
          id: "00000000-0000-4000-9000-000000000101",
          senderId: ANNA.id,
          kind: "text",
          text: "Is it still for sale?",
          hasPhoto: false,
          bidAmountDkk: null,
          bidStatus: null,
          createdAt: "2026-12-02T10:00:00.000Z",
        },
        {
          id: "00000000-0000-4000-9000-000000000102",
          senderId: BO.id,
          kind: "bid",
          text: null,
          hasPhoto: false,
          bidAmountDkk: 400,
          bidStatus: "declined",
          createdAt: "2026-12-02T10:05:00.000Z",
        },
      ],
    });
  }
  if (path === "/identity/me") {
    return json(STAFF);
  }
  if (path === "/admin/reports") {
    return json({ total: 0, rows: [] });
  }
  if (path === "/admin/conversations") {
    reads.push(url.searchParams);
    return json({ total: 1, rows: [ROW] });
  }
  if (path === `/admin/conversations/${CONVERSATION}` || path === `/admin/conversations/${OTHER}`) {
    return json(drill);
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

async function open(entry: string) {
  router = createMemoryRouter(
    createRoutesFromElements(
      <Route element={<AdminShell />}>
        <Route path="/collectors" element={<CollectorsPage />} />
        <Route
          path="/collectors/conversations/:conversationId"
          element={<ConversationDrillPage />}
        />
        <Route path="/collectors/reports/:reportId" element={<p>Report page</p>} />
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

function control(name: string): HTMLElement {
  // The page's own control first: the rail names the same places.
  const named = (scope: ParentNode) =>
    [...scope.querySelectorAll<HTMLElement>("button, a, select, tr")].find(
      (element) => (element.getAttribute("aria-label") ?? element.textContent?.trim()) === name,
    );
  const page = document.querySelector("main");
  const found = (page ? named(page) : undefined) ?? named(document);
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

async function search(value: string) {
  await act(async () => {
    const input = host.querySelector<HTMLInputElement>("input[type=search]");
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, value);
    input?.dispatchEvent(new Event("input", { bubbles: true }));
    await new Promise((resolve) => setTimeout(resolve, 400));
  });
  await settle();
}

beforeEach(() => {
  reads = [];
  opens = [];
  drill = DRILL;
  refuseOpen = false;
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

describe("Conversations on User Data (ticket 32)", () => {
  it("is a User Data chip that lists who, the jersey, the latest bid, the count and reported", async () => {
    await open("/collectors");
    await press("Conversations");

    expect(router.state.location.search).toContain("table=conversations");
    const row = host.querySelector("tbody tr");
    const text = row?.textContent ?? "";
    for (const part of [
      "@anna and @bo",
      "F.C. København · 2023/24 · home",
      "400 kr · Declined",
      "4",
      "Reported",
    ]) {
      expect(text).toContain(part);
    }
  });

  it("searches by handle and filters by reported, in the address", async () => {
    await open("/collectors?table=conversations");
    await search("anna");
    expect(lastRead()?.get("q")).toBe("anna");

    await choose("Reported", "true");
    expect(lastRead()?.get("reported")).toBe("true");
    expect(lastRead()?.get("q")).toBe("anna");
    expect(router.state.location.search).toContain("reported=true");

    await choose("Reported", "");
    expect(lastRead()?.has("reported")).toBe(false);
  });

  it("opens the drill from a row", async () => {
    await open("/collectors?table=conversations");
    await press("Open conversation between @anna and @bo");
    expect(router.state.location.pathname).toBe(`/collectors/conversations/${CONVERSATION}`);
  });
});

describe("Conversation drill (ticket 32)", () => {
  it("shows the Collectors, the bids and the reports, with the messages closed", async () => {
    await open(`/collectors/conversations/${CONVERSATION}`);

    expect(host.textContent).toContain("Conversation between @anna and @bo");
    const messages = host.querySelector('section[aria-label="Messages"]');
    expect(messages?.textContent).toContain("4 messages, closed.");
    // Closed until Staff asks with a reason (ticket 33): the way in is a button, not the text.
    expect(messages?.querySelector("button")?.textContent).toBe("Open messages");
    expect(messages?.querySelector('ol[aria-label="Messages"]')).toBeNull();

    expect(host.textContent).toContain("400 kr");
    expect(host.textContent).toContain("Declined");

    await press("Open jersey F.C. København · 2023/24 · home");
    expect(router.state.location.pathname).toBe(`/collectors/${BO.id}/jerseys/${JERSEY}`);
  });

  it("links each report", async () => {
    await open(`/collectors/conversations/${CONVERSATION}`);
    await press("Open report from @anna");
    expect(router.state.location.pathname).toBe(`/collectors/reports/${REPORT}`);
  });

  it("links each Collector", async () => {
    await open(`/collectors/conversations/${CONVERSATION}`);
    await press("Open collector @bo");
    expect(router.state.location.pathname).toBe(`/collectors/${BO.id}`);
  });
});

async function typeReason(text: string) {
  const area = document.querySelector<HTMLTextAreaElement>("#open-messages-reason");
  if (!area) {
    throw new Error("No reason field");
  }
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set?.call(area, text);
    area.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

/** The Sheet's own confirm button, not the one on the page that opened it. */
function sheetConfirm(): HTMLButtonElement {
  const buttons = [...document.querySelectorAll<HTMLButtonElement>("button")].filter(
    (button) => button.textContent?.trim() === "Open messages",
  );
  const last = buttons[buttons.length - 1];
  if (!last) {
    throw new Error("No confirm");
  }
  return last;
}

describe("Open messages on a reported Conversation (ticket 33)", () => {
  it("asks for a reason, sends it, and shows the messages with who sent them", async () => {
    await open(`/collectors/conversations/${CONVERSATION}`);
    expect(opens).toEqual([]);
    expect(host.textContent).not.toContain("Is it still for sale?");

    await press("Open messages");
    expect(sheetConfirm().disabled).toBe(true);
    await typeReason("   ");
    expect(sheetConfirm().disabled).toBe(true);
    await typeReason("Checking the report");
    await act(async () => sheetConfirm().click());
    await settle();

    expect(opens).toEqual([
      {
        path: `/admin/conversations/${CONVERSATION}/messages`,
        body: { reason: "Checking the report" },
      },
    ]);
    const log = host.querySelector('ol[aria-label="Messages"]')?.textContent ?? "";
    expect(log).toContain("@anna");
    expect(log).toContain("Is it still for sale?");
    expect(log).toContain("Bid: 400 kr · Declined");
  });

  it("keeps nothing once Staff leaves: back on the page, the messages are closed again", async () => {
    await open(`/collectors/conversations/${CONVERSATION}`);
    await press("Open messages");
    await typeReason("Checking");
    await act(async () => sheetConfirm().click());
    await settle();
    expect(host.textContent).toContain("Is it still for sale?");

    await act(async () => router.navigate("/collectors?table=conversations"));
    await settle();
    await act(async () => router.navigate(`/collectors/conversations/${CONVERSATION}`));
    await settle();
    expect(host.textContent).not.toContain("Is it still for sale?");
    expect(opens).toHaveLength(1);
  });

  it("says why when the API refuses, and shows no messages", async () => {
    refuseOpen = true;
    await open(`/collectors/conversations/${CONVERSATION}`);
    await press("Open messages");
    await typeReason("Checking");
    await act(async () => sheetConfirm().click());
    await settle();

    expect(document.body.textContent).toContain("No report names this conversation.");
    expect(host.querySelector('ol[aria-label="Messages"]')).toBeNull();
  });

  it("closes them again when Staff moves to another Conversation's page", async () => {
    await open(`/collectors/conversations/${CONVERSATION}`);
    await press("Open messages");
    await typeReason("Checking");
    await act(async () => sheetConfirm().click());
    await settle();
    expect(host.textContent).toContain("Is it still for sale?");

    drill = { ...DRILL, id: OTHER };
    await act(async () => router.navigate(`/collectors/conversations/${OTHER}`));
    await settle();
    expect(host.textContent).not.toContain("Is it still for sale?");
  });

  it("offers no way in when no report names the Conversation", async () => {
    drill = { ...DRILL, reports: [] };
    await open(`/collectors/conversations/${CONVERSATION}`);
    expect(() => control("Open messages")).toThrow();
    expect(host.textContent).toContain("cannot be opened");
  });
});
