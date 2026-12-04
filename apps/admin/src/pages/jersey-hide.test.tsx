// @vitest-environment jsdom
import type { IdentityMe } from "@kit/api-contract";
import { act, StrictMode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { createMemoryRouter, Outlet, RouterProvider } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider } from "../auth/AuthProvider.js";
import { ToastProvider } from "../components/Toast.js";
import { CollectorJerseyDrillPage } from "./CollectorJerseyDrillPage.js";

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

const OWNER = "00000000-0000-4000-9000-00000000000a";
const JERSEY = "00000000-0000-4000-9000-0000000000b1";
const JERSEY_PATH = `/admin/collectors/${OWNER}/jerseys/${JERSEY}`;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

let actions: { action: string; body: unknown }[];
let hidden: boolean;
let refusal: Response | null;
let host: HTMLElement;
let root: Root;
let router: ReturnType<typeof createMemoryRouter>;

async function answer(path: string, init?: RequestInit): Promise<Response> {
  if (path === "/identity/me") {
    return json(STAFF);
  }
  const action = path.match(/\/(hide|restore)$/)?.[1];
  if (action && init?.method === "POST") {
    actions.push({ action, body: JSON.parse(String(init.body)) });
    if (refusal) {
      return refusal;
    }
    hidden = action === "hide";
  } else if (path !== JERSEY_PATH) {
    throw new Error(`Unexpected request ${path}`);
  }
  return json({
    id: JERSEY,
    clubLabel: "FC Copenhagen",
    seasonLabel: "2024/25",
    type: "away",
    size: "m",
    condition: 7,
    photos: [],
    hiddenByStaff: hidden
      ? { at: "2026-12-02T10:00:00.000Z", by: { id: STAFF.id, email: STAFF.email } }
      : null,
  });
}

async function settle() {
  for (let turn = 0; turn < 3; turn += 1) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  }
}

async function open() {
  router = createMemoryRouter(
    [
      {
        // Toasts outlive a page, as in the shell (ticket 42).
        element: (
          <ToastProvider>
            <Outlet />
          </ToastProvider>
        ),
        children: [
          { path: "/collectors/:userId/jerseys/:jerseyId", element: <CollectorJerseyDrillPage /> },
          { path: "/collectors/:userId", element: <p>Collector</p> },
        ],
      },
    ],
    { initialEntries: [`/collectors/${OWNER}/jerseys/${JERSEY}`] },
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

const sheet = () => host.querySelector<HTMLElement>('[role="dialog"]');

function button(name: string, within: ParentNode = host): HTMLButtonElement {
  const found = [...within.querySelectorAll("button")].find(
    (element) => element.textContent?.trim() === name,
  );
  if (!found) {
    throw new Error(`No button ${name}`);
  }
  return found;
}

function reasonField(): HTMLTextAreaElement {
  const field = sheet()?.querySelector<HTMLTextAreaElement>("textarea");
  if (!field) {
    throw new Error("No reason field");
  }
  return field;
}

async function press(target: HTMLElement) {
  await act(async () => {
    target.focus();
    target.click();
  });
  await settle();
}

async function write(value: string) {
  const field = reasonField();
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set?.call(
      field,
      value,
    );
    field.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

beforeEach(() => {
  actions = [];
  hidden = false;
  refusal = null;
  sessionStorage.setItem(
    "kit.admin.session",
    JSON.stringify({ token: "staff-token", user: STAFF }),
  );
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("fetch", (input: string, init?: RequestInit) =>
    answer(new URL(input, "http://localhost").pathname.replace(/^.*\/v1/, ""), init),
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

describe("Hiding a jersey from other Collectors", () => {
  it("hides with a reason and shows who hid it and when", async () => {
    await open();
    expect(host.textContent).not.toContain("Hidden by Staff");

    await press(button("Hide"));
    expect(sheet()?.textContent).toContain("Other collectors no longer see it");
    expect(button("Hide", sheet() ?? host).disabled).toBe(true);
    // Quick reasons decided 2026-12-04 (ticket 42).
    expect(
      [...(sheet()?.querySelectorAll(".quick-reasons button") ?? [])].map((c) => c.textContent),
    ).toEqual(["Not the Collector's own photo", "Offensive content", "Spam or advertising"]);
    await write("  Photos from a shop  ");
    await press(button("Hide", sheet() ?? host));

    expect(actions).toEqual([{ action: "hide", body: { reason: "Photos from a shop" } }]);
    expect(sheet()).toBeNull();
    expect(host.textContent).toContain("Hidden by Staff");
    expect(host.textContent).toContain("staff@example.com");
    expect(() => button("Hide")).toThrow();
    expect(host.querySelector(".toast > span")?.textContent).toBe("Jersey hidden.");
    expect(host.querySelector(".toast a")?.getAttribute("href")).toBe(
      `/audit?audit_action=user_jersey.hidden&audit_target=user_jersey&audit_target_id=${JERSEY}`,
    );
  });

  it("restores a hidden jersey with a reason", async () => {
    hidden = true;
    await open();

    await press(button("Restore"));
    await write("Owner sent own photos");
    await press(button("Restore", sheet() ?? host));

    expect(actions).toEqual([{ action: "restore", body: { reason: "Owner sent own photos" } }]);
    expect(host.textContent).not.toContain("Hidden by Staff");
    expect(button("Hide")).toBeTruthy();
  });

  it("keeps the Sheet open with the answer when it is refused", async () => {
    refusal = json({ message: "This jersey is already hidden." }, 409);
    await open();

    await press(button("Hide"));
    await write("Again");
    await press(button("Hide", sheet() ?? host));

    expect(sheet()?.textContent).toContain("This jersey is already hidden.");
    expect(reasonField().value).toBe("Again");
  });

  it("starts the reason empty the next time", async () => {
    await open();

    await press(button("Hide"));
    await write("Half");
    await press(button("Cancel", sheet() ?? host));
    await press(button("Hide"));

    expect(reasonField().value).toBe("");
  });
});
