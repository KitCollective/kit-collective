// @vitest-environment jsdom
import type { IdentityMe } from "@kit/api-contract";
import { act, StrictMode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider } from "../auth/AuthProvider.js";
import { AdminShell } from "../components/AdminShell.js";
import { SecurityPage } from "./SecurityPage.js";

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

const REFRESH = "POST /admin/auth/security/refresh";
const id = (index: number) => `00000000-0000-4000-9000-${String(index).padStart(12, "0")}`;

const page = <T,>(
  url: URL,
  total: number,
  facets: Record<string, never[]>,
  row: (index: number) => T,
) => {
  const offset = Number(url.searchParams.get("offset"));
  const limit = Number(url.searchParams.get("limit"));
  const length = Math.max(0, Math.min(limit, total - offset));
  return {
    total,
    unfilteredTotal: total,
    facets,
    rows: Array.from({ length }, (_, index) => row(offset + index)),
  };
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });

let requests: string[];
let refreshAnswer: () => Response | Promise<Response>;
let host: HTMLElement;
let root: Root;

function answer(method: string, url: URL): Response | Promise<Response> {
  const path = url.pathname.replace(/^.*\/v1/, "");
  switch (`${method} ${path}`) {
    case "GET /identity/me":
      return json(STAFF);
    case "GET /admin/collectors":
      return json({ total: 0, rows: [] });
    case "GET /admin/auth/events":
      return json(
        page(url, 120, { event: [], method: [] }, (index) => ({
          id: id(index),
          kind: "login",
          userId: null,
          user: null,
          provider: null,
          device: null,
          address: null,
          createdAt: "2026-01-01T00:00:00.000Z",
        })),
      );
    case "GET /admin/auth/security":
      return json(
        page(url, 60, { severity: [], state: [] }, (index) => ({
          id: id(index),
          kind: "bot",
          userId: null,
          user: null,
          summary: `Detection ${index}`,
          severity: null,
          state: "open",
          reviewedAt: null,
          detectedAt: "2026-01-01T00:00:00.000Z",
        })),
      );
    case REFRESH:
      return refreshAnswer();
    default:
      throw new Error(`Unexpected request ${method} ${path}`);
  }
}

async function settle() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

async function press(name: string) {
  await act(async () => {
    [...host.querySelectorAll("button")]
      .find((element) => element.textContent?.trim() === name)
      ?.click();
  });
  await settle();
}

/** Opens one of the Security page's two views (ticket 49: Sign-ins and Detections). */
async function view(name: string) {
  await act(async () => {
    [...host.querySelectorAll(".segmented-option")]
      .find((option) => option.querySelector("span")?.textContent === name)
      ?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });
  await settle();
  await settle();
}

const range = () => host.querySelector(".table-pagination .record-count")?.textContent;
const firstRow = () => host.querySelector("tbody tr")?.textContent;
/** The reads of the open view, without the other view's count. */
const securityReads = () => requests.filter((request) => request !== "GET /admin/auth/events");
const banner = () => host.querySelector(".banner-error")?.textContent;
const refreshes = () => requests.filter((request) => request === REFRESH);

beforeEach(async () => {
  requests = [];
  refreshAnswer = () => new Response(null, { status: 204 });
  sessionStorage.setItem(
    "kit.admin.session",
    JSON.stringify({ token: "staff-token", user: STAFF }),
  );
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("fetch", async (input: string, init?: RequestInit) => {
    const url = new URL(input, "http://localhost");
    const method = init?.method ?? "GET";
    requests.push(`${method} ${url.pathname.replace(/^.*\/v1/, "")}`);
    return answer(method, url);
  });
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  // StrictMode, as in main.tsx: effects run twice in development.
  await act(async () => {
    root.render(
      <StrictMode>
        <AuthProvider>
          <MemoryRouter initialEntries={["/security"]}>
            <Routes>
              <Route element={<AdminShell />}>
                <Route path="/security" element={<SecurityPage />} />
              </Route>
            </Routes>
          </MemoryRouter>
        </AuthProvider>
      </StrictMode>,
    );
  });
  await settle();
});

afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  sessionStorage.clear();
  vi.unstubAllGlobals();
});

describe("Sign-ins", () => {
  it("pages", async () => {
    await view("Sign-ins");
    expect(range()).toBe("1–25 of 120");
    await press("Next");
    await press("Next");
    expect(range()).toBe("51–75 of 120");
  });
});

describe("Detections", () => {
  it("starts at the first page when the view is opened again", async () => {
    await view("Detections");
    await press("Next");
    await view("Sign-ins");
    await view("Detections");
    expect(range()).toBe("1–25 of 60");
  });

  it("refreshes before it reads, and then pages without refreshing again", async () => {
    await view("Detections");
    const reads = securityReads();
    expect(reads.slice(reads.indexOf(REFRESH))).toEqual([REFRESH, "GET /admin/auth/security"]);
    expect(range()).toBe("1–25 of 60");

    await press("Next");
    await press("Next");
    expect(range()).toBe("51–60 of 60");
    expect(firstRow()).toContain("Detection 50");
    expect(refreshes()).toHaveLength(1);
    expect(banner()).toBeUndefined();
  });

  it("refreshes again when the view is opened again", async () => {
    await view("Detections");
    await view("Sign-ins");
    await view("Detections");
    expect(refreshes()).toHaveLength(2);
  });

  it("says a refresh failed and still shows the stored detections", async () => {
    refreshAnswer = () => json({ statusCode: 502, message: "Sentinel answered 500." }, 502);
    await view("Detections");

    expect(banner()).toBe(
      "Auth security could not be refreshed. Sentinel answered 500. These are the detections stored earlier.",
    );
    expect(firstRow()).toContain("Detection 0");

    await press("Next");
    expect(banner()).toContain("could not be refreshed");
  });

  it("ignores an earlier refresh that fails after the view was left", async () => {
    let fail = () => {};
    refreshAnswer = () =>
      new Promise((resolve) => {
        fail = () => resolve(json({ message: "Sentinel answered 500." }, 502));
      });
    await view("Detections");
    await view("Sign-ins");
    refreshAnswer = () => new Response(null, { status: 204 });
    await view("Detections");
    fail();
    await settle();
    expect(banner()).toBeUndefined();
    expect(firstRow()).toContain("Detection 0");
  });

  it("drops the message when the other view opens", async () => {
    refreshAnswer = () => json({ statusCode: 502, message: "Sentinel answered 500." }, 502);
    await view("Detections");
    await view("Sign-ins");
    expect(banner()).toBeUndefined();
  });

  it("goes back to login when the session has ended, not to a refresh message", async () => {
    refreshAnswer = () => json({ statusCode: 401, message: "Unauthorized" }, 401);
    await view("Detections");
    expect(sessionStorage.getItem("kit.admin.session")).toBeNull();
  });
});
