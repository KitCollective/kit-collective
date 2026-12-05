// @vitest-environment jsdom
import type { AdminFindResult, AdminReportRow, IdentityMe } from "@kit/api-contract";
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
import { AdminShell } from "./AdminShell.js";
import { FIND_PAUSE_MS } from "./Find.js";
import { PLACES } from "./places.js";

const STAFF: IdentityMe = {
  id: "00000000-0000-4000-8000-000000000001",
  email: "staff.one@example.com",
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

const COLLECTOR = "00000000-0000-4000-8000-0000000000c1";
const STAFF_ID = "00000000-0000-4000-8000-0000000000c2";
const JERSEY = "00000000-0000-4000-8000-0000000000a1";
const REPORT = "00000000-0000-4000-8000-0000000000b1";
const CLUB = "00000000-0000-4000-8000-0000000000d1";
const NATIONAL = "00000000-0000-4000-8000-0000000000d2";
const KIT = "00000000-0000-4000-8000-0000000000e1";
const PLAYER = "00000000-0000-4000-8000-0000000000f1";

const EMPTY: AdminFindResult = {
  collectors: [],
  jerseys: [],
  reports: [],
  teams: [],
  kits: [],
  players: [],
};

/** One record of each kind, as `GET /admin/find?q=co` answers. */
const FOUND: AdminFindResult = {
  collectors: [
    { id: COLLECTOR, handle: "cora", email: "cora@example.com", role: "user" },
    { id: STAFF_ID, handle: "colin", email: "colin@example.com", role: "admin" },
  ],
  jerseys: [
    {
      id: JERSEY,
      userId: COLLECTOR,
      sideLabel: "Copenhagen",
      seasonLabel: "2023/24",
      type: "home",
      photoPath: "/admin/collectors/c/jerseys/j/photos/p?variant=grid",
    },
  ],
  reports: [
    {
      id: REPORT,
      status: "open",
      reason: "Copied photos",
      reported: { id: COLLECTOR, handle: "cora" },
    },
  ],
  teams: [
    {
      id: CLUB,
      entityType: "club",
      label: "Copenhagen",
      monogram: "CO",
      countryLabel: "Denmark",
      countryCode: "DK",
    },
    {
      id: NATIONAL,
      entityType: "national_team",
      label: "Colombia",
      monogram: "CO",
      countryLabel: "Colombia",
      countryCode: "CO",
    },
  ],
  kits: [
    { id: KIT, sideLabel: "Copenhagen", seasonLabel: "2023/24", type: "away", variant: "Cup" },
  ],
  players: [{ id: PLAYER, label: "Cole Palmer", monogram: "CP" }],
};

let finds: string[] = [];
let unexpected: string[] = [];
/** Answers held back until the test lets them go. */
let held: Array<() => void> = [];
let answers: Record<string, AdminFindResult | "fail"> = {};
let host: HTMLElement;
let root: Root;
let router: ReturnType<typeof createMemoryRouter>;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

async function answer(url: URL): Promise<Response> {
  const path = url.pathname.replace(/^.*\/v1/, "");
  if (path === "/identity/me") {
    return json(STAFF);
  }
  if (path === "/admin/reports") {
    return json({ total: 0, rows: [] satisfies AdminReportRow[] });
  }
  if (path === "/admin/find") {
    const q = url.searchParams.get("q") ?? "";
    finds.push(q);
    if (q === "slow") {
      await new Promise<void>((resolve) => held.push(resolve));
    }
    const found = answers[q] ?? EMPTY;
    return found === "fail" ? json({ message: "Boom" }, 500) : json(found);
  }
  if (path.startsWith("/admin/collectors/") || path.startsWith("/admin/catalog/")) {
    // Bytes, not a jsdom Blob: Node 22's Response cannot read a jsdom Blob as a body.
    return new Response(new Uint8Array([0x89, 0x50]), { headers: { "content-type": "image/png" } });
  }
  unexpected.push(path);
  throw new Error(`Unexpected request ${path}`);
}

async function settle() {
  for (let turn = 0; turn < 5; turn += 1) {
    await act(async () => {
      await new Promise((resolve) => setImmediate(resolve));
    });
  }
}

/** Past the pause Find waits for typing to stop, and the answer that follows. */
async function pause() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, FIND_PAUSE_MS + 20));
  });
  await settle();
}

async function open(entry = "/clubs") {
  router = createMemoryRouter(
    createRoutesFromElements(
      <Route element={<AdminShell />}>
        {PLACES.map((place) => (
          <Route key={place.path} path={place.path} element={<p>{`${place.label} page`}</p>} />
        ))}
        <Route path="*" element={<p>Record page</p>} />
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

const palette = () => document.querySelector<HTMLElement>('[role="dialog"][aria-label="Find"]');
const input = () => palette()?.querySelector<HTMLInputElement>('input[role="combobox"]') ?? null;
const field = () => host.querySelector<HTMLButtonElement>("button.find-field");
const groups = () =>
  [...(palette()?.querySelectorAll<HTMLElement>('[role="group"]') ?? [])].map((group) => ({
    label: group.querySelector(".find-group-label")?.textContent,
    options: [...group.querySelectorAll<HTMLElement>('[role="option"]')].map((option) =>
      option.textContent?.trim(),
    ),
  }));
const options = () => [...(palette()?.querySelectorAll<HTMLElement>('[role="option"]') ?? [])];
const option = (text: string) => options().find((element) => element.textContent?.includes(text));
const active = () => {
  const id = input()?.getAttribute("aria-activedescendant");
  return id ? document.getElementById(id)?.textContent?.trim() : undefined;
};

async function key(target: EventTarget | null, init: KeyboardEventInit) {
  if (!target) {
    throw new Error("Nothing to press on");
  }
  await act(async () => {
    target.dispatchEvent(
      new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...init }),
    );
  });
  await settle();
}

async function type(text: string) {
  const element = input();
  if (!element) {
    throw new Error("Find is closed");
  }
  await act(async () => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
    setter?.call(element, text);
    element.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await pause();
}

async function openFind() {
  await key(document, { key: "k", metaKey: true });
}

beforeEach(() => {
  finds = [];
  unexpected = [];
  held = [];
  answers = { co: FOUND };
  sessionStorage.setItem(
    "kit.admin.session",
    JSON.stringify({ token: "staff-token", user: STAFF }),
  );
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("fetch", (input: string) => answer(new URL(input, "http://localhost")));
  vi.stubGlobal(
    "URL",
    Object.assign(URL, { createObjectURL: () => "blob:x", revokeObjectURL() {} }),
  );
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(async () => {
  for (const release of held) {
    release();
  }
  expect(unexpected).toEqual([]);
  await act(async () => root.unmount());
  host.remove();
  sessionStorage.clear();
  vi.unstubAllGlobals();
});

describe("Find (ticket 51)", () => {
  it("sits in the top bar as a field that names Find and ⌘K, and opens on a click", async () => {
    await open();
    expect(host.querySelector(".app-topbar button.find-field")).not.toBeNull();
    expect(field()?.textContent).toContain("Find");
    expect(field()?.textContent).toContain("⌘K");
    expect(palette()).toBeNull();
    await act(async () => field()?.click());
    await settle();
    expect(palette()).not.toBeNull();
    expect(document.activeElement).toBe(input());
  });

  it.each([
    ["⌘K", { key: "k", metaKey: true }],
    ["Ctrl+K", { key: "K", ctrlKey: true }],
  ])("opens with %s from anywhere, and the same keys close it", async (_name, init) => {
    await open();
    await key(document, init);
    expect(palette()).not.toBeNull();
    await key(document, init);
    expect(palette()).toBeNull();
  });

  it("opens on no other key", async () => {
    await open();
    await key(document, { key: "k" });
    await key(document, { key: "j", metaKey: true });
    expect(palette()).toBeNull();
  });

  it("groups places and records in the lock's order, each with its identity", async () => {
    await open();
    await openFind();
    await type("co");
    expect(finds).toEqual(["co"]);
    expect(groups()).toEqual([
      {
        label: "Places",
        options: ["ConversationsModeration", "CollectorsCollectors", "CompetitionsCatalog"],
      },
      {
        label: "Collectors",
        options: ["COcoracora@example.com", "COcolincolin@example.com"],
      },
      { label: "Jerseys", options: ["Copenhagen2023/24 · home"] },
      { label: "Reports", options: ["CO@coraCopied photosOpen"] },
      {
        label: "Teams",
        options: ["COCopenhagenDenmark", "ColombiaColombiaNo record page yet"],
      },
      { label: "Kits", options: ["Copenhagen2023/24 · away Cup"] },
      { label: "Players", options: ["CPCole PalmerNo country"] },
    ]);
  });

  it("shows a person's initials, Staff in ink, and a jersey's photo in its slot", async () => {
    await open();
    await openFind();
    await type("co");
    const staff = option("colin")?.querySelector(".avatar-initials");
    expect(staff?.classList.contains("avatar-initials--staff")).toBe(true);
    expect(option("cora@")?.querySelector(".avatar-initials--staff")).toBeNull();
    const jersey = options().find((element) => element.textContent?.includes("· home"));
    // The photo is fetched with the session token, so it arrives a moment after the row.
    await vi.waitFor(() => expect(jersey?.querySelector(".find-photo img")).not.toBeNull());
    const kitSlot = options().find((element) => element.textContent?.includes("Cup"));
    expect(kitSlot?.querySelector(".find-photo")).not.toBeNull();
    expect(kitSlot?.querySelector(".find-photo img")).toBeNull();
  });

  it("shows a country's flag beside its name, and a national team without a mark as its flag", async () => {
    await open();
    await openFind();
    await type("co");
    const club = option("Denmark");
    expect(club?.querySelector(".country-name img.flag")?.getAttribute("src")).toMatch(/dk\.svg/);
    const national = option("No record page yet");
    expect(national?.querySelector("img.flag--mark")?.getAttribute("src")).toMatch(/co\.svg/);
    expect(option("Cole Palmer")?.querySelector("img.flag")).toBeNull();
  });

  it("matches places by name on the client, from one character and at most five", async () => {
    await open();
    await openFind();
    await type("c");
    expect(finds).toEqual([]);
    expect(groups()).toEqual([
      {
        label: "Places",
        options: [
          "ConversationsModeration",
          "CollectorsCollectors",
          "Clubs and teamsCatalog",
          "CompetitionsCatalog",
          "Vision MatcherCatalog",
        ],
      },
    ]);
    await type("AUDIT");
    expect(groups()).toEqual([{ label: "Places", options: ["Audit logSystem"] }]);
  });

  it("moves across groups with the arrow keys, skipping what cannot open", async () => {
    await open();
    await openFind();
    await type("co");
    expect(active()).toBe("ConversationsModeration");
    const expected = [
      "CollectorsCollectors",
      "CompetitionsCatalog",
      "COcoracora@example.com",
      "COcolincolin@example.com",
      "Copenhagen2023/24 · home",
      "CO@coraCopied photosOpen",
      "COCopenhagenDenmark",
      "Copenhagen2023/24 · away Cup",
      "CPCole PalmerNo country",
      // The last stays.
      "CPCole PalmerNo country",
    ];
    for (const name of expected) {
      await key(input(), { key: "ArrowDown" });
      expect(active()).toBe(name);
    }
    await key(input(), { key: "ArrowUp" });
    expect(active()).toBe("Copenhagen2023/24 · away Cup");
    await key(input(), { key: "ArrowUp" });
    expect(active()).toBe("COCopenhagenDenmark");
    for (let step = 0; step < 12; step += 1) {
      await key(input(), { key: "ArrowUp" });
    }
    expect(active()).toBe("ConversationsModeration");
    expect(option("No record page yet")?.getAttribute("aria-disabled")).toBe("true");
  });

  it.each([
    [0, "/conversations"],
    [1, "/collectors"],
    [3, `/collectors/${COLLECTOR}`],
    [5, `/collectors/${COLLECTOR}/jerseys/${JERSEY}`],
    [6, `/collectors/reports/${REPORT}`],
    [7, `/stamdata/clubs/${CLUB}`],
    [8, `/stamdata/kits/${KIT}`],
    [9, `/stamdata/players/${PLAYER}`],
  ])("↵ opens the record %i steps down at its page and closes Find", async (steps, path) => {
    await open();
    await openFind();
    await type("co");
    for (let step = 0; step < steps; step += 1) {
      await key(input(), { key: "ArrowDown" });
    }
    await key(input(), { key: "Enter" });
    expect(router.state.location.pathname).toBe(path);
    expect(palette()).toBeNull();
  });

  it("opens a place with the view it last had", async () => {
    await open("/collectors?view=suspended");
    await act(async () => router.navigate("/clubs"));
    await settle();
    await openFind();
    await type("collectors");
    await key(input(), { key: "Enter" });
    expect(`${router.state.location.pathname}${router.state.location.search}`).toBe(
      "/collectors?view=suspended",
    );
  });

  it("opens a result on a click, but not one that has no page", async () => {
    await open();
    await openFind();
    await type("co");
    await act(async () => option("Colombia")?.click());
    await settle();
    expect(router.state.location.pathname).toBe("/clubs");
    expect(palette()).not.toBeNull();
    await act(async () => option("Cole Palmer")?.click());
    await settle();
    expect(router.state.location.pathname).toBe(`/stamdata/players/${PLAYER}`);
    expect(palette()).toBeNull();
  });

  it("keeps the active result in view", async () => {
    const scrolled: string[] = [];
    HTMLElement.prototype.scrollIntoView = function (this: HTMLElement) {
      scrolled.push(this.textContent?.trim() ?? "");
    };
    try {
      await open();
      await openFind();
      await type("co");
      await key(input(), { key: "ArrowDown" });
      await key(input(), { key: "ArrowDown" });
      expect(scrolled.at(-1)).toBe("CompetitionsCatalog");
    } finally {
      Reflect.deleteProperty(HTMLElement.prototype, "scrollIntoView");
    }
  });

  it("does nothing on ↵ with nothing to open", async () => {
    await open();
    await openFind();
    await key(input(), { key: "Enter" });
    expect(router.state.location.pathname).toBe("/clubs");
    expect(palette()).not.toBeNull();
  });

  it("closes on esc, gives focus back to the field, and opens again empty", async () => {
    await open();
    await act(async () => field()?.click());
    await settle();
    await type("co");
    await key(input(), { key: "Escape" });
    expect(palette()).toBeNull();
    expect(document.activeElement).toBe(field());
    await openFind();
    expect(input()?.value).toBe("");
    expect(options()).toEqual([]);
  });

  it("closes on a click on the scrim", async () => {
    await open();
    await openFind();
    await act(async () => document.querySelector<HTMLElement>(".find-scrim")?.click());
    await settle();
    expect(palette()).toBeNull();
  });

  it("says the term when nothing matches", async () => {
    await open();
    await openFind();
    await type("zzz");
    expect(finds).toEqual(["zzz"]);
    expect(options()).toEqual([]);
    expect(palette()?.textContent).toContain("Nothing found for “zzz”");
    await type("q");
    expect(palette()?.textContent).toContain("Nothing found for “q”");
  });

  it("says nothing before an answer, and keeps places while records load", async () => {
    await open();
    await openFind();
    expect(palette()?.textContent).not.toContain("Nothing found");
    await type("co");
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
      setter?.call(input(), "col");
      input()?.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(palette()?.textContent).not.toContain("Nothing found");
    expect(groups().map((group) => group.label)).toEqual(["Places"]);
  });

  it("asks once typing pauses, with the term trimmed", async () => {
    await open();
    await openFind();
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
      for (const text of ["c", "co", "co "]) {
        setter?.call(input(), text);
        input()?.dispatchEvent(new Event("input", { bubbles: true }));
      }
    });
    await pause();
    expect(finds).toEqual(["co"]);
  });

  it("says when the records could not be read, and keeps the places", async () => {
    answers = { co: "fail" };
    await open();
    await openFind();
    await type("co");
    expect(palette()?.querySelector(".find-error")?.textContent).toBeTruthy();
    expect(groups().map((group) => group.label)).toEqual(["Places"]);
    expect(palette()?.textContent).not.toContain("Nothing found");
  });

  it("names a country by its code when it has no name, and says when a report gives no reason", async () => {
    answers = {
      edge: {
        ...EMPTY,
        reports: [
          {
            id: REPORT,
            status: "dismissed",
            reason: null,
            reported: { id: COLLECTOR, handle: null },
          },
        ],
        teams: [
          {
            id: NATIONAL,
            entityType: "national_team",
            label: "Scotland",
            monogram: "SC",
            markPath: "/admin/catalog/national-teams/n/mark",
            countryLabel: "Scotland",
            countryCode: "GB-SCT",
          },
          { id: CLUB, entityType: "national_team", label: "Nowhere", monogram: "NO" },
        ],
        players: [{ id: PLAYER, label: "Sven", monogram: "SV", countryCode: "SE" }],
      },
    };
    await open();
    await openFind();
    await type("edge");
    // The stored mark is fetched with the session token; until it arrives the slot shows the monogram.
    await vi.waitFor(() =>
      expect(option("Scotland")?.querySelector(".monogram-slot img")).not.toBeNull(),
    );
    expect(groups()).toEqual([
      { label: "Reports", options: ["?Deleted collectorNo reason givenDismissed"] },
      {
        label: "Teams",
        options: ["ScotlandScotlandNo record page yet", "NONowhereNo countryNo record page yet"],
      },
      { label: "Players", options: ["SVSvenSE"] },
    ]);
    // A national team with a stored mark shows the mark, not its flag.
    expect(option("Scotland")?.querySelector("img.flag--mark")).toBeNull();
    expect(option("Scotland")?.querySelector(".monogram-slot")).not.toBeNull();
    expect(option("Sven")?.querySelector(".country-name img.flag")?.getAttribute("src")).toMatch(
      /se\.svg/,
    );
  });

  it("says nothing found only once the records have answered", async () => {
    await open();
    await openFind();
    await type("slow");
    expect(finds).toEqual(["slow"]);
    expect(palette()?.textContent).not.toContain("Nothing found");
    for (const release of held) {
      release();
    }
    await settle();
    expect(palette()?.textContent).toContain("Nothing found for “slow”");
  });
});
