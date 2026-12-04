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

let reads: URLSearchParams[];
let host: HTMLElement;
let root: Root;
let router: ReturnType<typeof createMemoryRouter>;

async function answer(url: URL): Promise<Response> {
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
  if (path === "/admin/ingest/mappings") {
    reads.push(url.searchParams);
    const view = url.searchParams.get("view") ?? "unmapped";
    const kind = url.searchParams.get("kind");
    const rows = (ROWS[view] ?? []).filter((row) => !kind || row.kind === kind);
    return json({ total: rows.length, rows });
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

const lastRead = () => reads[reads.length - 1];
const rowsText = () => [...host.querySelectorAll("tbody tr")].map((row) => row.textContent ?? "");

beforeEach(() => {
  reads = [];
  sessionStorage.setItem(
    "kit.admin.session",
    JSON.stringify({ token: "staff-token", user: STAFF }),
  );
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("fetch", (input: string) => answer(new URL(input, "http://localhost")));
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

  it("shows what a mapped value means, and a stored one no issue has named by its key", async () => {
    await open();
    await click(button("Mapped"));
    expect(lastRead()?.get("view")).toBe("mapped");
    expect(router.state.location.search).toContain("mapping=mapped");
    expect(rowsText()[0]).toContain("Macron");
    expect(rowsText()[0]).toContain("m2");
  });

  it("marks dropped values", async () => {
    await open("/ingest?view=mappings&mapping=dropped");
    expect(lastRead()?.get("view")).toBe("dropped");
    expect(rowsText()[0]).toContain("Pre-season Friendly");
    expect(rowsText()[0]).toContain("Dropped");
  });

  it("filters by kind in the address", async () => {
    await open();
    const select = host.querySelector<HTMLSelectElement>("#mapping-kind");
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")?.set?.call(
        select,
        "manufacturer",
      );
      select?.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await settle();
    expect(lastRead()?.get("kind")).toBe("manufacturer");
    expect(rowsText()).toHaveLength(1);
  });

  it("names a stored value no issue has named by its key", async () => {
    await open("/ingest?view=mappings&mapping=mapped");
    const primary = host.querySelector("tbody tr .data-table-primary > div");
    expect(primary?.textContent).toBe("m2");
  });
});
