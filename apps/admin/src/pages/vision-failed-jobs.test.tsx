// @vitest-environment jsdom
import type { AdminVisionFailedJobRow, IdentityMe } from "@kit/api-contract";
import { act, StrictMode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { createMemoryRouter, Outlet, RouterProvider } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider } from "../auth/AuthProvider.js";
import { ToastProvider } from "../components/Toast.js";
import { VisionMatcherPage } from "./VisionMatcherPage.js";

/** Failed Vision jobs, each with why it failed, as a view of the Vision Matcher (ADR-0093). */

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

const FAILED: AdminVisionFailedJobRow[] = [
  {
    jobId: id(1),
    type: "group",
    code: "http_503",
    attempts: 4,
    createdAt: "2026-12-01T09:00:00.000Z",
    updatedAt: "2026-12-02T10:00:00.000Z",
  },
  {
    jobId: id(2),
    type: "identify",
    code: null,
    attempts: 0,
    createdAt: "2026-11-30T09:00:00.000Z",
    updatedAt: "2026-11-30T09:05:00.000Z",
  },
];

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

let failed: AdminVisionFailedJobRow[];
let broken: boolean;
let reads: string[];
let host: HTMLElement;
let root: Root;

function answer(url: URL): Response {
  const path = url.pathname.replace(/^.*\/v1/, "");
  if (path === "/identity/me") {
    return json(STAFF);
  }
  if (path === "/admin/vision/failed") {
    reads.push(`${path}${url.search}`);
    if (broken) {
      return json({ statusCode: 500, message: "Internal server error" }, 500);
    }
    return json({
      total: failed.length,
      totalAll: failed.length,
      views: { saves: 8, proposals: 1, failed: failed.length },
      rows: failed,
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

const rows = () =>
  [...host.querySelectorAll("tbody tr[data-row]")].map((row) =>
    [...row.querySelectorAll("td")].map((cell) => cell.textContent?.trim()),
  );

const segment = (name: string) =>
  [...host.querySelectorAll<HTMLButtonElement>(".segmented-option")].find((button) =>
    button.textContent?.startsWith(name),
  );

beforeEach(() => {
  failed = FAILED;
  broken = false;
  reads = [];
  sessionStorage.setItem(
    "kit.admin.session",
    JSON.stringify({ token: "staff-token", user: STAFF }),
  );
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("fetch", async (input: string) => answer(new URL(input, "http://localhost")));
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

describe("Failed Vision jobs on the Vision Matcher", () => {
  it("lists each failed job with its type, code, tries and dates, a page at a time", async () => {
    await open("/vision?view=failed");
    expect(reads).toContain("/admin/vision/failed?limit=25&offset=0");
    expect(segment("Failed jobs")?.getAttribute("aria-pressed")).toBe("true");
    expect(segment("Failed jobs")?.textContent).toContain("2");
    expect(rows().map((cells) => cells.slice(0, 5))).toEqual([
      [id(1), "Group", "http_503", "4", "2026-12-02"],
      [id(2), "Identify", "—", "0", "2026-11-30"],
    ]);
  });

  it("says what is absent and what makes a row appear when nothing failed", async () => {
    failed = [];
    await open("/vision?view=failed");
    expect(host.querySelector(".data-table-empty h2, h2")?.textContent).toBe("No failed jobs");
    expect(host.textContent).toContain("A Vision job appears here when it fails its last try.");
  });

  it("shows the error with Retry when the list cannot load", async () => {
    broken = true;
    await open("/vision?view=failed");
    expect(rows()).toEqual([]);
    expect(host.textContent).toContain("Internal server error");
    expect(
      [...host.querySelectorAll("button")].some((button) => button.textContent === "Retry"),
    ).toBe(true);
  });

  it("offers no action on a failed job", async () => {
    await open("/vision?view=failed");
    expect(rows()).toHaveLength(2);
    expect(host.querySelectorAll("tbody button")).toHaveLength(0);
  });
});
