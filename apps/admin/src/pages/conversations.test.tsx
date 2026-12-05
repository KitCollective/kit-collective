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
import { ConversationDrillPage } from "./ConversationDrillPage.js";
import { ConversationsTable } from "./ConversationsTable.js";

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
  photoPath: `/admin/collectors/${BO.id}/jerseys/${JERSEY}/photos/p1?variant=grid`,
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
let rows: AdminConversationRow[];
let opens: { path: string; body: unknown }[];
let drill: AdminConversationDrill;
let refuseOpen: boolean;
let host: HTMLElement;
let root: Root;
let router: ReturnType<typeof createMemoryRouter> | undefined;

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
  if (path.includes("/photos/")) {
    return new Response(new Blob(["jpeg"], { type: "image/jpeg" }), { status: 200 });
  }
  if (path === "/admin/conversations") {
    reads.push(url.searchParams);
    const q = url.searchParams.get("q") ?? "";
    const shown = q === "nobody" ? [] : rows;
    return json({
      total: shown.length,
      totalAll: 31,
      views: { all: 9, reported: 1, unreported: 8 },
      rows: shown,
    });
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
  if (router) {
    // A second visit in one test starts from a fresh page.
    await act(async () => root.unmount());
    root = createRoot(host);
  }
  const next = createMemoryRouter(
    createRoutesFromElements(
      <Route element={<AdminShell />}>
        <Route path="/conversations" element={<ConversationsTable />} />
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
  rows = [
    ROW,
    {
      ...ROW,
      id: OTHER,
      collectors: [ANNA, { ...BO, handle: null, email: "cy@example.com" }],
      userJersey: null,
      latestBid: null,
      messageCount: 1,
      reported: false,
      lastActivityAt: "2026-12-03T08:00:00.000Z",
    },
  ];
  opens = [];
  drill = DRILL;
  refuseOpen = false;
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

const bodyRows = () => [...host.querySelectorAll<HTMLTableRowElement>("tbody tr[data-row]")];
const cells = (row: HTMLTableRowElement | undefined) =>
  [...(row?.querySelectorAll(":scope > td") ?? [])].map((cell) => cell.textContent?.trim());
const headers = () =>
  [...host.querySelectorAll("thead th")].map((th) => th.textContent?.replace(/[↑↓]/g, "").trim());

describe("Conversations on the data table (ticket 45)", () => {
  it("shows who talks about which jersey, the latest bid and whether it was reported", async () => {
    await open("/conversations");

    expect(lastRead()?.get("limit")).toBe("25");
    expect(headers()).toEqual([
      "Jersey",
      "Collectors",
      "Latest bid",
      "Messages",
      "Reported",
      "Last activity",
      "",
    ]);
    const [reported, quiet] = bodyRows();
    expect(cells(reported).slice(0, 6)).toEqual([
      "F.C. København2023/24 · home",
      "@anna and @bo",
      "400 krDeclined",
      "4",
      "Reported",
      "2026-12-02",
    ]);
    expect(reported?.querySelector(".jersey-thumb img")).not.toBeNull();
    expect(reported?.querySelector(".status-pill--warning")?.textContent).toBe("Reported");
    expect(cells(quiet).slice(0, 6)).toEqual([
      "No jersey",
      "@anna and cy@example.com",
      "—",
      "1",
      "—",
      "2026-12-03",
    ]);
    expect(quiet?.querySelector(".jersey-thumb")).not.toBeNull();
    expect(quiet?.querySelector(".jersey-thumb img")).toBeNull();
  });

  it("never shows message text", async () => {
    await open("/conversations");
    expect(host.textContent).not.toContain("Is it still for sale?");
    expect(document.querySelector("main")?.textContent).not.toContain("Open messages");
  });

  it("switches between all, reported and not reported, with the API's counts", async () => {
    await open("/conversations");
    expect(lastRead()?.has("reported")).toBe(false);
    expect(
      [...host.querySelectorAll(".segmented-option")].map((option) => option.textContent),
    ).toEqual(["All9", "Reported1", "Not reported8"]);

    await press("Reported1");
    expect(lastRead()?.get("reported")).toBe("true");
    expect(router?.state.location.search).toBe("?view=reported");
    await press("Not reported8");
    expect(lastRead()?.get("reported")).toBe("false");
    await press("All9");
    expect(lastRead()?.has("reported")).toBe(false);
    expect(router?.state.location.search).toBe("");
  });

  it("searches and sorts in the API, and keeps both in the address", async () => {
    await open("/conversations?view=unreported");
    await search("anna");
    expect(lastRead()?.get("q")).toBe("anna");
    expect(lastRead()?.get("reported")).toBe("false");
    expect(host.querySelector("tbody mark")?.textContent).toBe("anna");

    await press("Messages↑");
    expect(lastRead()?.get("sort")).toBe("messages");
    expect(lastRead()?.get("direction")).toBe("asc");
    await press("Last activity↑");
    expect(lastRead()?.get("sort")).toBe("activity");
    await press("Last activity↑");
    expect(lastRead()?.get("direction")).toBe("desc");
    expect(router?.state.location.search).toBe(
      "?view=unreported&q=anna&sort=activity&direction=desc",
    );
  });

  it("reads the view and sort back from the address, dropping what it cannot be", async () => {
    await open("/conversations?view=maybe&sort=bids&direction=up&q=bo");
    expect(lastRead()?.has("reported")).toBe(false);
    expect(lastRead()?.has("sort")).toBe(false);
    expect(lastRead()?.has("direction")).toBe(false);
    expect(lastRead()?.get("q")).toBe("bo");
  });

  it("says how many match out of all, and what is absent", async () => {
    await open("/conversations");
    expect(host.querySelector(".record-count")?.textContent).toBe("1–2 of 2 · filtered from 31");

    rows = [];
    await open("/conversations");
    expect(host.querySelector(".data-table-empty h2")?.textContent).toBe("No conversations");
    expect(host.querySelector(".data-table-empty p")?.textContent).toBe(
      "Conversations between collectors appear here once one of them writes.",
    );
  });

  it("asks for the page in the address, and names the view that is empty", async () => {
    await open("/conversations?page=2");
    expect(lastRead()?.get("offset")).toBe("25");

    rows = [];
    await open("/conversations?view=reported");
    expect(host.querySelector(".data-table-empty h2")?.textContent).toBe(
      "No reported conversations",
    );
  });

  it("opens a Conversation's page from its row, and either Collector from its menu", async () => {
    await open("/conversations");
    await press("Conversation between @anna and @bo");
    expect(router?.state.location.pathname).toBe(`/collectors/conversations/${CONVERSATION}`);

    await open("/conversations");
    await press("Actions for Conversation between @anna and @bo");
    expect(
      [...document.querySelectorAll('[role="menuitem"]')].map((item) => item.textContent),
    ).toEqual(["Open", "Open @anna", "Open @bo"]);
    await press("Open @bo");
    expect(router?.state.location.pathname).toBe(`/collectors/${BO.id}`);
  });
});

const rail = () =>
  Object.fromEntries(
    [...host.querySelectorAll(".record-rail dl > div")].map((entry) => [
      entry.querySelector("dt")?.textContent,
      entry.querySelector("dd")?.textContent,
    ]),
  );

describe("The Conversation's record page (ticket 45)", () => {
  it("names who talks in the header and whether it was reported", async () => {
    await open(`/collectors/conversations/${CONVERSATION}`);

    const header = host.querySelector(".record-header");
    expect(header?.querySelector("h2")?.textContent).toBe("Conversation between @anna and @bo");
    expect(header?.querySelector(".record-header-state")?.innerHTML).toBe(
      '<span class="status-pill status-pill--warning">Reported</span>',
    );
  });

  it("keeps the messages closed in the main column and lists the bids", async () => {
    await open(`/collectors/conversations/${CONVERSATION}`);

    const messages = host.querySelector('.record-main section[aria-label="Messages"]');
    expect(messages?.textContent).toContain("4 messages, closed.");
    // Closed until Staff asks with a reason (ADR-0075): the way in is a button, not the text.
    expect(messages?.querySelector("button")?.textContent).toBe("Open messages");
    expect(messages?.querySelector('ol[aria-label="Messages"]')).toBeNull();

    const bids = host.querySelector('.record-main section[aria-label="Bids"]');
    expect(bids?.querySelector("li")?.textContent).toBe(
      "F.C. København2023/24 · home400 krDeclined@anna · 2026-12-02 10:00",
    );
    expect(bids?.querySelector(".jersey-thumb img")).not.toBeNull();
    await press("Open jersey F.C. København · 2023/24 · home");
    expect(router?.state.location.pathname).toBe(`/collectors/${BO.id}/jerseys/${JERSEY}`);
  });

  it("counts one message as one", async () => {
    drill = { ...DRILL, messageCount: 1 };
    await open(`/collectors/conversations/${CONVERSATION}`);
    expect(host.querySelector('.record-main section[aria-label="Messages"] p')?.textContent).toBe(
      "1 message, closed.",
    );
  });

  it("shows a removed jersey's bid without a way to open it, and says when there are none", async () => {
    drill = { ...DRILL, bids: [{ ...bid, userJersey: { ...jersey, id: null, photoPath: null } }] };
    await open(`/collectors/conversations/${CONVERSATION}`);
    const bids = host.querySelector('.record-main section[aria-label="Bids"]');
    expect(bids?.textContent).toContain("(removed)");
    expect(() => control("Open jersey F.C. København · 2023/24 · home")).toThrow();

    drill = { ...DRILL, bids: [] };
    await open(`/collectors/conversations/${CONVERSATION}`);
    expect(host.querySelector('.record-main section[aria-label="Bids"]')?.textContent).toBe(
      "BidsNeither collector has sent a bid in this conversation.",
    );
  });

  it("puts the Collectors, dates, count and reports in the rail", async () => {
    await open(`/collectors/conversations/${CONVERSATION}`);
    expect(rail()).toEqual({
      Collectors: "@anna@bo",
      Started: "2026-12-01 09:00",
      "Last activity": "2026-12-02 10:15",
      Messages: "4",
      Reports: "2026-12-02 · Open · @anna",
    });
  });

  it("links each report", async () => {
    await open(`/collectors/conversations/${CONVERSATION}`);
    await press("Open report from @anna");
    expect(router?.state.location.pathname).toBe(`/collectors/reports/${REPORT}`);
  });

  it("links each Collector", async () => {
    await open(`/collectors/conversations/${CONVERSATION}`);
    await press("Open collector @bo");
    expect(router?.state.location.pathname).toBe(`/collectors/${BO.id}`);
  });

  it("names a reporter who deleted their account", async () => {
    drill = {
      ...DRILL,
      reports: [
        { id: REPORT, createdAt: "2026-12-02T10:20:00.000Z", status: "open", reporterHandle: null },
      ],
    };
    await open(`/collectors/conversations/${CONVERSATION}`);
    expect(rail().Reports).toBe("2026-12-02 · Open · Deleted collector");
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

    await act(async () => router?.navigate("/conversations"));
    await settle();
    await act(async () => router?.navigate(`/collectors/conversations/${CONVERSATION}`));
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
    await act(async () => router?.navigate(`/collectors/conversations/${OTHER}`));
    await settle();
    expect(host.textContent).not.toContain("Is it still for sale?");
  });

  it("offers no way in when no report names the Conversation", async () => {
    drill = { ...DRILL, reports: [] };
    await open(`/collectors/conversations/${CONVERSATION}`);
    expect(() => control("Open messages")).toThrow();
    expect(host.textContent).toContain("cannot be opened");
    expect(host.querySelector(".record-header-state")?.innerHTML).toBe(
      '<span class="status-pill">Not reported</span>',
    );
    expect(rail().Reports).toBe("None");
  });
});
