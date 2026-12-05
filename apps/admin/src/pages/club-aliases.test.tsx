// @vitest-environment jsdom
import type { AdminCatalogAlias, IdentityMe } from "@kit/api-contract";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { createMemoryRouter, Outlet, RouterProvider } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider } from "../auth/AuthProvider.js";
import { ToastProvider } from "../components/Toast.js";
import { ClubAliases } from "./ClubAliases.js";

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

const CLUB = "00000000-0000-4000-9000-000000000001";
const APPLIED = "00000000-0000-4000-9000-000000000002";
const SEEDED = "00000000-0000-4000-9000-000000000003";

const ALIASES: AdminCatalogAlias[] = [
  {
    id: APPLIED,
    text: "FCK",
    locale: "en",
    source: "admin",
    createdAt: "2026-12-04T09:00:00.000Z",
    appliedBy: {
      id: STAFF.id,
      handle: "staff_one",
      email: STAFF.email,
      at: "2026-12-04T09:00:00.000Z",
    },
  },
  {
    id: SEEDED,
    text: "Kjøbenhavn",
    locale: "da",
    source: "seed",
    createdAt: "2026-01-01T00:00:00.000Z",
    appliedBy: null,
  },
];

let aliases: AdminCatalogAlias[];
let removals: Array<{ path: string; body: unknown }>;
let refuse: boolean;
let host: HTMLElement;
let root: Root;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

function answer(url: URL, init?: RequestInit): Response {
  const path = url.pathname.replace(/^.*\/v1/, "");
  if (path === "/identity/me") {
    return json(STAFF);
  }
  if (path === `/admin/catalog/clubs/${CLUB}/aliases`) {
    return json({ rows: aliases });
  }
  const removed = path.match(/^\/admin\/catalog\/clubs\/.+\/aliases\/(.+)\/remove$/);
  if (removed && init?.method === "POST") {
    removals.push({ path, body: JSON.parse(String(init.body)) });
    if (refuse) {
      return json({ statusCode: 404, message: "Alias not found" }, 404);
    }
    aliases = aliases.filter((alias) => alias.id !== removed[1]);
    return json({ rows: aliases });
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

async function open() {
  const router = createMemoryRouter(
    [
      {
        element: (
          <ToastProvider>
            <Outlet />
          </ToastProvider>
        ),
        children: [{ path: "/club", element: <ClubAliases clubId={CLUB} /> }],
      },
    ],
    { initialEntries: ["/club"] },
  );
  await act(async () => {
    root.render(
      <AuthProvider>
        <RouterProvider router={router} />
      </AuthProvider>,
    );
  });
  await settle();
}

const rows = () =>
  [...host.querySelectorAll(".club-aliases li")].map((row) => row.textContent?.trim());
const button = (name: string) =>
  [...document.querySelectorAll<HTMLButtonElement>("button")].find(
    (element) => (element.getAttribute("aria-label") ?? element.textContent?.trim()) === name,
  );
const dialog = () => document.querySelector('[role="dialog"]');

async function click(element: Element | undefined | null) {
  if (!(element instanceof HTMLElement)) {
    throw new Error("Nothing to click");
  }
  await act(async () => element.click());
  await settle();
}

async function typeReason(value: string) {
  const field = dialog()?.querySelector("textarea");
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set?.call(
      field,
      value,
    );
    field?.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await settle();
}

const confirmButton = () =>
  [...(dialog()?.querySelectorAll("button") ?? [])].find((element) =>
    element.textContent?.startsWith("Remove alias"),
  );

beforeEach(() => {
  aliases = [...ALIASES];
  removals = [];
  refuse = false;
  sessionStorage.setItem(
    "kit.admin.session",
    JSON.stringify({ token: "staff-token", user: STAFF }),
  );
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("fetch", async (input: string, init?: RequestInit) =>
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

describe("A team's aliases (ticket 48)", () => {
  it("shows an applied alias with who applied it, and a seeded one as seeded", async () => {
    await open();
    expect(host.querySelector(".club-aliases h3")?.textContent).toBe("Aliases");
    expect(rows()).toEqual(["FCKenApplied by @staff_one, 2026-12-04Remove", "KjøbenhavndaSeeded"]);
    expect(button("Remove Kjøbenhavn")).toBeUndefined();
  });

  it("says an alias was added in Admin when no applier is on record, and offers Remove", async () => {
    aliases = [
      {
        id: APPLIED,
        text: "Løverne",
        locale: "da",
        source: "admin",
        createdAt: "2026-11-01T09:00:00.000Z",
        appliedBy: null,
      },
    ];
    await open();
    expect(rows()).toEqual(["LøvernedaAdded in AdminRemove"]);
  });

  it("says when the team has no alias", async () => {
    aliases = [];
    await open();
    expect(host.querySelector(".club-aliases")?.textContent).toContain(
      "No aliases. An applied Vision proposal adds one here.",
    );
  });

  it("removes an applied alias with a reason, and links the audit record", async () => {
    await open();
    await click(button("Remove FCK"));
    expect(dialog()?.querySelector("h2")?.textContent).toBe("Remove this alias?");
    expect(dialog()?.textContent).toContain(
      "Vision no longer reads “FCK” as this team. It is kept in the audit log.",
    );
    expect(confirmButton()?.disabled).toBe(true);
    await typeReason("Means another club");
    await click(confirmButton());

    expect(removals).toEqual([
      {
        path: `/admin/catalog/clubs/${CLUB}/aliases/${APPLIED}/remove`,
        body: { reason: "Means another club" },
      },
    ]);
    expect(dialog()).toBeNull();
    expect(rows()).toEqual(["KjøbenhavndaSeeded"]);
    expect(host.querySelector(".toast > span")?.textContent).toBe("Alias removed.");
    expect(host.querySelector(".toast a")?.getAttribute("href")).toContain(
      `audit_action=catalog_alias.removed&audit_target=club&audit_target_id=${CLUB}`,
    );
  });

  it("keeps the sheet open with the refusal", async () => {
    refuse = true;
    await open();
    await click(button("Remove FCK"));
    await typeReason("Wrong");
    await click(confirmButton());
    expect(dialog()?.querySelector(".banner-error")?.textContent).toBe("Alias not found");
    expect(rows()).toHaveLength(2);
  });
});
