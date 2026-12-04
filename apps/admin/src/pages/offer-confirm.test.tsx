// @vitest-environment jsdom
import type { IdentityMe, Offer } from "@kit/api-contract";
import { act, StrictMode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider } from "../auth/AuthProvider.js";
import { ToastProvider } from "../components/Toast.js";
import { OfferDrillPage } from "./OfferDrillPage.js";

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

const LIVE: Offer = {
  monthProductId: "plus.month",
  yearProductId: "plus.year",
  trialEnabled: true,
  trialDays: 3,
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

let stored: Offer;
let patches: unknown[];
let refusal: Response | null;
let loadRefusal: boolean;
let held: Promise<void> | null;
let host: HTMLElement;
let root: Root;

async function answer(url: URL, init?: RequestInit): Promise<Response> {
  const path = url.pathname.replace(/^.*\/v1/, "");
  if (path === "/identity/me") {
    return json(STAFF);
  }
  if (path !== "/admin/billing/offer") {
    throw new Error(`Unexpected request ${path}`);
  }
  if (init?.method !== "PATCH") {
    return loadRefusal ? json({ message: "Offer is not configured" }, 503) : json(stored);
  }
  const body = JSON.parse(String(init.body));
  patches.push(body);
  await held;
  if (refusal) {
    return refusal;
  }
  stored = body;
  return json(stored);
}

async function settle() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

async function open() {
  await act(async () => {
    root.render(
      <StrictMode>
        <AuthProvider>
          <MemoryRouter>
            <ToastProvider>
              <OfferDrillPage />
            </ToastProvider>
          </MemoryRouter>
        </AuthProvider>
      </StrictMode>,
    );
  });
  await settle();
}

function need<T extends Element>(selector: string, within: ParentNode = host): T {
  const found = within.querySelector<T>(selector);
  if (!found) {
    throw new Error(`Nothing matches ${selector}`);
  }
  return found;
}

const sheet = () => host.querySelector('[role="dialog"]');

function button(name: string, within: ParentNode = host): HTMLButtonElement {
  const found = [...within.querySelectorAll("button")].find(
    (element) => element.textContent?.trim() === name,
  );
  if (!found) {
    throw new Error(`No button ${name}`);
  }
  return found;
}

const save = () => button("Save", need("form"));

async function press(target: HTMLElement) {
  await act(async () => {
    target.focus();
    target.click();
  });
  await settle();
}

async function type(id: string, value: string) {
  const input = need<HTMLInputElement>(`#${id}`);
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

const fieldValue = (id: string) => need<HTMLInputElement>(`#${id}`).value;

const changes = () =>
  [...need('[role="dialog"]').querySelectorAll("tbody tr")].map((row) =>
    [...row.children].map((cell) => cell.textContent),
  );

const confirm = () => press(button("Save Offer", need('[role="dialog"]')));

beforeEach(() => {
  stored = LIVE;
  patches = [];
  refusal = null;
  loadRefusal = false;
  held = null;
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

describe("Saving the Offer", () => {
  it("is off until a value differs from the saved one", async () => {
    await open();
    expect(save().disabled).toBe(true);
    await type("month-product-id", "plus.month.2");
    expect(save().disabled).toBe(false);
    await type("month-product-id", "plus.month");
    expect(save().disabled).toBe(true);
    await press(need('[role="switch"]'));
    expect(save().disabled).toBe(false);
  });

  it("asks first, with the old and new value of what changed and nothing else", async () => {
    await open();
    await type("year-product-id", "plus.year.2");
    await press(save());
    expect(changes()).toEqual([["Year IAP product id", "plus.year", "plus.year.2"]]);
    expect(patches).toEqual([]);
  });

  it("shows every field when all of them changed", async () => {
    await open();
    await type("month-product-id", "m2");
    await type("year-product-id", "y2");
    await type("trial-days", "7");
    await press(need('[role="switch"]'));
    await press(save());
    expect(changes()).toEqual([
      ["Month IAP product id", "plus.month", "m2"],
      ["Year IAP product id", "plus.year", "y2"],
      ["Trial on", "On", "Off"],
      ["Trial days", "3", "7"],
    ]);
  });

  it("changes nothing on Cancel and keeps the edits", async () => {
    await open();
    await type("trial-days", "7");
    await press(save());
    await press(button("Cancel", need('[role="dialog"]')));
    expect(sheet()).toBeNull();
    expect(patches).toEqual([]);
    expect(fieldValue("trial-days")).toBe("7");
    expect(save().disabled).toBe(false);
  });

  it("saves once confirmed and says so in a toast linked to the audit log", async () => {
    await open();
    await type("trial-days", "7");
    await press(save());
    await confirm();
    expect(patches).toEqual([{ ...LIVE, trialDays: 7 }]);
    expect(sheet()).toBeNull();
    // Admin 2.0 (ticket 42): a finished action ends in a toast, not a banner on the page.
    const toast = need(".toast");
    expect(toast.textContent).toContain("Offer saved.");
    expect(toast.querySelector("a")?.getAttribute("href")).toBe(
      "/audit?audit_action=offer.changed&audit_target=offer",
    );
    expect(host.querySelector(".banner-success")).toBeNull();
    expect(save().disabled).toBe(true);

    await type("trial-days", "3");
    await press(save());
    expect(changes()).toEqual([["Trial days", "7", "3"]]);
  });

  it("keeps the Sheet open with the message and the edits when the save is refused", async () => {
    await open();
    await type("trial-days", "7");
    await press(save());
    refusal = json({ message: "Could not update offer" }, 503);
    await confirm();
    // The Sheet stays open with the answer above the change (ticket 42).
    expect(need(".banner-error", sheet() ?? host).textContent).toBe("Could not update offer");
    expect(host.querySelector(".toast")).toBeNull();
    expect(fieldValue("trial-days")).toBe("7");

    refusal = null;
    await confirm();
    expect(sheet()).toBeNull();
    expect(host.querySelector(".banner-error")).toBeNull();
    expect(need(".toast").textContent).toContain("Offer saved.");
  });

  it("sends one save and stays open while it is under way", async () => {
    let release = () => {};
    held = new Promise((resolve) => {
      release = resolve;
    });
    await open();
    await type("trial-days", "7");
    await press(save());
    await confirm();
    // Admin 2.0 (ticket 42): the confirm keeps its name and shows a spinner while it works.
    const working = sheet()?.querySelector<HTMLButtonElement>('button[aria-busy="true"]');
    expect(working?.textContent).toBe("Save Offer");
    expect(working?.disabled).toBe(true);
    expect(document.activeElement).not.toBe(save());
    await act(async () => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    });
    expect(sheet()).not.toBeNull();
    expect(patches).toHaveLength(1);
    release();
    await settle();
    expect(sheet()).toBeNull();
  });

  it("does not offer a form to save when the Offer could not be read", async () => {
    loadRefusal = true;
    await open();
    expect(need(".banner-error").textContent).toBe("Offer is not configured");
    expect(host.querySelector("form")).toBeNull();
  });
});
