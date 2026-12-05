// @vitest-environment jsdom
import type { AdminIngestMappingRow, IdentityMe } from "@kit/api-contract";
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
import { IngestPage } from "./IngestPage.js";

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

const mapping = (over: Partial<AdminIngestMappingRow>): AdminIngestMappingRow => ({
  kind: "competition",
  key: "c1",
  name: "Scottish Cup",
  fkaId: "c1",
  pages: 3,
  openIssues: 3,
  mapsTo: null,
  dropped: false,
  ...over,
});

const ROWS: Record<string, AdminIngestMappingRow[]> = {
  unmapped: [
    mapping({}),
    mapping({ kind: "manufacturer", key: "name:errea", name: "Erreà", fkaId: null, pages: 2 }),
  ],
  mapped: [
    mapping({
      kind: "manufacturer",
      key: "m2",
      name: null,
      fkaId: "m2",
      pages: 0,
      openIssues: 0,
      mapsTo: { id: "00000000-0000-4000-9600-000000000001", name: "Macron" },
    }),
  ],
  dropped: [
    mapping({
      key: "name:pre-season friendly",
      name: "Pre-season Friendly",
      fkaId: null,
      dropped: true,
    }),
  ],
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

const PREMIERSHIP = "00000000-0000-4000-9700-000000000001";
const MACRON = "00000000-0000-4000-9600-000000000001";
const JOB = "00000000-0000-4000-9800-000000000001";

let reads: URLSearchParams[];
let targetReads: URLSearchParams[];
let saves: unknown[];
let budgetReads = 0;
let saveAnswer: () => Response;
let host: HTMLElement;
let root: Root;
let router: ReturnType<typeof createMemoryRouter>;

async function answer(url: URL, init?: RequestInit): Promise<Response> {
  const path = url.pathname.replace(/^.*\/v1/, "");
  if (path === "/admin/ingest/mappings" && init?.method === "PUT") {
    saves.push(JSON.parse(String(init.body)));
    return saveAnswer();
  }
  if (path === "/admin/ingest/mapping-targets") {
    targetReads.push(url.searchParams);
    return json({
      rows:
        url.searchParams.get("kind") === "competition"
          ? [{ id: PREMIERSHIP, name: "Scottish Premiership" }]
          : [{ id: MACRON, name: "Macron" }],
    });
  }
  if (path === "/identity/me") {
    return json(STAFF);
  }
  if (path === "/admin/reports") {
    return json({ total: 0, rows: [] });
  }
  if (path === "/admin/ingest/budget") {
    budgetReads += 1;
    return json({
      monthlyBudget: null,
      creditsUsedThisMonth: 0,
      creditsRemainingThisMonth: null,
      activeJobs: 0,
    });
  }
  if (path === "/admin/ingest/jobs") {
    return json({ total: 0, rows: [] });
  }
  if (path === "/admin/ingest/mappings") {
    reads.push(url.searchParams);
    const view = url.searchParams.get("view") ?? "unmapped";
    const kind = url.searchParams.get("kind");
    const ofKind = (list: AdminIngestMappingRow[]) =>
      list.filter((row) => !kind || row.kind === kind);
    const rows = ofKind(ROWS[view] ?? []);
    const inView = ROWS[view] ?? [];
    return json({
      total: rows.length,
      rows,
      views: {
        unmapped: ofKind(ROWS.unmapped ?? []).length,
        mapped: ofKind(ROWS.mapped ?? []).length,
        dropped: ofKind(ROWS.dropped ?? []).length,
      },
      facets: {
        kind: (["competition", "manufacturer"] as const)
          .map((value) => ({
            value,
            count: inView.filter((row) => row.kind === value).length,
          }))
          .filter((facet) => facet.count > 0),
      },
    });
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

async function open(entry = "/ingest?view=mappings") {
  router = createMemoryRouter(
    createRoutesFromElements(
      <Route element={<AdminShell />}>
        <Route path="/ingest" element={<IngestPage />} />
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

function button(name: string): HTMLButtonElement | undefined {
  return [...document.querySelectorAll<HTMLButtonElement>("button")].find(
    (element) => element.textContent?.trim() === name,
  );
}

async function click(element: HTMLElement | undefined) {
  if (!element) {
    throw new Error("Nothing to click");
  }
  await act(async () => element.click());
  await settle();
}

async function fill(selector: string, value: string, wait = 0) {
  const field = document.querySelector<HTMLInputElement>(selector);
  if (!field) {
    throw new Error(`No field ${selector}`);
  }
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(field, value);
    field.dispatchEvent(new Event("input", { bubbles: true }));
    if (wait) {
      await new Promise((resolve) => setTimeout(resolve, wait));
    }
  });
  await settle();
}

const labelled = (label: string) =>
  document.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`) ?? undefined;
/** What the toast says, since ticket 42 (a save ends in a toast, not a banner). */
const notice = () => host.querySelector(".toast > span")?.textContent ?? null;
const lastRead = () => reads[reads.length - 1];
const menuItems = () =>
  [...document.querySelectorAll('[role="menuitemcheckbox"], [role="menuitem"]')].map(
    (item) => item.textContent ?? "",
  );
const rowsText = () => [...host.querySelectorAll("tbody tr")].map((row) => row.textContent ?? "");

beforeEach(() => {
  reads = [];
  targetReads = [];
  saves = [];
  saveAnswer = () => json({ issuesResolved: 3, pagesQueued: 2, jobId: JOB });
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

describe("Ingest mappings (ticket 39)", () => {
  it("is a view beside the others, showing Unmapped first", async () => {
    await open("/ingest");
    await click(button("Mappings"));
    expect(router.state.location.search).toContain("view=mappings");
    expect(lastRead()?.get("view")).toBe("unmapped");
  });

  it("lists each value with its kind, pages and waiting issues", async () => {
    await open();
    const [first, second] = rowsText();
    expect(first).toContain("Scottish Cup");
    expect(first).toContain("FKA c1");
    expect(first).toContain("Competition");
    expect(first).toContain("—");
    expect(second).toContain("Erreà");
    expect(second).toContain("Manufacturer");
    expect(second).not.toContain("FKA");
  });

  it("switches Unmapped, Mapped and Dropped as a Segmented view with counts (ticket 47)", async () => {
    await open();
    const views = [...host.querySelectorAll("fieldset")].find(
      (fieldset) => fieldset.querySelector("legend")?.textContent === "Mapping views",
    );
    const options = [...(views?.querySelectorAll(".segmented-option") ?? [])];
    expect(
      options.map((option) => [option.textContent, option.getAttribute("aria-pressed")]),
    ).toEqual([
      ["Unmapped2", "true"],
      ["Mapped1", "false"],
      ["Dropped1", "false"],
    ]);
    // Values have no search in the API, so the table offers none.
    expect(host.querySelector(".data-table-search")).toBeNull();
    expect(host.querySelector(".record-count")?.textContent).toBe("1–2 of 2");
  });

  it("shows what a mapped value means, and a stored one no issue has named by its key", async () => {
    await open();
    await click(button("Mapped1"));
    expect(lastRead()?.get("view")).toBe("mapped");
    expect(router.state.location.search).toContain("mapping=mapped");
    expect(rowsText()[0]).toContain("Macron");
    expect(rowsText()[0]).toContain("m2");
    // Unmapped is the default, so going back leaves it out of the address.
    await click(button("Unmapped2"));
    expect(router.state.location.search).not.toContain("mapping=");
  });

  it("marks dropped values", async () => {
    await open("/ingest?view=mappings&mapping=dropped");
    expect(lastRead()?.get("view")).toBe("dropped");
    expect(rowsText()[0]).toContain("Pre-season Friendly");
    expect(rowsText()[0]).toContain("Dropped");
  });

  it("filters by kind with counts, in the address (ticket 47)", async () => {
    await open();
    await click(button("Filter"));
    await click(button("Kind"));
    expect(menuItems()).toEqual(["Competition1", "Manufacturer1"]);
    await click(button("Manufacturer1"));
    expect(lastRead()?.get("kind")).toBe("manufacturer");
    expect(router.state.location.search).toContain("kind=manufacturer");
    expect(rowsText()).toHaveLength(1);
    // The views count under the kind; the total is out of the view's values.
    expect(button("Unmapped1")).toBeDefined();
    expect(host.querySelector(".record-count")?.textContent).toBe("1–1 of 1 · filtered from 2");
    expect(host.querySelector("#mapping-kind")).toBeNull();
    // One kind at a time: another replaces it, and the chosen one again takes it off.
    await click(button("Filter"));
    await click(button("Kind"));
    await click(button("Competition1"));
    expect(lastRead()?.get("kind")).toBe("competition");
    await click(button("Competition1"));
    expect(lastRead()?.get("kind")).toBeNull();
  });

  it("names a stored value no issue has named by its key", async () => {
    await open("/ingest?view=mappings&mapping=mapped");
    const primary = host.querySelector("tbody tr .data-table-primary > div");
    expect(primary?.textContent).toBe("m2");
  });
});

describe("Map a value (ticket 40)", () => {
  it("maps a value to a competition found by name, and says what was queued", async () => {
    await open();
    await click(labelled("Map Scottish Cup"));
    expect(button("Save mapping")?.disabled).toBe(true);
    await fill("#map-value-search", "prem", 300);
    expect(targetReads[targetReads.length - 1]?.get("kind")).toBe("competition");
    expect(targetReads[targetReads.length - 1]?.get("q")).toBe("prem");
    await click(button("Map to Scottish Premiership"));
    const before = reads.length;
    const budgetBefore = budgetReads;
    await click(button("Save mapping"));
    // The queued reparse is an active job, so the budget is read again too.
    expect(budgetReads).toBeGreaterThan(budgetBefore);
    expect(saves).toEqual([
      { kind: "competition", key: "c1", target: { type: "map", id: PREMIERSHIP } },
    ]);
    expect(notice()).toBe("Scottish Cup saved. 3 issues resolved, 2 pages queued to parse again.");
    expect(host.querySelector(".toast a")?.getAttribute("href")).toBe(
      "/audit?audit_action=ingest_mapping.saved&audit_target=ingest_mapping",
    );
    // The list is read again, so the mapped value leaves Unmapped.
    expect(reads.length).toBeGreaterThan(before);
    expect(button("Save mapping")).toBeUndefined();
  });

  it("drops a manufacturer value, and says when no page waits", async () => {
    saveAnswer = () => json({ issuesResolved: 1, pagesQueued: 0, jobId: null });
    await open();
    await click(labelled("Map Erreà"));
    await click(button("Drop it: it is not a manufacturer we keep"));
    await click(button("Save mapping"));
    expect(saves).toEqual([
      { kind: "manufacturer", key: "name:errea", target: { type: "dropped" } },
    ]);
    expect(notice()).toBe("Erreà saved. 1 issue resolved, no pages to parse again.");
  });

  it("lets Staff take back a pick before saving", async () => {
    await open();
    await click(labelled("Map Scottish Cup"));
    await click(button("Drop it: it is not a competition we keep"));
    await click(labelled("Remove Dropped"));
    expect(document.querySelector("#map-value-search")).not.toBeNull();
    expect(button("Save mapping")?.disabled).toBe(true);
  });

  it("shows why a save failed and keeps the sheet open", async () => {
    saveAnswer = () =>
      json({ statusCode: 400, message: "That is not a competition in master data." }, 400);
    await open();
    await click(labelled("Map Scottish Cup"));
    await click(button("Drop it: it is not a competition we keep"));
    await click(button("Save mapping"));
    expect(document.querySelector(".banner-error")?.textContent).toBe(
      "That is not a competition in master data.",
    );
    expect(notice()).toBeNull();
    expect(button("Save mapping")).toBeDefined();
  });

  it("offers to change a stored mapping", async () => {
    await open("/ingest?view=mappings&mapping=mapped");
    expect(labelled("Map m2")?.textContent).toBe("Change");
  });
});
