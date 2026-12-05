// @vitest-environment jsdom
import type { AdminIngestIssueRow, IdentityMe } from "@kit/api-contract";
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

const CLUB = "00000000-0000-4000-9300-000000000001";

const issue = (index: number, over: Partial<AdminIngestIssueRow> = {}): AdminIngestIssueRow => ({
  id: `00000000-0000-4000-9400-${String(index).padStart(12, "0")}`,
  code: "http_403",
  reason: "Source returned 403 (blocked)",
  severity: "error",
  stage: "fetch",
  message: "Blocked by the source",
  url: `https://www.footballkitarchive.com/kit-${index}/`,
  occurrences: 1,
  createdAt: "2026-12-04T09:00:00.000Z",
  lastSeenAt: "2026-12-04T10:00:00.000Z",
  team: null,
  resolvedAt: null,
  resolvedBy: null,
  resolution: null,
  ...over,
});

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

let issues: AdminIngestIssueRow[];
let issueReads: URLSearchParams[];
let resolves: { id: string; body: unknown }[];
let refuse: string | null;
let host: HTMLElement;
let root: Root;
let router: ReturnType<typeof createMemoryRouter>;

async function answer(url: URL, init?: RequestInit): Promise<Response> {
  const path = url.pathname.replace(/^.*\/v1/, "");
  if (path === "/identity/me") {
    return json(STAFF);
  }
  if (path === "/admin/reports") {
    return json({ total: 0, rows: [] });
  }
  if (path === "/admin/ingest/budget") {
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
  if (path === "/admin/ingest/organizations") {
    return json({
      rows: [
        { id: CLUB, kind: "club", name: "Inverness Caledonian Thistle", countryIso: "GB-SCT" },
      ],
    });
  }
  const resolving = path.match(/^\/admin\/ingest\/issues\/([^/]+)\/resolve$/);
  if (resolving && init?.method === "POST") {
    const id = resolving[1] ?? "";
    const body: unknown = JSON.parse(String(init.body));
    resolves.push({ id, body });
    if (refuse) {
      return json({ message: refuse }, 400);
    }
    issues = issues.map((row) =>
      row.id === id
        ? {
            ...row,
            resolvedAt: "2026-12-04T11:00:00.000Z",
            resolvedBy: STAFF.email,
            resolution:
              typeof body === "object" && body !== null && "resolution" in body
                ? String(body.resolution)
                : null,
          }
        : row,
    );
    return new Response(null, { status: 204 });
  }
  if (path === "/admin/ingest/issues") {
    issueReads.push(url.searchParams);
    const open = url.searchParams.get("open") !== "false";
    const facets = ["code", "severity", "stage"] as const;
    const matches = (row: AdminIngestIssueRow, except?: (typeof facets)[number]) =>
      facets.every((facet) => {
        const wanted = url.searchParams.get(facet);
        return facet === except || !wanted || row[facet] === wanted;
      });
    const shown = issues.filter((row) => (row.resolvedAt === null) === open && matches(row));
    const count = (facet: (typeof facets)[number]) => {
      const counts = new Map<string, { value: string; label: string; count: number }>();
      for (const row of issues) {
        if ((row.resolvedAt === null) === open && matches(row, facet)) {
          const seen = counts.get(row[facet]);
          counts.set(row[facet], {
            value: row[facet],
            label: row.reason,
            count: (seen?.count ?? 0) + 1,
          });
        }
      }
      return [...counts.values()];
    };
    return json({
      total: shown.length,
      totalAll: issues.filter((row) => (row.resolvedAt === null) === open).length,
      rows: shown,
      views: {
        open: issues.filter((row) => row.resolvedAt === null && matches(row)).length,
        resolved: issues.filter((row) => row.resolvedAt !== null && matches(row)).length,
      },
      facets: {
        code: count("code"),
        severity: count("severity").map(({ value, count }) => ({ value, count })),
        stage: count("stage").map(({ value, count }) => ({ value, count })),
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

async function open(entry = "/ingest?view=issues") {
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

function buttons(name: string): HTMLButtonElement[] {
  return [...document.querySelectorAll<HTMLButtonElement>("button")].filter(
    (button) => (button.getAttribute("aria-label") ?? button.textContent?.trim()) === name,
  );
}

async function click(element: HTMLElement | undefined) {
  if (!element) {
    throw new Error("Nothing to click");
  }
  await act(async () => element.click());
  await settle();
}

const menuItems = () =>
  [...document.querySelectorAll('[role="menuitemcheckbox"], [role="menuitem"]')].map(
    (item) => item.textContent ?? "",
  );

/** Opens a filter from the Filter button and toggles one of its values. */
async function pick(filter: string, value: string) {
  await click(buttons("Filter")[0]);
  await click(buttons(filter)[0]);
  await click(
    [...document.querySelectorAll<HTMLButtonElement>('[role="menuitemcheckbox"]')].find(
      (item) => item.textContent === value,
    ),
  );
}

async function fill(selector: string, value: string, wait = 0) {
  const field = document.querySelector<HTMLInputElement | HTMLTextAreaElement>(selector);
  if (!field) {
    throw new Error(`No field ${selector}`);
  }
  const proto = field instanceof HTMLTextAreaElement ? HTMLTextAreaElement : HTMLInputElement;
  await act(async () => {
    Object.getOwnPropertyDescriptor(proto.prototype, "value")?.set?.call(field, value);
    field.dispatchEvent(new Event("input", { bubbles: true }));
    if (wait) {
      await new Promise((resolve) => setTimeout(resolve, wait));
    }
  });
  await settle();
}

const lastRead = () => issueReads[issueReads.length - 1];
const rowsText = () => [...host.querySelectorAll("tbody tr")].map((row) => row.textContent ?? "");
const sheetResolve = () => buttons("Resolve").at(-1);

beforeEach(() => {
  issues = [
    issue(1),
    issue(2, {
      code: "unmapped_team",
      reason: "FKA team could not be mapped to an organization",
      stage: "validate",
      message: "Team Inverness CT is not mapped",
      team: { fkaTeamId: "9999", name: "Inverness CT" },
    }),
    issue(3, {
      resolvedAt: "2026-12-03T10:00:00.000Z",
      resolvedBy: "Signed API",
      resolution: "Page removed at the source",
    }),
  ];
  issueReads = [];
  resolves = [];
  refuse = null;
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

describe("Ingest issues (ticket 37)", () => {
  it("is a view beside Jobs, in the address", async () => {
    await open("/ingest");
    await click(buttons("Issues")[0]);
    expect(router.state.location.search).toContain("view=issues");
    expect(lastRead()?.get("open")).toBe("true");
  });

  it("lists open issues with reason, message, page and stage, and counts each reason", async () => {
    await open();
    const [first, second] = rowsText();
    expect(first).toContain("Source returned 403 (blocked)");
    expect(first).toContain("Blocked by the source");
    expect(first).toContain("https://www.footballkitarchive.com/kit-1/");
    expect(second).toContain("validate");
    // Open and Resolved are a Segmented view with counts (ticket 47).
    const views = [...host.querySelectorAll("fieldset")].find(
      (fieldset) => fieldset.querySelector("legend")?.textContent === "Issue views",
    );
    expect(
      [...(views?.querySelectorAll(".segmented-option") ?? [])].map((option) => [
        option.textContent,
        option.getAttribute("aria-pressed"),
      ]),
    ).toEqual([
      ["Open2", "true"],
      ["Resolved1", "false"],
    ]);
    // Each reason with its count, in the Reason filter.
    await click(buttons("Filter")[0]);
    expect(menuItems()).toEqual(["Reason", "Severity", "Stage"]);
    await click(buttons("Reason")[0]);
    expect(menuItems()).toEqual([
      "Source returned 403 (blocked)1",
      "FKA team could not be mapped to an organization1",
    ]);
    expect(host.querySelector("#issue-code")).toBeNull();
  });

  it("filters by reason, severity and stage with counts, and switches to Resolved, in the address", async () => {
    await open();
    await pick("Reason", "FKA team could not be mapped to an organization1");
    expect(lastRead()?.get("code")).toBe("unmapped_team");
    expect(rowsText()).toHaveLength(1);
    // The count is out of the view's issues.
    expect(host.querySelector(".record-count")?.textContent).toBe("1–1 of 1 · filtered from 2");
    await pick("Severity", "Error1");
    expect(lastRead()?.get("severity")).toBe("error");
    await pick("Stage", "Validate1");
    expect(lastRead()?.get("stage")).toBe("validate");
    expect(router.state.location.search).toContain("stage=validate");
    // One value a filter: the chosen one again takes it off.
    await pick("Stage", "Validate1");
    expect(lastRead()?.get("stage")).toBeNull();
    // A view keeps the filters; the count says what it would show.
    await click(buttons("Resolved0")[0]);
    expect(lastRead()?.get("open")).toBe("false");
    expect(lastRead()?.get("code")).toBe("unmapped_team");
    expect(router.state.location.search).toContain("open=false");
  });

  it("replaces one stage with another", async () => {
    await open();
    await pick("Stage", "Validate1");
    await pick("Stage", "Fetch1");
    expect(lastRead()?.get("stage")).toBe("fetch");
  });

  it("shows who resolved an issue and how", async () => {
    await open("/ingest?view=issues&open=false");
    expect(lastRead()?.get("open")).toBe("false");
    expect(rowsText()[0]).toContain("Signed API");
    expect(rowsText()[0]).toContain("Page removed at the source");
  });

  it("resolves an issue with a written resolution, and the row leaves the open list", async () => {
    await open();
    await click(buttons("Resolve Source returned 403 (blocked)")[0]);
    expect(sheetResolve()?.disabled).toBe(true);
    await fill("#resolve-resolution", "Retried later, it went through");
    await click(sheetResolve());
    expect(resolves).toEqual([
      { id: issue(1).id, body: { resolution: "Retried later, it went through" } },
    ]);
    expect(rowsText().join(" ")).not.toContain("Blocked by the source");
    // Ticket 42: the resolve ends in a toast linked to its audit record.
    expect(document.querySelector(".toast > span")?.textContent).toBe("Issue resolved.");
    expect(document.querySelector(".toast a")?.getAttribute("href")).toBe(
      `/audit?audit_action=ingest_issue.resolved&audit_target=ingest_issue&audit_target_id=${issue(1).id}`,
    );
  });

  it("maps an unmapped team to the club it means while resolving", async () => {
    await open();
    await click(buttons("Resolve FKA team could not be mapped to an organization")[0]);
    expect(document.body.textContent).toContain("Map Inverness CT to a club (optional)");
    await fill("#resolve-club-search", "inver", 300);
    await click(buttons("Map to Inverness Caledonian Thistle")[0]);
    await fill("#resolve-resolution", "Inverness CT is Inverness Caledonian Thistle");
    await click(sheetResolve());
    expect(resolves[0]?.body).toEqual({
      resolution: "Inverness CT is Inverness Caledonian Thistle",
      organizationId: CLUB,
    });
  });

  it("offers no club for an issue that names no team", async () => {
    await open();
    await click(buttons("Resolve Source returned 403 (blocked)")[0]);
    expect(document.querySelector("#resolve-club-search")).toBeNull();
  });

  it("keeps the Sheet open with the API's sentence when it refuses", async () => {
    refuse = "That club or national team does not exist.";
    await open();
    await click(buttons("Resolve Source returned 403 (blocked)")[0]);
    await fill("#resolve-resolution", "x");
    await click(sheetResolve());
    expect(document.body.textContent).toContain("That club or national team does not exist.");
    expect(sheetResolve()).toBeDefined();
  });
});
