// @vitest-environment jsdom
import type { AdminVisionImproveRow, AdminVisionLabelRow, IdentityMe } from "@kit/api-contract";
import { VISION_EVAL_CLASSES, VISION_OUTCOME_WORDS } from "@kit/domain";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { createMemoryRouter, Outlet, RouterProvider } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider } from "../auth/AuthProvider.js";
import { ToastProvider } from "../components/Toast.js";
import { VisionMatcherPage } from "./VisionMatcherPage.js";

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

const id = (index: number) => `00000000-0000-4000-9000-${String(index).padStart(12, "0")}`;
const HITS = {
  side: true,
  season: true,
  type: true,
  catalogKitId: true,
  player: true,
  patch: true,
};

const save = (index: number, over: Partial<AdminVisionLabelRow> = {}): AdminVisionLabelRow => ({
  jobId: id(index),
  createdAt: "2026-12-01T10:00:00.000Z",
  class: "alias",
  userAction: "edited",
  selected: { clubLabel: "F.C. København", seasonLabel: "2024/25", type: "home" },
  suggested: { clubLabel: "Brøndby IF", seasonLabel: "2024/25", type: "away" },
  fieldHits: { ...HITS, side: false, type: false },
  photoKeys: [],
  userJersey: null,
  photoPath: null,
  ...over,
});

const proposal = (
  index: number,
  over: Partial<AdminVisionImproveRow> = {},
): AdminVisionImproveRow => ({
  id: id(100 + index),
  kind: "alias",
  status: "proposed",
  count: 9 - index,
  fingerprint: `alias:club:${index}`,
  text: "FCK",
  entityType: "club",
  entityId: id(200),
  suggested: { clubLabel: "FCK" },
  selected: { clubLabel: "F.C. København" },
  lastSeenAt: "2026-12-02T08:00:00.000Z",
  ...over,
});

let reads: string[];
let decisions: Array<{ path: string; body: unknown }>;
let refuse: boolean;
let improves: AdminVisionImproveRow[];
let host: HTMLElement;
let root: Root;
let router: ReturnType<typeof createMemoryRouter>;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

const views = () => ({
  saves: 8,
  proposals: improves.filter((row) => row.status === "proposed").length,
  failed: 0,
});

function answer(url: URL, init?: RequestInit): Response {
  const path = url.pathname.replace(/^.*\/v1/, "");
  if (path === "/identity/me") {
    return json(STAFF);
  }
  if (path === "/admin/vision/labels") {
    reads.push(`${path}${url.search}`);
    const evalClass = url.searchParams.get("class");
    const rows = [
      save(1, {
        class: "accepted",
        suggested: { clubLabel: "F.C. København", seasonLabel: "2024/25", type: "home" },
        fieldHits: HITS,
        userJersey: { id: id(50), userId: id(51) },
      }),
      save(2),
      save(3, {
        class: "transport",
        suggested: {},
        fieldHits: { ...HITS, side: false, season: false, type: false },
      }),
    ].filter((row) => !evalClass || row.class === evalClass);
    return json({
      total: rows.length,
      totalAll: 8,
      views: views(),
      facets: {
        outcome: VISION_EVAL_CLASSES.map((value, index) => ({ value, count: index + 1 })),
      },
      misses: [
        { class: "coverage", count: 6 },
        { class: "model", count: 3 },
        { class: "alias", count: 1 },
      ],
      acceptedCount: 1,
      labelledCount: 8,
      hitRateCaption: "1 / 8",
      rows,
    });
  }
  if (path === "/admin/vision/improve") {
    reads.push(`${path}${url.search}`);
    const status = url.searchParams.get("status") ?? "proposed";
    const rows = improves.filter((row) => row.status === status);
    return json({
      total: rows.length,
      totalAll: improves.length,
      views: views(),
      // As the API: a state with no proposals is left out of the facet.
      facets: {
        status: [
          { value: "proposed", count: views().proposals },
          { value: "dismissed", count: improves.length - views().proposals },
        ].filter((facet) => facet.count > 0),
      },
      rows,
    });
  }
  const decided = path.match(/^\/admin\/vision\/improve\/(.+)\/(apply|dismiss)$/);
  if (decided && init?.method === "POST") {
    decisions.push({ path, body: JSON.parse(String(init.body ?? "{}")) });
    const target = improves.find((row) => row.id === decided[1]);
    if (!target) {
      throw new Error(`No proposal ${decided[1]}`);
    }
    const next: AdminVisionImproveRow = {
      ...target,
      status: decided[2] === "apply" ? "applied" : "dismissed",
    };
    improves = improves.map((row) => (row === target ? next : row));
    if (refuse) {
      return json({ statusCode: 409, message: "This Vision improve is already applied." }, 409);
    }
    return json(next);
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

async function open(entry = "/vision") {
  router = createMemoryRouter(
    [
      {
        element: (
          <ToastProvider>
            <Outlet />
          </ToastProvider>
        ),
        children: [
          { path: "/vision", element: <VisionMatcherPage /> },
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

const bodyRows = () => [...host.querySelectorAll<HTMLTableRowElement>("tbody tr[data-row]")];
const cells = (row: Element | undefined) =>
  [...(row?.querySelectorAll("td") ?? [])].map((cell) => cell.textContent?.trim());
const button = (name: string) =>
  [...document.querySelectorAll<HTMLButtonElement>("button")].find(
    (element) => (element.getAttribute("aria-label") ?? element.textContent?.trim()) === name,
  );
const menuItem = (name: string) =>
  [...document.querySelectorAll<HTMLElement>('[role="menuitem"], [role="menuitemcheckbox"]')].find(
    (element) => element.textContent?.trim().startsWith(name),
  );
const dialog = () => document.querySelector('[role="dialog"]');

async function click(element: Element | undefined | null) {
  if (!(element instanceof HTMLElement)) {
    throw new Error("Nothing to click");
  }
  await act(async () => element.click());
  await settle();
}

async function type(field: HTMLTextAreaElement | null, value: string) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set?.call(
      field,
      value,
    );
    field?.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await settle();
}

beforeEach(() => {
  reads = [];
  decisions = [];
  refuse = false;
  improves = [
    proposal(0),
    proposal(1, { kind: "seed", text: undefined, suggested: {}, fingerprint: "seed:club:1" }),
    proposal(2, { status: "dismissed", fingerprint: "alias:club:2" }),
  ];
  sessionStorage.setItem(
    "kit.admin.session",
    JSON.stringify({ token: "staff-token", user: STAFF }),
  );
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("fetch", async (input: string, init?: RequestInit) =>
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

describe("Saves (ticket 48)", () => {
  it("ranks why suggestions missed over the last 30 days, in words, most first", async () => {
    await open();
    const ranking = host.querySelector(".miss-ranking");
    expect(ranking?.querySelector("h3")?.textContent).toBe("Why suggestions missed, last 30 days");
    const items = [...(ranking?.querySelectorAll("li") ?? [])];
    expect(items.map((item) => item.textContent)).toEqual([
      "Not in catalog6",
      "Wrong guess3",
      "Unknown name1",
    ]);
    // A bar per reason, as long as its share of the misses.
    expect(
      items.map((item) => item.querySelector<HTMLElement>(".ratio-bar-fill")?.style.width),
    ).toEqual(["60%", "30%", "10%"]);
  });

  it("says so when nothing missed in the last 30 days", async () => {
    const real = answer;
    vi.stubGlobal("fetch", async (input: string, init?: RequestInit) => {
      const response = real(new URL(input, "http://localhost"), init);
      if (!input.includes("/admin/vision/labels")) {
        return response;
      }
      return json({ ...(await response.json()), misses: [] });
    });
    await open();
    expect(host.querySelector(".miss-ranking")?.textContent).toContain(
      "No misses in the last 30 days.",
    );
    expect(host.querySelectorAll(".miss-ranking li")).toHaveLength(0);
  });

  it("shows each Save as saved, as suggested with the wrong fields struck, the fields right and the outcome", async () => {
    await open();
    expect(reads[0]).toBe("/admin/vision/labels?limit=25&offset=0");
    const [accepted, missed, none] = bodyRows();
    expect(cells(missed)).toEqual([
      "F.C. København2024/25 · home",
      "Brøndby IF2024/25 · away",
      "1/3",
      "Unknown name",
      "2026-12-01",
      "",
    ]);
    const struck = [...(missed?.querySelectorAll("del") ?? [])].map((node) => node.textContent);
    expect(struck).toEqual(["Brøndby IF", "away"]);
    expect(cells(accepted)?.slice(2, 4)).toEqual(["3/3", "Accepted"]);
    expect(accepted?.querySelectorAll("del")).toHaveLength(0);
    expect(cells(none)?.slice(1, 4)).toEqual(["—", "0/3", "No suggestion"]);
  });

  it("names every outcome in its filter, with its count", async () => {
    await open();
    await click(button("Filter"));
    await click(menuItem("Outcome"));
    const values = [...document.querySelectorAll('[role="menuitemcheckbox"]')].map(
      (item) => item.textContent,
    );
    expect(values).toEqual(
      VISION_EVAL_CLASSES.map((value, index) => `${VISION_OUTCOME_WORDS[value]}${index + 1}`),
    );
  });

  it("filters by one outcome, from the first page", async () => {
    await open("/vision?page=2");
    await click(button("Filter"));
    await click(menuItem("Outcome"));
    await click(menuItem("Wrong guess"));
    expect(router.state.location.search).toBe("?class=model");
    expect(reads[reads.length - 1]).toBe("/admin/vision/labels?limit=25&offset=0&class=model");
  });

  it("opens the saved jersey from its row", async () => {
    await open();
    await click(button("Actions for F.C. København 2024/25 home, Accepted"));
    await click(menuItem("Open jersey"));
    expect(router.state.location.pathname).toBe(`/collectors/${id(51)}/jerseys/${id(50)}`);
  });

  it("counts Saves and open proposals in the view switch", async () => {
    await open();
    const segments = [...host.querySelectorAll(".segmented-option")].map(
      (segment) => segment.textContent,
    );
    expect(segments).toEqual(["Saves8", "Proposals2", "Failed jobs0"]);
  });

  it("leaves an outcome filter behind when it switches to the proposals", async () => {
    await open("/vision?class=model&page=2");
    const proposals = [...host.querySelectorAll<HTMLElement>(".segmented-option")].find((segment) =>
      segment.textContent?.startsWith("Proposals"),
    );
    if (!proposals) {
      throw new Error("expected the Proposals view");
    }
    await click(proposals);
    expect(router.state.location.search).toBe("?view=proposals");
    expect(reads[reads.length - 1]).toBe("/admin/vision/improve?limit=25&offset=0");
  });
});

describe("Proposals (ticket 48)", () => {
  async function openProposals() {
    await open();
    await click(button("Proposals2"));
  }

  it("lists the open proposals as the API sorts them, with the Saves each was seen in", async () => {
    await openProposals();
    expect(router.state.location.search).toBe("?view=proposals");
    expect(reads[reads.length - 1]).toBe("/admin/vision/improve?limit=25&offset=0");
    expect(bodyRows().map((row) => cells(row).slice(0, 6))).toEqual([
      ["FCK", "F.C. København", "Unknown name", "9", "2026-12-02", "Open"],
      ["—", "F.C. København", "Not in catalog", "8", "2026-12-02", "Open"],
    ]);
  });

  it("offers Apply and Dismiss on an open proposal only", async () => {
    await open("/vision?view=proposals&status=dismissed");
    expect(reads[reads.length - 1]).toBe(
      "/admin/vision/improve?limit=25&offset=0&status=dismissed",
    );
    expect(cells(bodyRows()[0]).slice(5, 6)).toEqual(["Dismissed"]);
    expect(button("Actions for FCK → F.C. København")).toBeUndefined();
  });

  it("applies an alias with a reason, says where it shows, and links the audit record", async () => {
    await openProposals();
    await click(button("Actions for FCK → F.C. København"));
    expect(
      [...document.querySelectorAll('[role="menuitem"]')].map((item) => item.textContent),
    ).toEqual(["Apply", "Dismiss"]);
    await click(menuItem("Apply"));

    expect(dialog()?.querySelector("h2")?.textContent).toBe("Apply this proposal?");
    expect(dialog()?.textContent).toContain(
      "Vision reads “FCK” as F.C. København from now on, and the alias shows on the team's page.",
    );
    expect(dialog()?.querySelector(".sheet-changes tbody")?.textContent).toBe("StatusOpenApplied");
    const confirm = [...(dialog()?.querySelectorAll("button") ?? [])].find((element) =>
      element.textContent?.startsWith("Apply"),
    );
    expect(confirm?.disabled).toBe(true);

    await type(dialog()?.querySelector("textarea") ?? null, "Common nickname");
    await click(confirm);

    expect(decisions).toEqual([
      { path: `/admin/vision/improve/${id(100)}/apply`, body: { reason: "Common nickname" } },
    ]);
    expect(dialog()).toBeNull();
    expect(host.querySelector(".toast > span")?.textContent).toBe("Proposal applied.");
    expect(host.querySelector(".toast a")?.getAttribute("href")).toContain(
      `audit_action=vision_improve.applied&audit_target=vision_improve&audit_target_id=${id(100)}`,
    );
    expect(bodyRows()).toHaveLength(1);
    expect([...host.querySelectorAll(".segmented-option")].map((s) => s.textContent)).toEqual([
      "Saves8",
      "Proposals1",
      "Failed jobs0",
    ]);
  });

  it("says what Apply does to a proposal that is not an alias", async () => {
    await openProposals();
    await click(button("Actions for — → F.C. København"));
    await click(menuItem("Apply"));
    expect(dialog()?.textContent).toContain(
      "It is noted for the catalog seed backlog; nothing in the catalog changes now.",
    );
    expect(dialog()?.querySelector(".sheet-changes tbody")?.textContent).toBe("StatusOpenNoted");
  });

  it("dismisses with a reason", async () => {
    await openProposals();
    await click(button("Actions for FCK → F.C. København"));
    await click(menuItem("Dismiss"));
    expect(dialog()?.querySelector("h2")?.textContent).toBe("Dismiss this proposal?");
    await type(dialog()?.querySelector("textarea") ?? null, "Not a real spelling");
    await click(
      [...(dialog()?.querySelectorAll("button") ?? [])].find((element) =>
        element.textContent?.startsWith("Dismiss"),
      ),
    );
    expect(decisions).toEqual([
      { path: `/admin/vision/improve/${id(100)}/dismiss`, body: { reason: "Not a real spelling" } },
    ]);
    expect(host.querySelector(".toast > span")?.textContent).toBe("Proposal dismissed.");
  });

  it("keeps the sheet open with the refusal, and reads the list again", async () => {
    refuse = true;
    await openProposals();
    await click(button("Actions for FCK → F.C. København"));
    await click(menuItem("Dismiss"));
    await type(dialog()?.querySelector("textarea") ?? null, "Duplicate");
    const before = reads.length;
    await click(
      [...(dialog()?.querySelectorAll("button") ?? [])].find((element) =>
        element.textContent?.startsWith("Dismiss"),
      ),
    );
    expect(dialog()?.querySelector(".banner-error")?.textContent).toBe(
      "This Vision improve is already applied.",
    );
    expect(reads.length).toBeGreaterThan(before);
    expect(bodyRows()).toHaveLength(1);
  });

  it("filters by state", async () => {
    await openProposals();
    await click(button("Filter"));
    await click(menuItem("Status"));
    await click(menuItem("Dismissed"));
    expect(router.state.location.search).toBe("?view=proposals&status=dismissed");
  });

  it("names the Open state in its filter when no proposal is open", async () => {
    improves = improves.map((row) => ({ ...row, status: "dismissed" }));
    await open("/vision?view=proposals");
    const token = document.querySelector(".filter-token-values");
    expect(token?.getAttribute("aria-label")).toBe("Status: Open");
    expect(token?.textContent).toBe("StatusOpen");
  });
});
