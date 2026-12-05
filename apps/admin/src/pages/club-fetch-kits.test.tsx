// @vitest-environment jsdom
import type { AdminKitFetchRun, IdentityMe } from "@kit/api-contract";
import { act, StrictMode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider } from "../auth/AuthProvider.js";
import { ClubDrillPage } from "./ClubDrillPage.js";
import { clearClubSeasonDrillCache } from "./club-season-cache.js";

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

const A = "00000000-0000-4000-9000-00000000000a";
const B = "00000000-0000-4000-9000-00000000000b";
const S1 = "00000000-0000-4000-9000-000000000051";
const S2 = "00000000-0000-4000-9000-000000000052";
const RUN = "00000000-0000-4000-9000-0000000000f1";
const NEXT_RUN = "00000000-0000-4000-9000-0000000000f2";

const startedAt = "2026-12-01T10:00:00.000Z";
const finishedAt = "2026-12-01T10:05:00.000Z";
const running = (id = RUN): AdminKitFetchRun => ({ id, state: "running", startedAt });
const succeeded = (id = RUN): AdminKitFetchRun => ({
  id,
  state: "succeeded",
  kitsUpserted: 2,
  photosWritten: 1,
  startedAt,
  finishedAt,
});
const failed = (id = RUN): AdminKitFetchRun => ({
  id,
  state: "failed",
  error: "Wayback refused",
  startedAt,
  finishedAt,
});

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

/** The newest run of a club and season, as `club/season`. */
let runs: Map<string, AdminKitFetchRun>;
let requests: string[];
/** The answers to a start and to a read of a run. */
let onStart: (key: string) => Response | Promise<Response>;
let onRead: (key: string) => Response | Promise<Response>;
let kits: number;
let host: HTMLElement;
let root: Root;
let router: ReturnType<typeof createMemoryRouter>;

function answer(path: string, method: string): Response | Promise<Response> {
  if (path === "/identity/me") {
    return json(STAFF);
  }
  const fetchKits = path.match(/^\/admin\/catalog\/clubs\/([^/]+)\/seasons\/([^/]+)\/kits\/fetch$/);
  if (fetchKits) {
    const key = `${fetchKits[1]}/${fetchKits[2]}`;
    return method === "POST" ? onStart(key) : onRead(key);
  }
  const drill = path.match(/^\/admin\/catalog\/club-seasons\/([^/]+)\/([^/]+)$/);
  if (drill) {
    return json({
      clubId: drill[1],
      seasonId: drill[2],
      clubLabel: "Club",
      seasonLabel: "2024/25",
      squadCount: 0,
      squad: [],
      kits: Array.from({ length: kits }, (_, index) => ({
        id: `00000000-0000-4000-9000-0000000001${index}0`,
        label: `Kit ${index}`,
        kitType: "home",
        variantCount: 0,
        hasPhoto: false,
      })),
    });
  }
  const club = path.match(/^\/admin\/catalog\/clubs\/([^/]+)$/);
  if (club) {
    return json({
      id: club[1],
      label: club[1] === A ? "Alpha" : "Beta",
      monogram: "CL",
      kind: "club",
      foundedOn: null,
      stadiumName: null,
      stadiumCapacity: null,
      websiteUrl: null,
      validFrom: null,
      validTo: null,
      seasons: [
        { id: S1, label: "2024/25" },
        { id: S2, label: "2023/24" },
      ],
      honours: [],
    });
  }
  throw new Error(`Unexpected request ${method} ${path}`);
}

/** Lets answers land. The poll's own pause does not pass. */
async function settle() {
  for (let turn = 0; turn < 8; turn += 1) {
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
  }
}

async function wait(ms: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
  await settle();
}

async function open(entry = `/stamdata/clubs/${A}?tab=jerseys`) {
  router = createMemoryRouter(
    [
      { path: "/stamdata/clubs/:clubId", element: <ClubDrillPage /> },
      { path: "/stamdata", element: <p>List</p> },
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

async function go(path: string) {
  await act(async () => router.navigate(path));
  await settle();
}

const sync = () => host.querySelector<HTMLButtonElement>(".icon-btn--sync");
const banner = () => host.querySelector(".banner-success, .banner-error")?.textContent ?? null;
const lastFetch = () => host.querySelector(".kit-fetch-last")?.textContent ?? null;
const seen = (part: string) => requests.filter((request) => request.includes(part)).length;
const polls = () => requests.filter((request) => /^GET .*\/kits\/fetch$/.test(request)).length;
const starts = () => seen("POST ");

async function fetchKits() {
  await act(async () => sync()?.click());
  await settle();
}

beforeEach(() => {
  vi.useFakeTimers();
  runs = new Map();
  requests = [];
  kits = 0;
  onStart = (key) => {
    runs.set(key, running());
    return json(running(), 202);
  };
  onRead = (key) => json({ run: runs.get(key) ?? null });
  clearClubSeasonDrillCache();
  sessionStorage.setItem(
    "kit.admin.session",
    JSON.stringify({ token: "staff-token", user: STAFF }),
  );
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("fetch", async (input: string, init?: RequestInit) => {
    const path = new URL(input, "http://localhost").pathname.replace(/^.*\/v1/, "");
    const method = init?.method ?? "GET";
    requests.push(`${method} ${path}`);
    const response = await answer(path, method);
    init?.signal?.throwIfAborted();
    return response;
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
  vi.useRealTimers();
});

describe("Fetch kits on the club page", () => {
  it("is busy from the start until the run ends, then shows the counts and the new kits", async () => {
    await open();
    expect(sync()?.getAttribute("aria-label")).toBe("Fetch kits");
    expect(sync()?.disabled).toBe(false);

    await fetchKits();
    expect(starts()).toBe(1);
    expect(sync()?.getAttribute("aria-label")).toBe("Fetching kits");
    expect(sync()?.getAttribute("aria-busy")).toBe("true");
    expect(sync()?.disabled).toBe(true);
    const drills = seen("/club-seasons/");

    await wait(9_000);
    expect(sync()?.getAttribute("aria-label")).toBe("Fetching kits");
    expect(seen("/club-seasons/")).toBe(drills);

    runs.set(`${A}/${S1}`, succeeded());
    kits = 2;
    await wait(3_000);
    expect(banner()).toBe("Fetched 2 kits (1 photos).");
    expect(seen("/club-seasons/")).toBe(drills + 1);
    expect(host.textContent).toContain("Kit 1");
    expect(sync()?.disabled).toBe(false);
  });

  it("polls only while the run is running, one read at a time", async () => {
    await open();
    await wait(30_000);
    const before = polls();
    await fetchKits();
    await wait(9_000);
    expect(polls() - before).toBeGreaterThanOrEqual(3);
    expect(polls() - before).toBeLessThanOrEqual(5);

    let release = () => {};
    onRead = () =>
      new Promise((resolve) => {
        release = () => resolve(json({ run: succeeded() }));
      });
    const slow = polls();
    await wait(30_000);
    expect(polls()).toBe(slow + 1);
    release();
    await settle();
    const ended = polls();
    await wait(30_000);
    expect(polls()).toBe(ended);
  });

  it("does not poll before a start", async () => {
    await open();
    const before = polls();
    await wait(60_000);
    expect(polls()).toBe(before);
  });

  it("shows why a run failed, and can be started again", async () => {
    await open();
    await fetchKits();
    runs.set(`${A}/${S1}`, failed());
    await wait(3_000);
    expect(banner()).toBe("Wayback refused");
    expect(sync()?.disabled).toBe(false);

    await fetchKits();
    expect(starts()).toBe(2);
    expect(banner()).toBeNull();
  });

  it("shows why a start was refused, and does not poll", async () => {
    onStart = () => json({ message: "Club has no Transfermarkt id" }, 422);
    await open();
    await fetchKits();
    expect(banner()).toBe("Club has no Transfermarkt id");
    expect(sync()?.disabled).toBe(false);
    const before = polls();
    await wait(30_000);
    expect(polls()).toBe(before);
  });

  it("sends one start for two clicks", async () => {
    let release = () => {};
    onStart = (key) =>
      new Promise((resolve) => {
        release = () => {
          runs.set(key, running());
          resolve(json(running(), 202));
        };
      });
    await open();
    await act(async () => {
      sync()?.click();
      sync()?.click();
    });
    await settle();
    expect(sync()?.disabled).toBe(true);
    release();
    await settle();
    expect(starts()).toBe(1);
  });

  it("shows the run again after leaving and reopening", async () => {
    await open();
    await fetchKits();
    await go("/stamdata");
    const left = polls();
    await wait(30_000);
    expect(polls()).toBe(left);

    await go(`/stamdata/clubs/${A}?tab=jerseys`);
    expect(sync()?.getAttribute("aria-label")).toBe("Fetching kits");
    runs.set(`${A}/${S1}`, succeeded());
    kits = 2;
    await wait(3_000);
    expect(banner()).toBe("Fetched 2 kits (1 photos).");
    expect(host.textContent).toContain("Kit 1");
  });

  it.each([
    ["succeeded", succeeded(), /^Last fetch .*2026.*: 2 kits \(1 photos\)\.$/],
    ["failed", failed(), /^Last fetch .*2026.*: Wayback refused$/],
  ])("names a run that %s while nobody watched, without a banner", async (_state, run, line) => {
    runs.set(`${A}/${S1}`, run);
    await open();
    expect(lastFetch()).toMatch(line);
    expect(banner()).toBeNull();
    expect(sync()?.disabled).toBe(false);
  });

  it("does not repeat the banner beside the table", async () => {
    await open();
    await fetchKits();
    expect(lastFetch()).toBeNull();
    runs.set(`${A}/${S1}`, succeeded());
    await wait(3_000);
    expect(banner()).not.toBeNull();
    expect(lastFetch()).toBeNull();
  });

  it("keeps the club's season free to choose, and shows another season's own run", async () => {
    await open();
    await fetchKits();
    // The season is the shared Select's trigger (ticket 53).
    const select = host.querySelector<HTMLButtonElement>("#club-season");
    expect(select?.disabled).toBe(false);

    await go(`/stamdata/clubs/${A}?tab=jerseys&season=${S2}`);
    expect(sync()?.getAttribute("aria-label")).toBe("Fetch kits");
    expect(sync()?.disabled).toBe(false);

    runs.set(`${A}/${S1}`, succeeded());
    await wait(30_000);
    expect(banner()).toBeNull();
    await go(`/stamdata/clubs/${A}?tab=jerseys&season=${S1}`);
    expect(lastFetch()).toContain("2 kits");
  });

  it("drops a start that answers after another club was opened", async () => {
    let release = () => {};
    onStart = () =>
      new Promise((resolve) => {
        release = () => resolve(json({ message: "Refused" }, 422));
      });
    await open();
    await fetchKits();
    await go(`/stamdata/clubs/${B}?tab=jerseys`);
    expect(sync()?.disabled).toBe(false);
    release();
    await settle();
    expect(banner()).toBeNull();
  });

  it("drops a banner with its club", async () => {
    await open();
    await fetchKits();
    runs.set(`${A}/${S1}`, succeeded());
    await wait(3_000);
    expect(banner()).not.toBeNull();
    await go(`/stamdata/clubs/${B}?tab=jerseys`);
    expect(banner()).toBeNull();
  });

  it("goes on polling after a read that failed", async () => {
    await open();
    await fetchKits();
    onRead = () => json({ message: "It is down." }, 503);
    await wait(6_000);
    expect(sync()?.getAttribute("aria-label")).toBe("Fetching kits");

    runs.set(`${A}/${S1}`, succeeded());
    onRead = (key) => json({ run: runs.get(key) ?? null });
    await wait(3_000);
    expect(banner()).toBe("Fetched 2 kits (1 photos).");
  });

  it("ends when a newer run has taken over", async () => {
    await open();
    await fetchKits();
    runs.set(`${A}/${S1}`, running(NEXT_RUN));
    await wait(3_000);
    expect(sync()?.getAttribute("aria-label")).toBe("Fetching kits");
    runs.set(`${A}/${S1}`, succeeded(NEXT_RUN));
    await wait(3_000);
    expect(banner()).toBe("Fetched 2 kits (1 photos).");
  });

  it("stays usable when the run cannot be read", async () => {
    onRead = () => json({ message: "It is down." }, 503);
    await open();
    expect(sync()?.disabled).toBe(false);
    expect(host.textContent).toContain("No jerseys");
  });

  it("says that the last fetch could not be loaded, and does not poll for it", async () => {
    onRead = () => json({ message: "It is down." }, 503);
    await open();
    expect(lastFetch()).toBe("The last fetch could not be loaded.");
    const before = polls();
    await wait(30_000);
    expect(polls()).toBe(before);

    onRead = (key) => json({ run: runs.get(key) ?? null });
    await fetchKits();
    expect(lastFetch()).toBeNull();
  });

  it("shows a run that ended before it was first read", async () => {
    onStart = (key) => {
      runs.set(key, succeeded());
      return json(running(), 202);
    };
    await open();
    await fetchKits();
    expect(banner()).toBe("Fetched 2 kits (1 photos).");
  });

  it("takes a refusal away when the next start goes through", async () => {
    const goThrough = onStart;
    onStart = () => json({ message: "Refused" }, 422);
    await open();
    await fetchKits();
    expect(banner()).toBe("Refused");
    onStart = goThrough;
    await fetchKits();
    expect(banner()).toBeNull();
  });

  it("does not read the season again for a run that ended before", async () => {
    await open();
    const once = seen("/club-seasons/");
    await act(async () => root.unmount());
    root = createRoot(host);
    requests = [];
    runs.set(`${A}/${S1}`, succeeded());
    await open();
    expect(seen("/club-seasons/")).toBe(once);
  });

  it("leaves the last fetch out while another starts, and on Honours", async () => {
    runs.set(`${A}/${S1}`, succeeded());
    onStart = () => new Promise(() => {});
    await open(`/stamdata/clubs/${A}?tab=honours`);
    expect(lastFetch()).toBeNull();
    await go(`/stamdata/clubs/${A}?tab=players`);
    expect(lastFetch()).not.toBeNull();
    await fetchKits();
    expect(lastFetch()).toBeNull();
  });

  it.each([
    ["a refusal", () => json({ message: "Refused" }, 422)],
    ["a run", () => json(running(), 202)],
  ])("keeps the run of the club shown when %s of an earlier one lands", async (_name, late) => {
    let release = () => {};
    onStart = () =>
      new Promise((resolve) => {
        release = () => resolve(late());
      });
    runs.set(`${B}/${S1}`, running(NEXT_RUN));
    await open();
    await fetchKits();
    await go(`/stamdata/clubs/${B}?tab=jerseys`);
    expect(sync()?.getAttribute("aria-label")).toBe("Fetching kits");
    onRead = () => new Promise(() => {});
    release();
    await settle();
    expect(sync()?.getAttribute("aria-label")).toBe("Fetching kits");
  });

  describe("coming back before the other club has answered", () => {
    beforeEach(() => {
      onRead = (key) =>
        key.startsWith(B) ? new Promise(() => {}) : json({ run: runs.get(key) ?? null });
    });

    it("can start again, though the first start never answered", async () => {
      onStart = () => new Promise(() => {});
      await open();
      await fetchKits();
      await go(`/stamdata/clubs/${B}?tab=jerseys`);
      await go(`/stamdata/clubs/${A}?tab=jerseys`);
      expect(sync()?.disabled).toBe(false);
      await fetchKits();
      expect(starts()).toBe(2);
    });

    it("names a run that ended meanwhile, without a banner", async () => {
      await open();
      await fetchKits();
      await go(`/stamdata/clubs/${B}?tab=jerseys`);
      runs.set(`${A}/${S1}`, succeeded());
      await go(`/stamdata/clubs/${A}?tab=jerseys`);
      expect(lastFetch()).toContain("2 kits");
      expect(banner()).toBeNull();
    });
  });
});
