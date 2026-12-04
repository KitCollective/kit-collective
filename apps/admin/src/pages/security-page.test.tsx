// @vitest-environment jsdom
import type { AdminSignInRow, AuthSecurityDetection, IdentityMe } from "@kit/api-contract";
import { act, StrictMode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { createMemoryRouter, Outlet, RouterProvider } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider } from "../auth/AuthProvider.js";
import { ToastProvider } from "../components/Toast.js";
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

const ANNA = {
  id: "00000000-0000-4000-9000-000000000001",
  handle: "anna_kits",
  email: "anna@example.com",
};

const signIn = (index: number, over: Partial<AdminSignInRow> = {}): AdminSignInRow => ({
  id: `00000000-0000-4000-9100-${String(index).padStart(12, "0")}`,
  kind: "login",
  userId: ANNA.id,
  user: ANNA,
  provider: "google",
  device: "iPhone",
  address: "203.0.113.x",
  createdAt: "2026-11-01T10:05:00.000Z",
  ...over,
});

const detection = (
  index: number,
  over: Partial<AuthSecurityDetection> = {},
): AuthSecurityDetection => ({
  id: `00000000-0000-4000-9200-${String(index).padStart(12, "0")}`,
  kind: "credential_stuffing",
  userId: ANNA.id,
  user: ANNA,
  summary: `Detection ${index}`,
  severity: "high",
  state: "open",
  reviewedAt: null,
  detectedAt: "2026-11-05T10:00:00.000Z",
  ...over,
});

const REFRESH = "POST /admin/auth/security/refresh";
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

let requests: string[];
let reads: Record<string, URLSearchParams[]>;
let reviews: { path: string; body: unknown }[];
let revokes: string[];
let reviewAnswer: () => Response;
let refreshAnswer: () => Response | Promise<Response>;
let host: HTMLElement;
let root: Root;
let router: ReturnType<typeof createMemoryRouter>;

function page<T>(url: URL, total: number, row: (index: number) => T) {
  const offset = Number(url.searchParams.get("offset"));
  const limit = Number(url.searchParams.get("limit"));
  return Array.from({ length: Math.max(0, Math.min(limit, total - offset)) }, (_, index) =>
    row(offset + index),
  );
}

async function answer(method: string, url: URL, init?: RequestInit): Promise<Response> {
  const path = url.pathname.replace(/^.*\/v1/, "");
  if (path === "/identity/me") {
    return json(STAFF);
  }
  if (method === "POST" && path.endsWith("/sessions/revoke")) {
    revokes.push(path);
    return new Response(null, { status: 204 });
  }
  if (`${method} ${path}` === REFRESH) {
    return refreshAnswer();
  }
  if (method === "POST" && path.endsWith("/review")) {
    reviews.push({ path, body: JSON.parse(String(init?.body)) });
    return reviewAnswer();
  }
  reads[path] = [...(reads[path] ?? []), url.searchParams];
  if (path === "/admin/auth/events") {
    return json({
      total: 60,
      unfilteredTotal: 120,
      facets: {
        event: [
          { value: "failure", count: 10 },
          { value: "login", count: 50 },
        ],
        method: [
          { value: "google", count: 20 },
          { value: "none", count: 40 },
        ],
      },
      rows: page(url, 60, (index) =>
        index === 1
          ? signIn(index, {
              kind: "lockout",
              userId: null,
              user: null,
              provider: null,
              device: null,
              address: null,
            })
          : signIn(index),
      ),
    });
  }
  if (path === "/admin/auth/security") {
    return json({
      total: 30,
      unfilteredTotal: 40,
      facets: {
        severity: [
          { value: "high", count: 20 },
          { value: "none", count: 10 },
        ],
        state: [
          { value: "open", count: 25 },
          { value: "reviewed", count: 5 },
        ],
      },
      rows: page(url, 30, (index) =>
        index === 1
          ? detection(index, {
              userId: null,
              user: null,
              severity: null,
              state: "reviewed",
              reviewedAt: "2026-11-06T10:00:00.000Z",
            })
          : index === 2
            ? detection(index, {
                severity: "medium",
                userId: STAFF.id,
                user: { ...ANNA, id: STAFF.id, handle: "staff_one" },
              })
            : detection(index),
      ),
    });
  }
  throw new Error(`Unexpected request ${method} ${path}`);
}

async function settle() {
  for (let turn = 0; turn < 6; turn += 1) {
    await act(async () => {
      await new Promise((resolve) => setImmediate(resolve));
    });
  }
}

async function open(entry = "/security") {
  router = createMemoryRouter(
    [
      {
        element: (
          <ToastProvider>
            <Outlet />
          </ToastProvider>
        ),
        children: [
          { path: "/security", element: <SecurityPage /> },
          { path: "/collectors/:userId", element: <p>Collector page</p> },
          { path: "/audit", element: <p>Audit log</p> },
        ],
      },
    ],
    { initialEntries: [entry] },
  );
  await act(async () => {
    root.render(
      // StrictMode, as in main.tsx: effects run twice in development.
      <StrictMode>
        <AuthProvider>
          <RouterProvider router={router} />
        </AuthProvider>
      </StrictMode>,
    );
  });
  await settle();
}

const lastRead = (path: string) => {
  const list = (reads[path] ?? []).filter((params) => params.get("limit") !== "1");
  return list[list.length - 1];
};
const bodyRows = () => [...host.querySelectorAll<HTMLTableRowElement>("tbody tr[data-row]")];
const headers = () =>
  [...host.querySelectorAll("thead th")].map((th) => th.textContent?.replace(/[↑↓]/g, "").trim());
const button = (name: string) =>
  [...document.querySelectorAll<HTMLButtonElement>("button")].find(
    (element) => (element.getAttribute("aria-label") ?? element.textContent?.trim()) === name,
  );
const segment = (label: string) =>
  [...host.querySelectorAll<HTMLButtonElement>(".segmented-option")].find((option) =>
    option.textContent?.startsWith(label),
  );
const menuItem = (label: string) =>
  [...document.querySelectorAll<HTMLButtonElement>('[role="menuitem"]')].find(
    (item) => item.querySelector("span")?.textContent === label,
  );
const dialog = () => document.querySelector('[role="dialog"]');
const dialogButton = (label: string) =>
  [...document.querySelectorAll<HTMLButtonElement>('[role="dialog"] button')].find(
    (b) => b.textContent === label,
  );
const refreshes = () => requests.filter((request) => request === REFRESH);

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
  requests = [];
  reads = {};
  reviews = [];
  revokes = [];
  reviewAnswer = () => new Response(null, { status: 204 });
  refreshAnswer = () => new Response(null, { status: 204 });
  sessionStorage.setItem(
    "kit.admin.session",
    JSON.stringify({ token: "staff-token", user: STAFF }),
  );
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("fetch", (input: string, init?: RequestInit) => {
    const url = new URL(input, "http://localhost");
    const method = init?.method ?? "GET";
    requests.push(`${method} ${url.pathname.replace(/^.*\/v1/, "")}`);
    return answer(method, url, init);
  });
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

describe("Security: Sign-ins (ticket 49)", () => {
  it("shows who, event, method, device, the masked address and when", async () => {
    await open();
    expect(headers()).toEqual(["Who", "Event", "Method", "Device", "Address", "When", ""]);
    const [first, unknown] = bodyRows();
    expect(first?.querySelector(".data-table-primary")?.textContent).toBe("anna_kits");
    expect(first?.querySelector(".data-table-meta")?.textContent).toBe("anna@example.com");
    expect(first?.textContent).toContain("Login");
    expect(first?.textContent).toContain("Google");
    expect(first?.textContent).toContain("iPhone");
    expect(first?.textContent).toContain("203.0.113.x");
    expect(first?.textContent).toContain("2026-11-01 10:05");
    expect(unknown?.querySelector(".data-table-primary")?.textContent).toBe("No account");
    expect(unknown?.textContent).toContain("Lockout");
    expect(unknown?.textContent).not.toContain("Google");
  });

  it("reads 25 at a time and says how many match out of all", async () => {
    await open();
    expect(lastRead("/admin/auth/events")?.get("limit")).toBe("25");
    expect(host.querySelector(".record-count")?.textContent).toBe("1–25 of 60 · filtered from 120");
    await click(button("Next"));
    expect(lastRead("/admin/auth/events")?.get("offset")).toBe("25");
  });

  it("shows each view with its count and does not refresh Sentinel for Sign-ins", async () => {
    await open();
    expect(
      [...host.querySelectorAll(".segmented-option")].map((option) => option.textContent),
    ).toEqual(["Sign-ins120", "Detections40"]);
    expect(segment("Sign-ins")?.getAttribute("aria-pressed")).toBe("true");
    expect(refreshes()).toHaveLength(0);
  });

  it("filters by event and method with counts, in the address, from page one", async () => {
    await open("/security?page=2");
    await click(button("Filter"));
    expect(
      [...document.querySelectorAll('[role="menu"] button')].map((item) => item.textContent),
    ).toEqual(["Event", "Method"]);
    await click(button("Event"));
    expect(
      [...document.querySelectorAll('[role="menuitemcheckbox"]')].map((item) => item.textContent),
    ).toEqual(["Failure10", "Login50"]);
    await click(button("Failure10"));
    expect(lastRead("/admin/auth/events")?.getAll("event")).toEqual(["failure"]);
    expect(lastRead("/admin/auth/events")?.get("offset")).toBe("0");
    expect(router.state.location.search).toContain("event=failure");
  });

  it("reads the method filter from the address, dropping values it cannot have", async () => {
    await open("/security?method=none,google,apple");
    expect(lastRead("/admin/auth/events")?.getAll("method")).toEqual(["none", "google"]);
    await click(button("Method: No provider, Google"));
    expect(
      [...document.querySelectorAll('[role="menuitemcheckbox"]')].map((item) => item.textContent),
    ).toEqual(["Google20", "No provider40"]);
  });

  it("searches who and sorts by when and who", async () => {
    await open("/security?q=anna&sort=who&direction=asc");
    expect(lastRead("/admin/auth/events")?.get("q")).toBe("anna");
    expect(lastRead("/admin/auth/events")?.get("sort")).toBe("who");
    expect(lastRead("/admin/auth/events")?.get("direction")).toBe("asc");
    const sortWhen = [...host.querySelectorAll<HTMLButtonElement>(".data-table-sort")].find((b) =>
      b.textContent?.startsWith("When"),
    );
    await click(sortWhen);
    expect(lastRead("/admin/auth/events")?.get("sort")).toBe("when");
  });

  it("opens the Collector from a row, and not from one without an account", async () => {
    await open();
    await click(bodyRows()[1]?.querySelector("td"));
    expect(router.state.location.pathname).toBe("/security");
    await click(bodyRows()[0]?.querySelector("td"));
    expect(router.state.location.pathname).toBe(`/collectors/${ANNA.id}`);
  });
});

describe("Security: Detections (ticket 49)", () => {
  it("refreshes Sentinel when the view opens, then shows what, who, severity, state", async () => {
    await open();
    await click(segment("Detections"));
    expect(router.state.location.search).toBe("?view=detections");
    expect(refreshes()).toHaveLength(1);
    const reads = requests.filter((request) => request !== "GET /admin/auth/events");
    expect(reads.slice(reads.indexOf(REFRESH), reads.indexOf(REFRESH) + 2)).toEqual([
      REFRESH,
      "GET /admin/auth/security",
    ]);
    expect(headers()).toEqual(["What", "Who", "Severity", "State", "Detected", ""]);
    const [open0, reviewed, medium] = bodyRows();
    expect(open0?.querySelector(".data-table-primary")?.textContent).toBe("Detection 0");
    expect(open0?.textContent).toContain("credential_stuffing");
    expect(open0?.textContent).toContain("anna_kits");
    expect(open0?.querySelector(".status-pill--danger")?.textContent).toBe("High");
    expect(open0?.textContent).toContain("Open");
    expect(medium?.querySelector(".status-pill--warning")?.textContent).toBe("Medium");
    expect(reviewed?.textContent).toContain("Reviewed");
    expect(reviewed?.textContent).toContain("Unrated");
    expect(reviewed?.textContent).toContain("No account");
    expect(reviewed?.querySelector(".status-pill--danger, .status-pill--warning")).toBeNull();
  });

  it("filters by severity and state with counts", async () => {
    await open("/security?view=detections");
    await click(button("Filter"));
    await click(button("State"));
    expect(
      [...document.querySelectorAll('[role="menuitemcheckbox"]')].map((item) => item.textContent),
    ).toEqual(["Open25", "Reviewed5"]);
    await click(button("Open25"));
    expect(lastRead("/admin/auth/security")?.getAll("state")).toEqual(["open"]);
  });

  it("reads severity and its sort from the address", async () => {
    await open("/security?view=detections&severity=none,critical&sort=severity&direction=desc");
    const read = lastRead("/admin/auth/security");
    expect(read?.getAll("severity")).toEqual(["none"]);
    expect([read?.get("sort"), read?.get("direction")]).toEqual(["severity", "desc"]);
    await click(button("Severity: Unrated"));
    expect(
      [...document.querySelectorAll('[role="menuitemcheckbox"]')].map((item) => item.textContent),
    ).toEqual(["High20", "Unrated10"]);
  });

  it("refreshes once per opening of the view, not per page", async () => {
    await open("/security?view=detections");
    await click(button("Next"));
    expect(lastRead("/admin/auth/security")?.get("offset")).toBe("25");
    expect(refreshes()).toHaveLength(1);
    await click(segment("Sign-ins"));
    await click(segment("Detections"));
    expect(refreshes()).toHaveLength(2);
  });

  it("switching views clears the other view's search, sort and filters", async () => {
    await open("/security?q=anna&event=login&sort=who&page=2");
    await click(segment("Detections"));
    expect(router.state.location.search).toBe("?view=detections");
  });

  it("says a refresh failed and still shows the stored detections", async () => {
    refreshAnswer = () => json({ statusCode: 502, message: "Sentinel answered 500." }, 502);
    await open("/security?view=detections");
    expect(host.querySelector(".banner-error")?.textContent).toBe(
      "Auth security could not be refreshed. Sentinel answered 500. These are the detections stored earlier.",
    );
    expect(bodyRows()).toHaveLength(25);
    await click(segment("Sign-ins"));
    expect(host.querySelector(".banner-error")).toBeNull();
  });

  it("goes back to login when the session has ended during a refresh", async () => {
    refreshAnswer = () => json({ statusCode: 401, message: "Unauthorized" }, 401);
    await open("/security?view=detections");
    expect(sessionStorage.getItem("kit.admin.session")).toBeNull();
  });

  it("keeps a detection's actions in its menu, unavailable ones with their reason", async () => {
    await open("/security?view=detections");
    await click(button("Actions for Detection 0"));
    expect(
      [...document.querySelectorAll('[role="menuitem"]')].map(
        (item) => item.querySelector("span")?.textContent,
      ),
    ).toEqual([
      "Mark reviewed",
      "Open collector",
      "Staff actions in the audit log",
      "Revoke sessions",
    ]);
    expect(menuItem("Revoke sessions")?.className).toContain("menu-item--danger");
    await click(button("Actions for Detection 0"));

    await click(button("Actions for Detection 1"));
    expect(menuItem("Mark reviewed")?.getAttribute("aria-disabled")).toBe("true");
    expect(menuItem("Mark reviewed")?.textContent).toContain("Already reviewed.");
    expect(menuItem("Open collector")?.getAttribute("aria-disabled")).toBe("true");
    expect(menuItem("Revoke sessions")?.textContent).toContain(
      "This detection names no collector.",
    );
    await click(button("Actions for Detection 1"));

    await click(button("Actions for Detection 2"));
    expect(menuItem("Revoke sessions")?.textContent).toContain(
      "You cannot end your own sessions here.",
    );
  });

  it("marks a detection reviewed through the Sheet with a reason, then reads the list again", async () => {
    await open("/security?view=detections");
    const before = (reads["/admin/auth/security"] ?? []).length;
    await click(button("Actions for Detection 0"));
    await click(menuItem("Mark reviewed"));
    expect(dialog()?.textContent).toContain("Mark this detection reviewed?");
    expect(dialog()?.textContent).toContain("@anna_kits");
    expect(dialogButton("Mark reviewed")?.disabled).toBe(true);
    await type(
      document.querySelector<HTMLTextAreaElement>('[role="dialog"] textarea'),
      " Known VPN ",
    );
    await click(dialogButton("Mark reviewed"));
    expect(reviews).toEqual([
      { path: `/admin/auth/security/${detection(0).id}/review`, body: { reason: "Known VPN" } },
    ]);
    expect(dialog()).toBeNull();
    expect(host.querySelector(".toast")?.textContent).toContain("Detection marked reviewed.");
    expect(host.querySelector(".toast a")?.getAttribute("href")).toBe(
      `/audit?audit_action=auth_detection.reviewed&audit_target=auth_detection&audit_target_id=${detection(0).id}`,
    );
    expect((reads["/admin/auth/security"] ?? []).length).toBeGreaterThan(before);
    expect(refreshes()).toHaveLength(1);
  });

  it("keeps the Sheet open with the answer when the detection was reviewed meanwhile", async () => {
    reviewAnswer = () =>
      json({ statusCode: 409, message: "This detection is already reviewed." }, 409);
    await open("/security?view=detections");
    await click(button("Actions for Detection 0"));
    await click(menuItem("Mark reviewed"));
    await type(document.querySelector<HTMLTextAreaElement>('[role="dialog"] textarea'), "Seen");
    await click(dialogButton("Mark reviewed"));
    expect(dialog()?.querySelector(".banner-error")?.textContent).toBe(
      "This detection is already reviewed.",
    );
    expect(host.querySelector(".toast")).toBeNull();
  });

  it("revokes the Collector's sessions from the row with the existing revoke", async () => {
    await open("/security?view=detections");
    await click(button("Actions for Detection 0"));
    await click(menuItem("Revoke sessions"));
    expect(dialog()?.textContent).toContain("Revoke this collector’s sessions?");
    expect(dialog()?.textContent).toContain("@anna_kits");
    await click(dialogButton("Revoke sessions"));
    expect(revokes).toEqual([`/admin/collectors/${ANNA.id}/sessions/revoke`]);
    expect(host.querySelector(".toast a")?.getAttribute("href")).toBe(
      `/audit?audit_action=sessions.revoked&audit_target=user&audit_target_id=${ANNA.id}`,
    );
  });

  it("opens the Staff actions on a detection in the audit log", async () => {
    await open("/security?view=detections");
    await click(button("Actions for Detection 0"));
    await click(menuItem("Staff actions in the audit log"));
    expect(`${router.state.location.pathname}${router.state.location.search}`).toBe(
      `/audit?audit_target=auth_detection&audit_target_id=${detection(0).id}`,
    );
  });
});
