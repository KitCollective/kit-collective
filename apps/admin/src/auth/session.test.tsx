// @vitest-environment jsdom
import type { IdentityMe } from "@kit/api-contract";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { apiFetch } from "../api/client.js";
import {
  clearAuthenticatedBlobCache,
  loadAuthenticatedBlob,
  peekAuthenticatedBlob,
} from "../components/authenticated-image-cache.js";
import {
  clearClubSeasonDrillCache,
  peekClubSeasonDrill,
  putClubSeasonDrill,
} from "../pages/club-season-cache.js";
import { LoginPage } from "../pages/LoginPage.js";
import { AuthProvider, useAuth } from "./AuthProvider.js";
import { RequireAdmin } from "./RequireAdmin.js";

const STORAGE_KEY = "kit.admin.session";
const USER: IdentityMe = {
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
const EXPIRED = /session has ended/i;
const PHOTO = "/admin/collectors/u/jerseys/j/photos/p";

type Handler = (path: string, init: RequestInit) => Response | Promise<Response>;

let handler: Handler;
let requests: Array<{ path: string; method: string; authorization: string | null }>;
let host: HTMLElement;
let root: Root;
let auth: ReturnType<typeof useAuth>;

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });

function Workspace() {
  auth = useAuth();
  const { pathname, search } = useLocation();
  return (
    <p>
      workspace <span data-testid="address">{`${pathname}${search}`}</span>
    </p>
  );
}

async function settle() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

async function start(stored: string | null = "old-token", entry = "/") {
  if (stored) {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ token: stored, user: USER }));
  }
  await act(async () => {
    root.render(
      <AuthProvider>
        <MemoryRouter initialEntries={[entry]}>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route element={<RequireAdmin />}>
              <Route path="*" element={<Workspace />} />
            </Route>
          </Routes>
        </MemoryRouter>
      </AuthProvider>,
    );
  });
  await settle();
}

async function signInThroughForm() {
  await act(async () => {
    for (const [selector, value] of [
      ["#email", "staff@example.com"],
      ["#password", "a-password"],
    ] as const) {
      const input = host.querySelector<HTMLInputElement>(selector);
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, value);
      input?.dispatchEvent(new Event("input", { bubbles: true }));
    }
  });
  await act(async () => {
    host.querySelector("form")?.requestSubmit();
  });
  await settle();
}

async function fillCaches(token: string) {
  await loadAuthenticatedBlob(PHOTO, token);
  putClubSeasonDrill({
    clubId: "c",
    seasonId: "s",
    clubLabel: "AC Milan",
    seasonLabel: "2025/26",
    squadCount: 0,
    kits: [],
  });
  expect(peekAuthenticatedBlob(PHOTO, token)).not.toBeNull();
}

function expectCachesEmpty(token: string) {
  expect(peekAuthenticatedBlob(PHOTO, token)).toBeNull();
  expect(peekClubSeasonDrill("c", "s")).toBeNull();
}

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  URL.createObjectURL = () => "blob:photo";
  URL.revokeObjectURL = () => undefined;
  requests = [];
  handler = (path) => (path.endsWith("/photos/p") ? new Response("x") : json(200, USER));
  vi.stubGlobal("fetch", async (input: string, init: RequestInit = {}) => {
    const path = new URL(input).pathname.replace(/^\/v1/, "");
    requests.push({
      path,
      method: init.method ?? "GET",
      authorization: new Headers(init.headers).get("authorization"),
    });
    return handler(path, init);
  });
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  sessionStorage.clear();
  clearAuthenticatedBlobCache();
  clearClubSeasonDrillCache();
  vi.unstubAllGlobals();
});

describe("session that ends on the server", () => {
  it("returns to login with a Banner, forgets the Bearer and clears the caches", async () => {
    await start();
    expect(host.textContent).toContain("workspace");
    await fillCaches("old-token");

    handler = () => json(401, { message: "Unauthorized", statusCode: 401 });
    await act(async () => {
      await Promise.allSettled([
        apiFetch("/admin/collectors", { token: "old-token" }),
        apiFetch("/admin/auth/events", { token: "old-token" }),
      ]);
    });

    expect(host.querySelector("[role=alert]")?.textContent).toMatch(EXPIRED);
    expect(sessionStorage.getItem(STORAGE_KEY)).toBeNull();
    expectCachesEmpty("old-token");
  });

  it("notices it on an image as well", async () => {
    await start();
    handler = () => new Response(null, { status: 401 });

    await act(async () => {
      await loadAuthenticatedBlob(PHOTO, "old-token").catch(() => undefined);
    });

    expect(host.querySelector("[role=alert]")?.textContent).toMatch(EXPIRED);
  });

  it("says so when a stored Bearer is refused at start", async () => {
    handler = () => json(401, { message: "Unauthorized" });
    await start();

    expect(host.querySelector("[role=alert]")?.textContent).toMatch(EXPIRED);
  });

  it("drops the Banner after signing in, and a late 401 from the old Bearer ends nothing", async () => {
    await start();
    handler = () => json(401, {});
    await act(async () => {
      await apiFetch("/admin/collectors", { token: "old-token" }).catch(() => undefined);
    });

    handler = () => json(200, { accessToken: "new-token", user: USER });
    await signInThroughForm();
    expect(host.textContent).toContain("workspace");

    handler = () => json(401, {});
    await act(async () => {
      await apiFetch("/admin/collectors", { token: "old-token" }).catch(() => undefined);
    });
    expect(host.textContent).toContain("workspace");
    expect(auth.token).toBe("new-token");
  });

  it("returns to the same view, with its search and page, after signing in", async () => {
    await start("old-token", "/collectors?table=jersey&q=milan&page=2");
    handler = () => json(401, {});
    await act(async () => {
      await apiFetch("/admin/collectors", { token: "old-token" }).catch(() => undefined);
    });
    handler = () => json(200, { accessToken: "new-token", user: USER });
    await signInThroughForm();
    expect(host.querySelector('[data-testid="address"]')?.textContent).toBe(
      "/collectors?table=jersey&q=milan&page=2",
    );
  });

  it("does not treat a wrong password as an ended session", async () => {
    handler = () => json(401, { message: "Unauthorized" });
    await start(null);
    await signInThroughForm();

    expect(host.textContent).toContain("Invalid email or password");
    expect(host.textContent).not.toMatch(EXPIRED);
  });

  it("keeps the session on any other refusal", async () => {
    await start();
    handler = () => json(403, { message: "Forbidden" });
    await act(async () => {
      await apiFetch("/admin/collectors", { token: "old-token" }).catch(() => undefined);
    });

    expect(host.textContent).toContain("workspace");
  });
});

describe("sign out", () => {
  it.each([
    ["the server agrees", () => new Response(null, { status: 204 })],
    ["the server refuses", () => json(401, { message: "Unauthorized" })],
    ["the server cannot be reached", () => Promise.reject(new TypeError("Failed to fetch"))],
  ] as const)("revokes the Bearer and leaves nothing behind when %s", async (_name, answer) => {
    await start();
    await fillCaches("old-token");
    requests = [];
    handler = answer;

    await act(async () => auth.logout());
    await settle();

    expect(requests).toEqual([
      { path: "/identity/logout", method: "POST", authorization: "Bearer old-token" },
    ]);
    expect(sessionStorage.getItem(STORAGE_KEY)).toBeNull();
    expect(host.querySelector("form")).not.toBeNull();
    expect(host.textContent).not.toMatch(EXPIRED);
    expectCachesEmpty("old-token");
  });

  it("does not keep an image that arrives after it", async () => {
    await start();
    let arrive: (response: Response) => void = () => undefined;
    handler = (path) =>
      path.endsWith("/photos/p")
        ? new Promise<Response>((resolve) => {
            arrive = resolve;
          })
        : new Response(null, { status: 204 });
    const loading = loadAuthenticatedBlob(PHOTO, "old-token").catch(() => undefined);

    await act(async () => auth.logout());
    arrive(new Response("x"));
    await loading;

    expect(peekAuthenticatedBlob(PHOTO, "old-token")).toBeNull();
  });
});
