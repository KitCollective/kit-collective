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

let deletes: unknown[];
let refuse: string | null;
let host: HTMLElement;
let root: Root;
let router: ReturnType<typeof createMemoryRouter>;

async function answer(url: URL, init?: RequestInit): Promise<Response> {
  const path = url.pathname.replace(/^.*\/v1/, "");
  const method = init?.method ?? "GET";
  if (path === "/identity/me") {
    return json(STAFF);
  }
  if (path === `/admin/collectors/${COLLECTOR}` && method === "DELETE") {
    deletes.push(JSON.parse(String(init?.body)));
    return refuse
      ? json({ code: "SELF_DELETE", message: refuse }, 409)
      : new Response(null, { status: 204 });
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

const sheet = () => {
  const dialog = document.querySelector<HTMLElement>("[role='dialog']");
  if (!dialog) {
    throw new Error("No Sheet");
  }
  return dialog;
};

async function typeReason(text: string) {
  const area = document.querySelector<HTMLTextAreaElement>("#delete-collector-reason");
  if (!area) {
    throw new Error("No reason field");
  }
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set?.call(area, text);
    area.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

async function click(target: HTMLElement) {
  await act(async () => target.click());
  await settle();
}

beforeEach(() => {
  deletes = [];
  refuse = null;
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
});

describe("Deleting a Collector from the drill", () => {
  it("names the account, says it cannot be undone and needs a reason", async () => {
    await open();

    await click(button("Delete account"));

    expect(sheet().textContent).toContain("collector@example.com");
    expect(sheet().textContent).toContain("cannot be undone");
    expect(button("Delete account", sheet()).disabled).toBe(true);
    await typeReason("   ");
    expect(button("Delete account", sheet()).disabled).toBe(true);
    await typeReason("Asked by mail");
    expect(button("Delete account", sheet()).disabled).toBe(false);
  });

  it("deletes with the reason and goes to the Collectors list", async () => {
    await open();

    await click(button("Delete account"));
    await typeReason("  Asked by mail  ");
    await click(button("Delete account", sheet()));

    expect(deletes).toEqual([{ reason: "Asked by mail" }]);
    expect(router.state.location.pathname).toBe("/collectors");
  });

  it("keeps the Sheet open with the answer and the reason when the delete is refused", async () => {
    refuse = "You cannot delete your own account from Admin.";
    await open();

    await click(button("Delete account"));
    await typeReason("Asked");
    await click(button("Delete account", sheet()));

    expect(router.state.location.pathname).toBe(`/collectors/${COLLECTOR}`);
    expect(sheet().textContent).toContain("You cannot delete your own account from Admin.");
    expect(document.querySelector<HTMLTextAreaElement>("#delete-collector-reason")?.value).toBe(
      "Asked",
    );
  });

  it("starts empty when opened again after a cancel", async () => {
    await open();

    await click(button("Delete account"));
    await typeReason("Half");
    await click(button("Cancel", sheet()));
    await click(button("Delete account"));

    expect(document.querySelector<HTMLTextAreaElement>("#delete-collector-reason")?.value).toBe("");
  });
});
