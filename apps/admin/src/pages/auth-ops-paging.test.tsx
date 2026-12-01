// @vitest-environment jsdom
import type { IdentityMe } from "@kit/api-contract";
import { act, StrictMode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider } from "../auth/AuthProvider.js";
import { AdminShell } from "../components/AdminShell.js";
import { CollectorsPage } from "./CollectorsPage.js";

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

const page = <T,>(url: URL, total: number, row: (index: number) => T) => {
  const offset = Number(url.searchParams.get("offset"));
  const limit = Number(url.searchParams.get("limit"));
  const length = Math.max(0, Math.min(limit, total - offset));
  return { total, rows: Array.from({ length }, (_, index) => row(offset + index)) };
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
        page(url, 120, (index) => ({
          id: id(index),
          kind: "login",
          userId: null,
          provider: null,
          createdAt: "2026-01-01T00:00:00.000Z",
        })),
      );
    case "GET /admin/auth/security":
      return json(
        page(url, 60, (index) => ({
          id: id(index),
          kind: "bot",
          userId: null,
          summary: `Detection ${index}`,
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

const range = () => host.querySelector(".table-pagination .record-count")?.textContent;
const firstRow = () => host.querySelector("tbody tr")?.textContent;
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
          <MemoryRouter initialEntries={["/collectors"]}>
            <Routes>
              <Route element={<AdminShell />}>
                <Route path="/collectors" element={<CollectorsPage />} />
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

describe("Auth events", () => {
  it("pages", async () => {
    await press("Auth events");
    expect(range()).toBe("1–50 of 120 auth events");
    await press("Next");
    await press("Next");
    expect(range()).toBe("101–120 of 120 auth events");
  });
});

describe("Auth security", () => {
  it("starts at the first page when the tab is opened again", async () => {
    await press("Auth security");
    await press("Next");
    await press("Auth events");
    await press("Auth security");
    expect(range()).toBe("1–50 of 60 detections");
  });

  it("refreshes before it reads, and then pages without refreshing again", async () => {
    await press("Auth security");
    expect(requests.slice(requests.indexOf(REFRESH))).toEqual([
      REFRESH,
      "GET /admin/auth/security",
    ]);
    expect(range()).toBe("1–50 of 60 detections");

    await press("Next");
    expect(range()).toBe("51–60 of 60 detections");
    expect(firstRow()).toContain("Detection 50");
    expect(refreshes()).toHaveLength(1);
    expect(banner()).toBeUndefined();
  });

  it("refreshes again when the tab is opened again", async () => {
    await press("Auth security");
    await press("Auth events");
    await press("Auth security");
    expect(refreshes()).toHaveLength(2);
  });

  it("says a refresh failed and still shows the stored detections", async () => {
    refreshAnswer = () => json({ statusCode: 502, message: "Sentinel answered 500." }, 502);
    await press("Auth security");

    expect(banner()).toBe(
      "Auth security could not be refreshed. Sentinel answered 500. These are the detections stored earlier.",
    );
    expect(firstRow()).toContain("Detection 0");

    await press("Next");
    expect(banner()).toContain("could not be refreshed");
  });

  it("ignores an earlier refresh that fails after the tab was left", async () => {
    let fail = () => {};
    refreshAnswer = () =>
      new Promise((resolve) => {
        fail = () => resolve(json({ message: "Sentinel answered 500." }, 502));
      });
    await press("Auth security");
    await press("Auth events");
    refreshAnswer = () => new Response(null, { status: 204 });
    await press("Auth security");
    fail();
    await settle();
    expect(banner()).toBeUndefined();
    expect(firstRow()).toContain("Detection 0");
  });

  it("drops the message when another table opens", async () => {
    refreshAnswer = () => json({ statusCode: 502, message: "Sentinel answered 500." }, 502);
    await press("Auth security");
    await press("Auth events");
    expect(banner()).toBeUndefined();
  });

  it("goes back to login when the session has ended, not to a refresh message", async () => {
    refreshAnswer = () => json({ statusCode: 401, message: "Unauthorized" }, 401);
    await press("Auth security");
    expect(sessionStorage.getItem("kit.admin.session")).toBeNull();
  });
});
