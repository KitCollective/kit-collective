// @vitest-environment jsdom
import type { AdminCollectorRow, IdentityMe } from "@kit/api-contract";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { createMemoryRouter, Outlet, RouterProvider } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider } from "../auth/AuthProvider.js";
import { ToastProvider } from "../components/Toast.js";
import { CollectorsTable } from "./CollectorsTable.js";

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

const row = (index: number, over: Partial<AdminCollectorRow> = {}): AdminCollectorRow => ({
  id: `00000000-0000-4000-9000-${String(index).padStart(12, "0")}`,
  email: `collector-${index}@example.com`,
  role: "user",
  jerseyCount: index,
  createdAt: `2026-0${(index % 9) + 1}-01T00:00:00.000Z`,
  monogram: "CO",
  handle: `anna_${index}`,
  plan: null,
  suspended: false,
  ...over,
});

const DENMARK = "00000000-0000-4000-9100-000000000045";
const SCOTLAND = "00000000-0000-4000-9100-000000000046";

let reads: URLSearchParams[];
let revokes: string[];
let fail: boolean;
let total: number;
let host: HTMLElement;
let root: Root;
let router: ReturnType<typeof createMemoryRouter>;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

async function answer(url: URL, init?: RequestInit): Promise<Response> {
  const path = url.pathname.replace(/^.*\/v1/, "");
  if (path === "/identity/me") {
    return json(STAFF);
  }
  if (path.endsWith("/sessions/revoke") && init?.method === "POST") {
    revokes.push(path);
    return new Response(null, { status: 204 });
  }
  if (path === "/admin/collectors") {
    reads.push(url.searchParams);
    if (fail) {
      return json({ message: "The list is down." }, 503);
    }
    const q = url.searchParams.get("q") ?? "";
    const rows =
      q === "nobody" || total === 0
        ? []
        : [
            row(1, { plan: "comp" }),
            row(2, { suspended: true }),
            row(3, { id: STAFF.id, role: "admin", handle: "staff_one", email: STAFF.email }),
          ];
    return json({
      total: q === "nobody" ? 0 : total,
      totalAll: 312,
      views: { all: total, plan: 1, suspended: 1 },
      facets: {
        plan: [
          { value: "comp", count: 1 },
          { value: "none", count: 2 },
        ],
        country: [
          { value: DENMARK, label: "Denmark", code: "DK", count: 2 },
          { value: SCOTLAND, label: null, code: "GB-SCT", count: 1 },
          { value: "none", label: null, code: null, count: 1 },
        ],
        role: [
          { value: "admin", count: 1 },
          { value: "user", count: 2 },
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

async function open(entry = "/collectors") {
  router = createMemoryRouter(
    [
      {
        element: (
          <ToastProvider>
            <Outlet />
          </ToastProvider>
        ),
        children: [
          { path: "/collectors", element: <CollectorsTable /> },
          { path: "/collectors/:userId", element: <p>Collector page</p> },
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

async function click(element: Element | undefined | null) {
  if (!(element instanceof HTMLElement)) {
    throw new Error("Nothing to click");
  }
  await act(async () => element.click());
  await settle();
}

async function key(target: EventTarget, init: KeyboardEventInit) {
  await act(async () => {
    target.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, ...init }));
  });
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
  revokes = [];
  fail = false;
  total = 140;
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

describe("The Collectors table (ticket 43)", () => {
  it("shows each Collector with handle over e-mail, plan, status, joined and jerseys", async () => {
    await open();
    expect(headers()).toEqual(["Collector", "Plan", "Status", "Joined", "Jerseys", ""]);
    const [first, second, staff] = bodyRows();
    expect(first?.querySelector(".data-table-primary")?.textContent).toBe("anna_1");
    expect(first?.querySelector(".data-table-meta")?.textContent).toBe("collector-1@example.com");
    expect(first?.textContent).toContain("Comp");
    expect(first?.textContent).toContain("Active");
    expect(first?.textContent).toContain("2026-02-01");
    expect(second?.querySelector(".status-pill--danger")?.textContent).toBe("Suspended");
    expect(second?.textContent).toContain("No plan");
    expect(staff?.textContent).toContain("Staff");
    expect(staff?.querySelector(".avatar-initials--staff")).not.toBeNull();
  });

  it("reads 25 at a time and says how many match out of all", async () => {
    await open();
    expect(last()?.get("limit")).toBe("25");
    expect(last()?.get("offset")).toBe("0");
    expect(host.querySelector(".record-count")?.textContent).toBe(
      "1–25 of 140 · filtered from 312",
    );
    await click(button("Next"));
    expect(last()?.get("offset")).toBe("25");
    expect(router.state.location.search).toContain("page=2");
  });

  it("searches after a pause, highlights the match, and returns to page one", async () => {
    await open("/collectors?page=3");
    await typeSearch("NA_1");
    expect(last()?.get("q")).toBe("NA_1");
    expect(last()?.get("offset")).toBe("0");
    expect(router.state.location.search).toContain("q=NA_1");
    const marks = [...(bodyRows()[0]?.querySelectorAll("mark") ?? [])].map((m) => m.textContent);
    expect(marks).toEqual(["na_1"]);
  });

  it("switches views with their counts, in the address, from page one", async () => {
    await open("/collectors?page=2");
    const views = [...host.querySelectorAll(".segmented-option")].map(
      (option) => option.textContent,
    );
    expect(views).toEqual(["All140", "On a plan1", "Suspended1"]);
    await click(button("On a plan1"));
    expect(last()?.get("view")).toBe("plan");
    expect(last()?.get("offset")).toBe("0");
    expect(host.querySelector('.segmented-option[aria-pressed="true"]')?.textContent).toBe(
      "On a plan1",
    );
    await click(button("All140"));
    expect(last()?.has("view")).toBe(false);
  });

  it("sorts on a header: ascending, descending, then unsorted", async () => {
    await open();
    const sortJoined = () =>
      [...host.querySelectorAll<HTMLButtonElement>(".data-table-sort")].find((b) =>
        b.textContent?.startsWith("Joined"),
      );
    await click(sortJoined());
    expect([last()?.get("sort"), last()?.get("direction")]).toEqual(["joined", "asc"]);
    expect(sortJoined()?.closest("th")?.getAttribute("aria-sort")).toBe("ascending");
    await click(sortJoined());
    expect(last()?.get("direction")).toBe("desc");
    await click(sortJoined());
    expect(last()?.has("sort")).toBe(false);
    expect(sortJoined()?.closest("th")?.hasAttribute("aria-sort")).toBe(false);
  });

  it("hides any column but the Collector, and hiding the sorted one clears the sort", async () => {
    await open("/collectors?sort=jerseys&direction=desc");
    await click(button("Columns"));
    const toggles = () => [
      ...document.querySelectorAll<HTMLButtonElement>('[role="menuitemcheckbox"]'),
    ];
    expect(toggles()[0]?.getAttribute("aria-disabled")).toBe("true");
    await click(toggles()[0]);
    expect(headers()).toContain("Collector");
    await click(toggles().find((t) => t.textContent === "Jerseys"));
    expect(headers()).not.toContain("Jerseys");
    expect(last()?.has("sort")).toBe(false);
  });

  it("switches to compact rows", async () => {
    await open();
    const table = () => host.querySelector("table");
    expect(table()?.getAttribute("data-density")).toBe("regular");
    await click(button("Compact rows"));
    expect(table()?.getAttribute("data-density")).toBe("compact");
  });

  it("works from the keyboard: / searches, the arrows move, Enter opens", async () => {
    await open();
    await key(document.body, { key: "/" });
    expect(document.activeElement).toBe(host.querySelector(".data-table-search input"));
    const [first, second] = bodyRows();
    if (!first || !second) {
      throw new Error("Two rows expected");
    }
    first.focus();
    await key(first, { key: "ArrowDown" });
    expect(document.activeElement).toBe(second);
    await key(second, { key: "Enter" });
    expect(router.state.location.pathname).toBe(`/collectors/${row(2).id}`);
  });

  it("opens a Collector from the row", async () => {
    await open();
    await click(bodyRows()[0]?.querySelector("td"));
    expect(router.state.location.pathname).toBe(`/collectors/${row(1).id}`);
  });

  it("keeps a row's actions in its menu, destructive last, unavailable ones with a reason", async () => {
    await open();
    await click(button("Actions for @staff_one"));
    const items = [...document.querySelectorAll<HTMLButtonElement>('[role="menuitem"]')];
    expect(items.map((item) => item.querySelector("span")?.textContent)).toEqual([
      "Open",
      "Staff actions in the audit log",
      "Revoke sessions",
    ]);
    const revoke = items[2];
    expect(revoke?.className).toContain("menu-item--danger");
    expect(revoke?.getAttribute("aria-disabled")).toBe("true");
    expect(revoke?.textContent).toContain("You cannot end your own sessions here.");
    expect(document.querySelector('[role="menu"] hr')).not.toBeNull();
    await click(revoke);
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(router.state.location.pathname).toBe("/collectors");
  });

  it("revokes a Collector's sessions from the row through the Sheet, with a toast", async () => {
    await open();
    await click(button("Actions for @anna_1"));
    await click(button("Revoke sessions"));
    expect(document.querySelector('[role="dialog"]')?.textContent).toContain("@anna_1");
    const confirm = [
      ...document.querySelectorAll<HTMLButtonElement>('[role="dialog"] button'),
    ].find((b) => b.textContent === "Revoke sessions");
    await click(confirm);
    expect(revokes).toEqual([`/admin/collectors/${row(1).id}/sessions/revoke`]);
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(host.querySelector(".toast a")?.getAttribute("href")).toBe(
      `/audit?audit_action=sessions.revoked&audit_target=user&audit_target_id=${row(1).id}`,
    );
  });

  it("opens the Staff actions on a Collector from the row", async () => {
    await open();
    await click(button("Actions for @anna_1"));
    await click(button("Staff actions in the audit log"));
    expect(`${router.state.location.pathname}${router.state.location.search}`).toBe(
      `/audit?audit_target=user&audit_target_id=${row(1).id}`,
    );
  });

  it("says a search found nothing and offers to clear it", async () => {
    await open("/collectors?q=nobody");
    expect(host.querySelector("tbody")?.textContent).toContain("No collectors match “nobody”");
    await click(button("Clear search"));
    expect(last()?.has("q")).toBe(false);
  });

  it("says when there are no Collectors at all", async () => {
    total = 0;
    await open("/collectors?view=suspended");
    // With no rows and no search the empty state says what is absent and what makes a row appear.
    const body = host.querySelector("tbody")?.textContent ?? "";
    expect(body).toContain("No collectors suspended");
    expect(body).toContain("Collectors appear here when they sign up in the app.");
    expect(button("Clear search")).toBeUndefined();
  });

  it("says the list could not be read, with Retry", async () => {
    fail = true;
    await open();
    expect(host.querySelector("tbody [role=alert]")?.textContent).toContain("The list is down.");
    const before = reads.length;
    fail = false;
    await click(button("Retry"));
    expect(reads.length).toBeGreaterThan(before);
    expect(bodyRows()).toHaveLength(3);
  });

  describe("Filters with counts (ticket 44)", () => {
    const items = () =>
      [...document.querySelectorAll<HTMLButtonElement>('[role="menu"] button')].map(
        (item) => item.textContent,
      );
    const filterButton = () =>
      [...host.querySelectorAll<HTMLButtonElement>(".data-table-filters button")].find(
        (b) => b.textContent === "Filter",
      );
    const item = (text: string) =>
      [...document.querySelectorAll<HTMLButtonElement>('[role="menu"] button')].find(
        (b) => b.textContent === text,
      );
    const tokens = () =>
      [...host.querySelectorAll(".filter-token-values")].map((token) => token.textContent);

    it("lists each filter's values with their row counts, and ORs the chosen values", async () => {
      await open("/collectors?page=3");
      await click(filterButton());
      expect(items()).toEqual(["Plan", "Country", "Role"]);
      await click(item("Plan"));
      expect(items()).toEqual(["Comp1", "No plan2"]);
      await click(item("Comp1"));
      expect(last()?.getAll("plan")).toEqual(["comp"]);
      expect(last()?.get("offset")).toBe("0");
      expect(item("Comp1")?.getAttribute("aria-checked")).toBe("true");
      await click(item("No plan2"));
      expect(last()?.getAll("plan")).toEqual(["comp", "none"]);
      expect(router.state.location.search).toContain("plan=comp%2Cnone");
      expect(tokens()).toEqual(["PlanComp, No plan"]);
      // A chosen value is chosen off again from the same list.
      await click(item("Comp1"));
      expect(last()?.getAll("plan")).toEqual(["none"]);
      expect(tokens()).toEqual(["PlanNo plan"]);
    });

    it("names a chosen value that no row has, and lists it with no rows", async () => {
      await open("/collectors?plan=trial");
      expect(tokens()).toEqual(["PlanTrial"]);
      await click(filterButton());
      await click(item("Plan"));
      expect(items()).toEqual(["Comp1", "No plan2", "Trial0"]);
    });

    it("ANDs filters, reopens a token's list, removes one, and clears all with two or more", async () => {
      await open("/collectors?plan=comp");
      expect(button("Clear all")).toBeUndefined();
      await click(filterButton());
      await click(item("Country"));
      // A country is named with its flag; a value with no country has none (Admin 2.0 · 5, Flag).
      const flagOf = (element: Element | null | undefined) =>
        element?.querySelector("img.flag")?.getAttribute("src") ?? null;
      expect(flagOf(item("Denmark2"))).toMatch(/dk\.svg/);
      expect(flagOf(item("No country1"))).toBeNull();
      // A country with no name yet is named by its code, not its id.
      expect(flagOf(item("GB-SCT1"))).toMatch(/gb-sct\.svg/);
      await click(item("Denmark2"));
      expect(last()?.getAll("plan")).toEqual(["comp"]);
      expect(last()?.getAll("country")).toEqual([DENMARK]);
      expect(tokens()).toEqual(["PlanComp", "CountryDenmark"]);
      expect(flagOf(button("Country: Denmark"))).toMatch(/dk\.svg/);
      expect(flagOf(button("Plan: Comp"))).toBeNull();

      await click(button("Plan: Comp"));
      expect(items()).toEqual(["Comp1", "No plan2"]);

      await click(button("Remove the Country filter"));
      expect(last()?.has("country")).toBe(false);
      expect(tokens()).toEqual(["PlanComp"]);

      await click(filterButton());
      await click(item("Role"));
      await click(item("Staff1"));
      await click(button("Clear all"));
      expect(last()?.has("plan")).toBe(false);
      expect(last()?.has("role")).toBe(false);
      expect(tokens()).toEqual([]);
    });

    it("closes a filter list with Esc or a click outside", async () => {
      await open();
      await click(filterButton());
      expect(items()).toEqual(["Plan", "Country", "Role"]);
      await key(document.body, { key: "Escape" });
      expect(items()).toEqual([]);
      await click(filterButton());
      await click(item("Plan"));
      await act(async () => {
        document.body.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
      });
      expect(items()).toEqual([]);
    });

    it("keeps the filters in the address over a reload, and drops values no filter has", async () => {
      await open(`/collectors?plan=trial,gold&role=admin&country=${DENMARK},somewhere`);
      expect(last()?.getAll("plan")).toEqual(["trial"]);
      expect(last()?.getAll("role")).toEqual(["admin"]);
      expect(last()?.getAll("country")).toEqual([DENMARK]);
    });
  });
});
