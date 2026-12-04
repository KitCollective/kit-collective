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

const LABELS = 120;
const id = (index: number) => `00000000-0000-4000-9000-${String(index).padStart(12, "0")}`;

type Improve = { id: string; fingerprint: string; status: string };

const improveRow = (row: Improve) => ({
  ...row,
  kind: "seed",
  count: 1,
  suggested: {},
  selected: {},
  lastSeenAt: "2026-01-01T00:00:00.000Z",
});

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });

let requests: string[];
let improves: Improve[];
let refuse: ((target: Improve) => Response) | null;
let host: HTMLElement;
let root: Root;

const window = <T,>(url: URL, rows: T[]) => {
  const offset = Number(url.searchParams.get("offset") ?? 0);
  return rows.slice(offset, offset + Number(url.searchParams.get("limit") ?? 50));
};

function answer(method: string, url: URL): Response {
  const path = url.pathname.replace(/^.*\/v1/, "");
  switch (`${method} ${path}`) {
    case "GET /identity/me":
      return json(STAFF);
    case "GET /admin/collectors":
      return json({ total: 0, rows: [] });
    case "GET /admin/vision/labels":
      return json({
        total: LABELS,
        acceptedCount: 40,
        labelledCount: LABELS,
        hitRateCaption: `40 / ${LABELS}`,
        rows: window(
          url,
          Array.from({ length: LABELS }, (_, index) => ({
            jobId: id(index),
            createdAt: "2026-01-01T00:00:00.000Z",
            class: "accepted",
            userAction: null,
            suggested: { clubLabel: `Club ${index}` },
            selected: {},
            fieldHits: {
              side: false,
              season: false,
              type: false,
              catalogKitId: false,
              player: false,
              patch: false,
            },
            photoKeys: [],
          })),
        ),
      });
    case "GET /admin/vision/improve":
      return json({ total: improves.length, rows: window(url, improves).map(improveRow) });
    default: {
      const decision = path.match(/^\/admin\/vision\/improve\/(.+)\/(apply|dismiss)$/);
      const target = improves.find((row) => row.id === decision?.[1]);
      if (!decision || !target) {
        throw new Error(`Unexpected request ${method} ${path}`);
      }
      if (refuse) {
        return refuse(target);
      }
      improves = improves.filter((row) => row !== target);
      return json(improveRow({ ...target, status: "noted" }));
    }
  }
}

async function settle() {
  for (let turn = 0; turn < 3; turn += 1) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  }
}

const button = (name: string) =>
  [...host.querySelectorAll("button")].find(
    (element) => (element.getAttribute("aria-label") ?? element.textContent?.trim()) === name,
  );

async function press(name: string) {
  const target = button(name);
  if (!target) {
    throw new Error(`No button ${name}`);
  }
  await act(async () => target.click());
  await settle();
}

const range = () => host.querySelector(".table-pagination .record-count")?.textContent;
const firstRow = () => host.querySelector("tbody tr")?.textContent;
const banner = () => host.querySelector(".banner-error")?.textContent;
const propose = (count: number) =>
  Array.from({ length: count }, (_, index) => ({
    id: id(index),
    fingerprint: `seed-${index}`,
    status: "proposed",
  }));

beforeEach(async () => {
  requests = [];
  improves = propose(60);
  refuse = null;
  sessionStorage.setItem(
    "kit.admin.session",
    JSON.stringify({ token: "staff-token", user: STAFF }),
  );
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("fetch", async (input: string, init?: RequestInit) => {
    const url = new URL(input, "http://localhost");
    requests.push(`${url.pathname.replace(/^.*\/v1/, "")}${url.search}`);
    return answer(init?.method ?? "GET", url);
  });
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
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

describe("Vision labels", () => {
  it("pages to the end and keeps the hit rate", async () => {
    await press("Vision labels");
    expect(range()).toBe("1–50 of 120 vision labels");
    expect(host.querySelector(".toolbar .record-count")?.textContent).toBe("Hit rate 40 / 120");

    await press("Next");
    await press("Next");
    expect(range()).toBe("101–120 of 120 vision labels");
    expect(firstRow()).toContain("Club 100");
    expect(button("Next")?.disabled).toBe(true);
  });

  it("starts at the first page when a filter changes, with one read", async () => {
    await press("Vision labels");
    await press("Next");
    requests = [];
    await press("Alias");
    expect(requests).toEqual(["/admin/vision/labels?limit=50&offset=0&class=alias"]);

    await press("Next");
    requests = [];
    await press("All classes");
    expect(requests).toEqual(["/admin/vision/labels?limit=50&offset=0"]);

    await press("Next");
    requests = [];
    await press("Edited");
    expect(requests).toEqual(["/admin/vision/labels?limit=50&offset=0&user_action=edited"]);
  });
});

describe("Vision improve", () => {
  it("pages to the end", async () => {
    await press("Vision improve");
    expect(range()).toBe("1–50 of 60 vision improve");
    await press("Next");
    expect(range()).toBe("51–60 of 60 vision improve");
    expect(firstRow()).toContain("seed-50");
  });

  it("fills the page from the server after a decision", async () => {
    await press("Vision improve");
    await press("Apply seed-0");
    // A decision is confirmed in the Sheet since ticket 42, and ends in a toast.
    await press("Apply");
    expect(host.querySelector('[role="dialog"]')).toBeNull();
    expect(host.querySelector(".toast > span")?.textContent).toBe("Proposal applied.");
    expect(host.querySelector(".toast a")?.getAttribute("href")).toContain(
      "audit_action=vision_improve.applied&audit_target=vision_improve&audit_target_id=",
    );
    expect(range()).toBe("1–50 of 59 vision improve");
    expect(host.querySelectorAll("tbody tr")).toHaveLength(50);
    expect(button("Dismiss seed-50")).toBeDefined();
  });

  it("goes back a page when the last row on it is decided", async () => {
    improves = propose(51);
    await press("Vision improve");
    await press("Next");
    await press("Dismiss seed-50");
    await press("Dismiss");
    expect(range()).toBe("1–50 of 50 vision improve");
    expect(firstRow()).toContain("seed-0");
  });

  it("says why a decision was refused and drops the row someone else decided", async () => {
    refuse = (target) => {
      improves = improves.filter((row) => row !== target);
      return json({ statusCode: 409, message: "This Vision improve is already applied." }, 409);
    };
    await press("Vision improve");
    await press("Dismiss seed-0");
    await press("Dismiss");
    // The Sheet stays open with the answer (ticket 42).
    expect(host.querySelector('[role="dialog"] .banner-error')?.textContent).toBe(
      "This Vision improve is already applied.",
    );
    expect(banner()).toBe("This Vision improve is already applied.");
    expect(button("Dismiss seed-0")).toBeUndefined();
    expect(range()).toBe("1–50 of 59 vision improve");

    await press("Vision labels");
    expect(banner()).toBeUndefined();
  });

  it("offers Apply and Dismiss only on a proposed row", async () => {
    improves = [
      { id: id(0), fingerprint: "open", status: "proposed" },
      { id: id(1), fingerprint: "closed", status: "dismissed" },
    ];
    await press("Vision improve");
    expect(button("Apply open")).toBeDefined();
    expect(host.textContent).toContain("closed");
    expect(button("Apply closed")).toBeUndefined();
    expect(button("Dismiss closed")).toBeUndefined();
  });
});
