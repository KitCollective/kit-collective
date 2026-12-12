// @vitest-environment jsdom
import type { AdminVisionImproveRow, IdentityMe } from "@kit/api-contract";
import { act, StrictMode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { createMemoryRouter, Outlet, RouterProvider } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider } from "../auth/AuthProvider.js";
import { ToastProvider } from "../components/Toast.js";
import { VisionMatcherPage } from "./VisionMatcherPage.js";

/** Every row of the Vision Matcher can be reached, page by page (ticket 4, on ticket 48's page). */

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

const SAVES = 120;
const id = (index: number) => `00000000-0000-4000-9000-${String(index).padStart(12, "0")}`;
const HITS = {
  side: true,
  season: true,
  type: true,
  catalogKitId: true,
  player: true,
  patch: true,
};

const proposal = (index: number): AdminVisionImproveRow => ({
  id: id(index),
  kind: "seed",
  status: "proposed",
  count: 1,
  fingerprint: `seed-${index}`,
  suggested: { clubLabel: `Seed ${index}` },
  selected: {},
  lastSeenAt: "2026-01-01T00:00:00.000Z",
});

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

let improves: AdminVisionImproveRow[];
let host: HTMLElement;
let root: Root;

const slice = <T,>(url: URL, rows: T[]) => {
  const offset = Number(url.searchParams.get("offset") ?? 0);
  return rows.slice(offset, offset + Number(url.searchParams.get("limit") ?? 50));
};

function answer(method: string, url: URL): Response {
  const path = url.pathname.replace(/^.*\/v1/, "");
  const views = { saves: SAVES, proposals: improves.length, failed: 0 };
  switch (`${method} ${path}`) {
    case "GET /identity/me":
      return json(STAFF);
    case "GET /admin/vision/labels":
      return json({
        total: SAVES,
        totalAll: SAVES,
        views,
        facets: { outcome: [{ value: "accepted", count: SAVES }] },
        misses: [],
        acceptedCount: SAVES,
        labelledCount: SAVES,
        hitRateCaption: `${SAVES} / ${SAVES}`,
        rows: slice(
          url,
          Array.from({ length: SAVES }, (_, index) => ({
            jobId: id(index),
            createdAt: "2026-01-01T00:00:00.000Z",
            class: "accepted",
            userAction: null,
            suggested: { clubLabel: `Club ${index}` },
            selected: { clubLabel: `Club ${index}` },
            fieldHits: HITS,
            photoKeys: [],
            userJersey: null,
            photoPath: null,
          })),
        ),
      });
    case "GET /admin/vision/improve":
      return json({
        total: improves.length,
        totalAll: improves.length,
        views,
        facets: { status: [{ value: "proposed", count: improves.length }] },
        rows: slice(url, improves),
      });
    default: {
      const decision = path.match(/^\/admin\/vision\/improve\/(.+)\/(apply|dismiss)$/);
      const target = improves.find((row) => row.id === decision?.[1]);
      if (!decision || !target) {
        throw new Error(`Unexpected request ${method} ${path}`);
      }
      improves = improves.filter((row) => row !== target);
      return json({ ...target, status: "noted" });
    }
  }
}

async function settle() {
  for (let turn = 0; turn < 6; turn += 1) {
    await act(async () => {
      await new Promise((resolve) => setImmediate(resolve));
    });
  }
}

const button = (name: string) =>
  [...document.querySelectorAll<HTMLButtonElement>("button")].find(
    (element) => (element.getAttribute("aria-label") ?? element.textContent?.trim()) === name,
  );

async function press(target: Element | undefined | null) {
  if (!(target instanceof HTMLElement)) {
    throw new Error("Nothing to press");
  }
  await act(async () => target.click());
  await settle();
}

const footer = () => host.querySelector(".table-pagination .record-count")?.textContent;
const firstRow = () => host.querySelector("tbody tr[data-row]")?.textContent;

async function open(entry: string) {
  const router = createMemoryRouter(
    [
      {
        element: (
          <ToastProvider>
            <Outlet />
          </ToastProvider>
        ),
        children: [{ path: "/vision", element: <VisionMatcherPage /> }],
      },
    ],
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

beforeEach(() => {
  improves = Array.from({ length: 30 }, (_, index) => proposal(index));
  sessionStorage.setItem(
    "kit.admin.session",
    JSON.stringify({ token: "staff-token", user: STAFF }),
  );
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("fetch", async (input: string, init?: RequestInit) =>
    answer(init?.method ?? "GET", new URL(input, "http://localhost")),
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

describe("Paging the Vision Matcher", () => {
  it("pages the Saves to the end", async () => {
    await open("/vision");
    expect(footer()).toBe("1–25 of 120");
    for (let page = 0; page < 4; page += 1) {
      await press(button("Next"));
    }
    expect(footer()).toBe("101–120 of 120");
    expect(firstRow()).toContain("Club 100");
    expect(button("Next")?.disabled).toBe(true);
  });

  it("pages the proposals to the end", async () => {
    await open("/vision?view=proposals");
    expect(footer()).toBe("1–25 of 30");
    await press(button("Next"));
    expect(footer()).toBe("26–30 of 30");
    expect(firstRow()).toContain("Seed 25");
  });

  it("goes back a page when the last proposal on it is decided", async () => {
    improves = improves.slice(0, 26);
    await open("/vision?view=proposals&page=2");
    expect(footer()).toBe("26–26 of 26");
    await press(button("Actions for Seed 25 → —"));
    await press(
      [...document.querySelectorAll('[role="menuitem"]')].find(
        (item) => item.textContent === "Dismiss",
      ),
    );
    const field = document.querySelector<HTMLTextAreaElement>('[role="dialog"] textarea');
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set?.call(
        field,
        "Done",
      );
      field?.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await press(
      [...document.querySelectorAll('[role="dialog"] button')].find((element) =>
        element.textContent?.startsWith("Dismiss"),
      ),
    );
    expect(footer()).toBe("1–25 of 25");
    expect(firstRow()).toContain("Seed 0");
  });
});
