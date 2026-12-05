// @vitest-environment jsdom
import type { IdentityMe } from "@kit/api-contract";
import { act, StrictMode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider } from "../auth/AuthProvider.js";
import { CollectorUserDrillPage } from "./CollectorUserDrillPage.js";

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

const COLLECTOR = "00000000-0000-4000-9000-0000000000c1";
const entitlement = { live: false, source: null, expires: null, trialUsed: false };

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

let exports: { auth: string | null }[];
let auditReads: number;
let exportFails: boolean;
/** While set, the export answers only once it resolves. */
let exportHeld: Promise<void> | null = null;
let saved: { name: string; text: string }[];
let host: HTMLElement;
let root: Root;
let router: ReturnType<typeof createMemoryRouter>;

async function answer(url: URL, init?: RequestInit): Promise<Response> {
  const path = url.pathname.replace(/^.*\/v1/, "");
  const method = init?.method ?? "GET";
  if (path === "/identity/me") {
    return json(STAFF);
  }
  if (path === `/admin/collectors/${COLLECTOR}/export`) {
    exports.push({ auth: new Headers(init?.headers).get("authorization") });
    if (exportHeld) {
      await exportHeld;
    }
    return exportFails
      ? json({ message: "Export failed." }, 500)
      : json({ id: COLLECTOR, email: "collector@example.com", handle: "bo" });
  }
  if (path === `/admin/collectors/${COLLECTOR}`) {
    return json({
      id: COLLECTOR,
      email: "collector@example.com",
      role: "user",
      jerseyCount: 0,
      adminCount: 2,
      createdAt: "2026-01-01T00:00:00.000Z",
      monogram: "CO",
      handle: "collector_kits",
      entitlement,
      suspended: null,
    });
  }
  if (path === `/admin/collectors/${COLLECTOR}/auth-events`) {
    return json({ events: [] });
  }
  if (path === "/admin/collectors/jerseys") {
    return json({ total: 0, totalAll: 0, facets: { visibility: [], state: [] }, rows: [] });
  }
  if (path === "/admin/audit") {
    auditReads += 1;
    return json({
      total: 0,
      totalAll: 0,
      facets: { action: [], targetType: [], actor: [] },
      rows: [],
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

async function open() {
  router = createMemoryRouter(
    [
      { path: "/collectors", element: <p>Collectors list</p> },
      { path: "/collectors/:userId", element: <CollectorUserDrillPage /> },
    ],
    { initialEntries: [`/collectors/${COLLECTOR}`] },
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

function button(name: string, within: ParentNode = document): HTMLButtonElement {
  const found = [...within.querySelectorAll<HTMLButtonElement>("button")].find(
    (element) => (element.getAttribute("aria-label") ?? element.textContent?.trim()) === name,
  );
  if (!found) {
    throw new Error(`No button ${name}`);
  }
  return found;
}

async function click(target: HTMLElement) {
  await act(async () => target.click());
  await settle();
}

beforeEach(() => {
  exports = [];
  auditReads = 0;
  exportFails = false;
  saved = [];
  vi.stubGlobal(
    "URL",
    Object.assign(URL, {
      createObjectURL: (blob: Blob) => {
        const id = `blob:${saved.length}`;
        void blob.text().then((text) => {
          const last = saved[saved.length - 1];
          if (last) last.text = text;
        });
        return id;
      },
      revokeObjectURL: () => undefined,
    }),
  );
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    saved.push({ name: this.download, text: "" });
  });
  sessionStorage.setItem(
    "kit.admin.session",
    JSON.stringify({ token: "staff-token", user: STAFF }),
  );
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("fetch", (input: string, init?: RequestInit) =>
    answer(new URL(input, "http://localhost"), init),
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
  vi.restoreAllMocks();
});

describe("Exporting a Collector's data from the drill", () => {
  it("downloads the export as a file, read with the bearer, and reads Staff actions again", async () => {
    await open();
    const before = auditReads;

    await click(button("Export data"));
    await settle();

    expect(exports).toEqual([{ auth: "Bearer staff-token" }]);
    expect(saved.map((file) => file.name)).toEqual([`kitcollective-export-${COLLECTOR}.json`]);
    expect(JSON.parse(saved[0]?.text ?? "{}")).toMatchObject({ email: "collector@example.com" });
    expect(auditReads).toBeGreaterThan(before);
  });

  it("shows that it is working and refuses a second press (ticket 42)", async () => {
    let release = () => {};
    exportHeld = new Promise((resolve) => {
      release = resolve;
    });
    await open();

    await click(button("Export data"));
    const working = button("Export data");
    expect(working.getAttribute("aria-busy")).toBe("true");
    expect(working.disabled).toBe(true);
    expect(working.querySelector(".btn-spinner")).not.toBeNull();
    await click(working);
    expect(exports).toHaveLength(1);

    release();
    exportHeld = null;
    await settle();
    expect(button("Export data").getAttribute("aria-busy")).toBe("false");
  });

  it("says when the export failed and saves nothing", async () => {
    exportFails = true;
    await open();

    await click(button("Export data"));

    expect(saved).toEqual([]);
    expect(host.textContent).toContain("Export failed.");
  });
});
