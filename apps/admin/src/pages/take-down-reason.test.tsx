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

let deletes: unknown[];
let refusal: Response | null;
let host: HTMLElement;
let root: Root;
let router: ReturnType<typeof createMemoryRouter>;

async function answer(path: string, init?: RequestInit): Promise<Response> {
  if (path === "/identity/me") {
    return json(STAFF);
  }
  if (path !== JERSEY_PATH) {
    throw new Error(`Unexpected request ${path}`);
  }
  if (init?.method === "DELETE") {
    deletes.push(init.body === undefined ? undefined : JSON.parse(String(init.body)));
    return refusal ?? new Response(null, { status: 204 });
  }
  return json({
    id: JERSEY,
    clubLabel: "FC Copenhagen",
    seasonLabel: "2024/25",
    type: "away",
    size: "m",
    condition: 7,
    photos: [],
    hiddenByStaff: null,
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

async function openSheet() {
  await open();
  await press(button("Take down"));
}

const confirmButton = () => button("Take down", sheet() ?? host);

beforeEach(() => {
  deletes = [];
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

describe("Taking a jersey down", () => {
  it("asks for a reason, labelled, before anything is sent", async () => {
    await openSheet();

    const field = reasonField();
    expect(field.required).toBe(true);
    expect(field.maxLength).toBe(500);
    expect(sheet()?.querySelector(`label[for="${field.id}"]`)?.textContent).toBe("Reason");
    expect(confirmButton().disabled).toBe(true);

    await write("   ");
    expect(confirmButton().disabled).toBe(true);
    expect(deletes).toEqual([]);
  });

  it("sends the reason and goes back to the Collector", async () => {
    await openSheet();
    await write("  Photos from a shop  ");
    await press(confirmButton());

    expect(deletes).toEqual([{ reason: "Photos from a shop" }]);
    expect(router.state.location.pathname).toBe(`/collectors/${OWNER}`);
    // The take-down record names the owner; the toast outlives the jersey's page (ticket 42).
    expect(host.querySelector(".toast > span")?.textContent).toBe("Jersey taken down.");
    expect(host.querySelector(".toast a")?.getAttribute("href")).toBe(
      `/audit?audit_action=user_jersey.taken_down&audit_target=user&audit_target_id=${OWNER}`,
    );
  });

  it("keeps the Sheet and the reason open with the message when it is refused", async () => {
    refusal = json({ message: "Give a reason for the take-down, up to 500 characters." }, 400);
    await openSheet();
    await write("Photos from a shop");
    await press(confirmButton());

    expect(sheet()).not.toBeNull();
    expect(sheet()?.querySelector(".banner-error")?.textContent).toBe(
      "Give a reason for the take-down, up to 500 characters.",
    );
    expect(reasonField().value).toBe("Photos from a shop");
    expect(confirmButton().disabled).toBe(false);
    expect(router.state.location.pathname).toBe(`/collectors/${OWNER}/jerseys/${JERSEY}`);
  });

  it("starts empty again after Cancel", async () => {
    await openSheet();
    await write("Photos from a shop");
    await press(button("Cancel", sheet() ?? host));
    expect(sheet()).toBeNull();

    await press(button("Take down"));
    expect(reasonField().value).toBe("");
    expect(deletes).toEqual([]);
  });
});
