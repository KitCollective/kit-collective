// @vitest-environment jsdom
import type { AdminCollectorJerseyIndexRow, IdentityMe } from "@kit/api-contract";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { createMemoryRouter, Outlet, RouterProvider } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider } from "../auth/AuthProvider.js";
import { ToastProvider } from "../components/Toast.js";
import { UserJerseysTable } from "./UserJerseysTable.js";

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

const ANNA = "00000000-0000-4000-9000-00000000000a";
const id = (index: number) => `00000000-0000-4000-9200-${String(index).padStart(12, "0")}`;
const PHOTO = `/admin/collectors/${ANNA}/jerseys/${id(1)}/photos/${id(9)}?variant=grid`;

const row = (
  index: number,
  over: Partial<AdminCollectorJerseyIndexRow> = {},
): AdminCollectorJerseyIndexRow => ({
  id: id(index),
  userId: ANNA,
  userEmail: "anna@example.com",
  userHandle: "anna_kits",
  userRole: "user",
  clubLabel: "Arsenal",
  seasonLabel: "2023/24",
  type: "home",
  visibility: "visible",
  hiddenByStaff: false,
  createdAt: "2026-03-01T12:00:00.000Z",
  ...over,
});

let reads: URLSearchParams[];
let fail: boolean;
let total: number;
let host: HTMLElement;
let root: Root;
let router: ReturnType<typeof createMemoryRouter>;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

async function answer(url: URL): Promise<Response> {
  const path = url.pathname.replace(/^.*\/v1/, "");
  if (path === "/identity/me") {
    return json(STAFF);
  }
  if (path.includes("/photos/")) {
    // Bytes, not a jsdom Blob: Node 22's Response does not read a jsdom Blob as a body.
    return new Response(new Uint8Array([0xff, 0xd8]), {
      headers: { "content-type": "image/jpeg" },
    });
  }
  if (path === "/admin/collectors/jerseys") {
    reads.push(url.searchParams);
    if (fail) {
      return json({ message: "The list is down." }, 503);
    }
    const q = url.searchParams.get("q") ?? "";
    const rows =
      q === "nobody" || total === 0
        ? []
        : [
            row(1, { photoPath: PHOTO }),
            row(2, {
              clubLabel: "",
              type: "away",
              visibility: "open_for_bids",
              hiddenByStaff: true,
              userId: STAFF.id,
              userEmail: STAFF.email,
              userHandle: "staff_one",
              userRole: "admin",
            }),
            row(3, { visibility: "private" }),
          ];
    return json({
      total: q === "nobody" ? 0 : total,
      totalAll: 312,
      facets: {
        visibility: [
          { value: "private", count: 1 },
          { value: "visible", count: 1 },
          { value: "open_for_bids", count: 1 },
        ],
        state: [
          { value: "shown", count: 2 },
          { value: "hidden", count: 1 },
        ],
      },
      rows,
    });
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

async function open(entry = "/jerseys", owner?: string) {
  router = createMemoryRouter(
    [
      {
        element: (
          <ToastProvider>
            <Outlet />
          </ToastProvider>
        ),
        children: [
          { path: "/jerseys", element: <UserJerseysTable /> },
          { path: "/collectors/:userId", element: <UserJerseysTable owner={owner} /> },
          { path: "/collectors/:userId/jerseys/:jerseyId", element: <p>Jersey page</p> },
          { path: "/audit", element: <p>Audit log</p> },
        ],
      },
    ],
    { initialEntries: [entry] },
  );
  await act(async () => {
    root.render(
      <AuthProvider>
        <RouterProvider router={router} />
      </AuthProvider>,
    );
  });
  await settle();
}

const last = () => reads[reads.length - 1];
const bodyRows = () => [...host.querySelectorAll<HTMLTableRowElement>("tbody tr[data-row]")];
const headers = () =>
  [...host.querySelectorAll("thead th")].map((th) => th.textContent?.replace(/[↑↓]/g, "").trim());
const button = (name: string) =>
  [...document.querySelectorAll<HTMLButtonElement>("button")].find(
    (element) => (element.getAttribute("aria-label") ?? element.textContent?.trim()) === name,
  );
const items = () =>
  [...document.querySelectorAll<HTMLButtonElement>('[role="menu"] button')].map(
    (item) => item.textContent,
  );
const item = (text: string) =>
  [...document.querySelectorAll<HTMLButtonElement>('[role="menu"] button')].find(
    (b) => b.textContent === text,
  );
const sortButton = (name: string) =>
  [...host.querySelectorAll<HTMLButtonElement>(".data-table-sort")].find(
    (b) => b.textContent?.replace(/[↑↓]/g, "") === name,
  );
const menuOfFirst = () => host.querySelector<HTMLButtonElement>("tbody tr[data-row] .menu-trigger");
const filterButton = () =>
  [...host.querySelectorAll<HTMLButtonElement>(".data-table-filters button")].find(
    (b) => b.textContent === "Filter",
  );

async function click(element: Element | undefined | null) {
  if (!(element instanceof HTMLElement)) {
    throw new Error("Nothing to click");
  }
  await act(async () => element.click());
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

beforeEach(() => {
  reads = [];
  fail = false;
  total = 140;
  sessionStorage.setItem(
    "kit.admin.session",
    JSON.stringify({ token: "staff-token", user: STAFF }),
  );
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("fetch", (input: string) => answer(new URL(input, "http://localhost")));
  vi.stubGlobal("URL", Object.assign(URL, { createObjectURL: () => "blob:photo" }));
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

describe("The Jerseys list (ticket 46)", () => {
  it("shows each UserJersey with its photo, club over season and type, owner, visibility and state", async () => {
    await open();
    expect(headers()).toEqual(["Jersey", "Owner", "Visibility", "State", "Added", ""]);
    const [first, hidden, privateRow] = bodyRows();
    const jersey = first?.querySelector(".jersey-cell");
    expect(jersey?.querySelector(".data-table-primary")?.textContent).toBe("Arsenal");
    expect(jersey?.querySelector(".data-table-meta")?.textContent).toBe("2023/24 · home");
    // The photo loads with the session's token, so it can arrive after the rows.
    await vi.waitFor(() =>
      expect(jersey?.querySelector(".jersey-thumb img")?.getAttribute("src")).toBe("blob:photo"),
    );
    // No photo: the empty slot, and a side with no name yet is a dash.
    expect(hidden?.querySelector(".jersey-thumb img")).toBeNull();
    expect(hidden?.querySelector(".jersey-thumb")).not.toBeNull();
    expect(hidden?.querySelector(".jersey-cell .data-table-primary")?.textContent).toBe("—");
    // The owner as a person: handle over e-mail, Staff in ink.
    expect(
      first?.querySelector(".identity-cell:not(.jersey-cell) .data-table-primary")?.textContent,
    ).toBe("anna_kits");
    expect(first?.textContent).toContain("anna@example.com");
    expect(first?.querySelector(".avatar-initials--staff")).toBeNull();
    expect(hidden?.querySelector(".avatar-initials--staff")).not.toBeNull();
    expect(first?.textContent).toContain("Visible");
    expect(hidden?.textContent).toContain("Open for bids");
    expect(privateRow?.textContent).toContain("Private");
    expect(hidden?.querySelector(".status-pill")?.textContent).toBe("Hidden by Staff");
    expect(first?.querySelector(".status-pill")).toBeNull();
    expect(first?.textContent).toContain("2026-03-01");
  });

  it("reads 25 at a time, says how many match out of all, and pages", async () => {
    await open();
    expect(last()?.get("limit")).toBe("25");
    expect(last()?.get("offset")).toBe("0");
    expect(last()?.has("owner")).toBe(false);
    expect(host.querySelector(".record-count")?.textContent).toBe(
      "1–25 of 140 · filtered from 312",
    );
    await click(button("Next"));
    expect(last()?.get("offset")).toBe("25");
    expect(router.state.location.search).toContain("page=2");
  });

  it("searches club, season, handle and e-mail, and highlights the match", async () => {
    await open("/jerseys?page=2");
    expect(host.querySelector<HTMLInputElement>(".data-table-search input")?.placeholder).toBe(
      "Search by club, season, handle or e-mail",
    );
    await typeSearch("arse");
    expect(last()?.get("q")).toBe("arse");
    expect(last()?.get("offset")).toBe("0");
    expect(bodyRows()[0]?.querySelector("mark")?.textContent).toBe("Arse");
  });

  it("sorts by club, owner or added on the header", async () => {
    await open();
    await click(sortButton("Jersey"));
    expect(last()?.get("sort")).toBe("club");
    expect(last()?.get("direction")).toBe("asc");
    await click(sortButton("Owner"));
    expect(last()?.get("sort")).toBe("owner");
    await click(sortButton("Added"));
    expect(last()?.get("sort")).toBe("added");
    await click(sortButton("Added"));
    expect(last()?.get("direction")).toBe("desc");
    expect(router.state.location.search).toContain("sort=added");
    expect(sortButton("Visibility")).toBeUndefined();
    expect(sortButton("State")).toBeUndefined();
  });

  it("sorts ascending when the address names a column but no direction", async () => {
    await open("/jerseys?sort=owner");
    expect(last()?.get("sort")).toBe("owner");
    expect(last()?.get("direction")).toBe("asc");
  });

  it("keeps two states in the address and the read", async () => {
    await open();
    await click(filterButton());
    await click(item("State"));
    await click(item("Shown2"));
    await click(item("Hidden by Staff1"));
    expect(router.state.location.search).toContain("state=shown%2Chidden");
    expect(last()?.getAll("state")).toEqual(["shown", "hidden"]);
  });

  it("highlights a search match in the owner's e-mail", async () => {
    await open();
    await typeSearch("anna@");
    const owner = bodyRows()[0]?.querySelector(".identity-cell:not(.jersey-cell)");
    expect(owner?.querySelector(".data-table-meta mark")?.textContent).toBe("anna@");
  });

  it("names a row with no club by a dash in its menu", async () => {
    await open();
    const menu = bodyRows()[1]?.querySelector(".menu-trigger");
    expect(menu?.getAttribute("aria-label")).toBe("Actions for — 2023/24 away");
  });

  it("filters by visibility and state with their counts, in the address", async () => {
    await open("/jerseys?page=3");
    await click(filterButton());
    expect(items()).toEqual(["Visibility", "State"]);
    await click(item("Visibility"));
    expect(items()).toEqual(["Private1", "Visible1", "Open for bids1"]);
    await click(item("Private1"));
    await click(item("Open for bids1"));
    expect(last()?.getAll("visibility")).toEqual(["private", "open_for_bids"]);
    expect(last()?.get("offset")).toBe("0");
    expect(router.state.location.search).toContain("visibility=private%2Copen_for_bids");
    await click(filterButton());
    await click(item("State"));
    expect(items()).toEqual(["Shown2", "Hidden by Staff1"]);
    await click(item("Hidden by Staff1"));
    expect(last()?.getAll("state")).toEqual(["hidden"]);
    expect(last()?.getAll("visibility")).toEqual(["private", "open_for_bids"]);
    await click(button("Clear all"));
    expect(last()?.has("state")).toBe(false);
    expect(last()?.has("visibility")).toBe(false);
  });

  it("drops filter values the list does not have from the address", async () => {
    await open("/jerseys?visibility=public,private&state=gone,shown");
    expect(last()?.getAll("visibility")).toEqual(["private"]);
    expect(last()?.getAll("state")).toEqual(["shown"]);
  });

  it("opens a UserJersey from the row", async () => {
    await open();
    await click(bodyRows()[0]);
    expect(router.state.location.pathname).toBe(`/collectors/${ANNA}/jerseys/${id(1)}`);
  });

  it("keeps Open, the owner and the Staff actions in the row's menu", async () => {
    await open();
    expect(menuOfFirst()?.getAttribute("aria-label")).toBe("Actions for Arsenal 2023/24 home");
    await click(menuOfFirst());
    expect(items()).toEqual(["Open", "Open the owner", "Staff actions in the audit log"]);
    await click(item("Open"));
    expect(router.state.location.pathname).toBe(`/collectors/${ANNA}/jerseys/${id(1)}`);
  });

  it("opens the owner from the row's menu", async () => {
    await open();
    await click(menuOfFirst());
    await click(item("Open the owner"));
    expect(router.state.location.pathname).toBe(`/collectors/${ANNA}`);
  });

  it("opens the Staff actions on a UserJersey from the row's menu", async () => {
    await open();
    await click(menuOfFirst());
    await click(item("Staff actions in the audit log"));
    expect(router.state.location.pathname).toBe("/audit");
    expect(router.state.location.search).toBe(`?audit_target=user_jersey&audit_target_id=${id(1)}`);
  });

  it("lists one Collector's UserJerseys without the owner column", async () => {
    await open(`/collectors/${ANNA}`, ANNA);
    expect(last()?.get("owner")).toBe(ANNA);
    expect(headers()).toEqual(["Jersey", "Visibility", "State", "Added", ""]);
    await click(menuOfFirst());
    expect(items()).toEqual(["Open", "Staff actions in the audit log"]);
  });

  it("says when a Collector has no UserJerseys", async () => {
    total = 0;
    await open(`/collectors/${ANNA}`, ANNA);
    expect(host.textContent).toContain("No jerseys yet");
    expect(host.textContent).toContain("This collector has not saved any jerseys yet.");
  });

  it("says when there are no UserJerseys at all", async () => {
    total = 0;
    await open();
    expect(host.textContent).toContain("No jerseys yet");
    expect(host.textContent).toContain("Jerseys appear here when collectors save them in the app.");
  });

  it("says a search found nothing", async () => {
    await open("/jerseys?q=nobody");
    expect(host.querySelector(".data-table-empty")?.textContent).toContain("nobody");
  });

  it("says the list could not be read, with Retry", async () => {
    fail = true;
    await open();
    expect(host.textContent).toContain("The list is down.");
    fail = false;
    const before = reads.length;
    await click(button("Retry"));
    expect(reads.length).toBeGreaterThan(before);
    expect(bodyRows()).toHaveLength(3);
  });
});
