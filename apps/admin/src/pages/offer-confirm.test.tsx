// @vitest-environment jsdom
import type { AdminOffer, IdentityMe, Offer } from "@kit/api-contract";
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

const OTHER_STAFF = { id: "00000000-0000-4000-8000-000000000002", email: "ops@example.com" };

const LIVE: Offer = {
  monthProductId: "plus.month",
  yearProductId: "plus.year",
  trialEnabled: true,
  trialDays: 3,
};

const PLACE: AdminOffer = {
  offer: LIVE,
  lastChanges: {
    monthProductId: { at: "2026-11-02T10:00:00.000Z", by: OTHER_STAFF },
    yearProductId: null,
    trialEnabled: { at: "2026-10-01T09:00:00.000Z", by: { id: OTHER_STAFF.id, email: null } },
    trialDays: { at: "2026-11-20T08:00:00.000Z", by: OTHER_STAFF },
  },
  collectorsOnOffer: 42,
  storeNotifications: "not_connected",
};

const SAVED_AT = "2026-12-04T12:00:00.000Z";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

let stored: AdminOffer;
let patches: unknown[];
let refusal: Response | null;
let loadRefusal: boolean;
let held: Promise<void> | null;
let host: HTMLElement;
let root: Root;

const FIELDS = ["monthProductId", "yearProductId", "trialEnabled", "trialDays"] as const;

async function answer(url: URL, init?: RequestInit): Promise<Response> {
  const path = url.pathname.replace(/^.*\/v1/, "");
  if (path === "/identity/me") {
    return json(STAFF);
  }
  if (path === "/admin/billing/offer/overview" && init?.method === undefined) {
    return loadRefusal ? json({ message: "Offer is not configured" }, 503) : json(stored);
  }
  if (path !== "/admin/billing/offer" || init?.method !== "PATCH") {
    throw new Error(`Unexpected request ${init?.method ?? "GET"} ${path}`);
  }
  const body = JSON.parse(String(init.body));
  patches.push(body);
  await held;
  if (refusal) {
    return refusal;
  }
  const { reason: _reason, ...offer } = body;
  const lastChanges = { ...stored.lastChanges };
  for (const field of FIELDS) {
    if (offer[field] !== stored.offer[field]) {
      lastChanges[field] = { at: SAVED_AT, by: { id: STAFF.id, email: STAFF.email } };
    }
  }
  stored = { ...stored, offer, lastChanges };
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
    (element) => (element.getAttribute("aria-label") ?? element.textContent?.trim()) === name,
  );
  if (!found) {
    throw new Error(`No button ${name}`);
  }
  return found;
}

async function press(target: HTMLElement) {
  await act(async () => {
    target.focus();
    target.click();
  });
  await settle();
}

async function type(id: string, value: string) {
  const field = need<HTMLInputElement | HTMLTextAreaElement>(`#${id}`);
  const prototype =
    field instanceof HTMLTextAreaElement
      ? HTMLTextAreaElement.prototype
      : HTMLInputElement.prototype;
  await act(async () => {
    Object.getOwnPropertyDescriptor(prototype, "value")?.set?.call(field, value);
    field.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

/** The Offer's rows as Staff reads them: label, value, who changed it last. */
const rows = () =>
  [...need(".offer-rows").querySelectorAll("tbody tr")].map((row) =>
    [...row.children].slice(0, 3).map((cell) => cell.textContent),
  );

/** A detail in the rail, by its label. */
function detail(label: string): string | null | undefined {
  const term = [...host.querySelectorAll("dt")].find((element) => element.textContent === label);
  return term?.nextElementSibling?.textContent;
}

const changes = () =>
  [...need('[role="dialog"]').querySelectorAll("tbody tr")].map((row) =>
    [...row.children].map((cell) => cell.textContent),
  );

const inSheet = (name: string) => button(name, need('[role="dialog"]'));

beforeEach(() => {
  stored = PLACE;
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

describe("The Offer place", () => {
  it("shows the two store products and the trial, each with who changed it last", async () => {
    await open();
    expect(rows()).toEqual([
      ["Month product", "plus.month", "ops@example.com2026-11-02"],
      ["Year product", "plus.year", "No change recorded"],
      // The trial row is changed by whichever of its two values changed last.
      ["Trial", "3 days", "ops@example.com2026-11-20"],
    ]);
  });

  it("shows a trial that is off, and Staff who no longer exists", async () => {
    stored = {
      ...PLACE,
      offer: { ...LIVE, trialEnabled: false },
      lastChanges: { ...PLACE.lastChanges, trialDays: null },
    };
    await open();
    expect(rows()[2]).toEqual(["Trial", "Off", "Deleted Staff2026-10-01"]);
  });

  it("says how many Collectors are on the Offer and that store notifications are not connected", async () => {
    await open();
    expect(detail("Collectors on the Offer")).toBe("42");
    // Milestone 8 connects them; until then the page says so plainly.
    expect(detail("Store notifications")).toBe("Not connected");
  });

  it("does not show the Offer when it could not be read", async () => {
    loadRefusal = true;
    await open();
    expect(need(".banner-error").textContent).toBe("Offer is not configured");
    expect(host.querySelector(".offer-rows")).toBeNull();
    expect(host.querySelector("dt")).toBeNull();
  });
});

describe("Changing the Offer", () => {
  it("asks first, naming what it touches, with nothing changed yet", async () => {
    await open();
    await press(button("Change Month product"));
    expect(need('[role="dialog"]').getAttribute("aria-label")).toBe("Change the month product?");
    expect(need('[role="dialog"] p').textContent).toBe(
      "The new value is live as soon as you save. 42 Collectors are on the Offer now.",
    );
    expect(need<HTMLInputElement>("#month-product-id").value).toBe("plus.month");
    expect(changes()).toEqual([]);
    expect(inSheet("Change month product").disabled).toBe(true);
  });

  it("names one Collector in the singular", async () => {
    stored = { ...PLACE, collectorsOnOffer: 1 };
    await open();
    await press(button("Change Year product"));
    expect(need('[role="dialog"] p').textContent).toBe(
      "The new value is live as soon as you save. 1 Collector is on the Offer now.",
    );
  });

  it("is off until a value differs and a reason is written", async () => {
    await open();
    await press(button("Change Year product"));
    const confirm = () => inSheet("Change year product");
    await type("year-product-id", "plus.year.2");
    expect(confirm().disabled).toBe(true);
    await type("offer-reason", "   ");
    expect(confirm().disabled).toBe(true);
    await type("offer-reason", "New price tier");
    expect(confirm().disabled).toBe(false);
    await type("year-product-id", "plus.year");
    expect(confirm().disabled).toBe(true);
    await type("year-product-id", "");
    expect(confirm().disabled).toBe(true);
  });

  it("shows now and after of what changed and nothing else", async () => {
    await open();
    await press(button("Change Year product"));
    await type("year-product-id", "plus.year.2");
    expect(changes()).toEqual([["Year IAP product id", "plus.year", "plus.year.2"]]);
    expect(patches).toEqual([]);
  });

  it("changes the trial's switch and days together", async () => {
    await open();
    await press(button("Change Trial"));
    expect(need('[role="dialog"]').getAttribute("aria-label")).toBe("Change the trial?");
    await type("trial-days", "7");
    await press(need('[role="dialog"] [role="switch"]'));
    expect(changes()).toEqual([
      ["Trial on", "On", "Off"],
      ["Trial days", "3", "7"],
    ]);
  });

  it("changes nothing on Cancel and starts clean the next time", async () => {
    await open();
    await press(button("Change Trial"));
    await type("trial-days", "7");
    await type("offer-reason", "Longer");
    await press(inSheet("Cancel"));
    expect(sheet()).toBeNull();
    expect(patches).toEqual([]);
    expect(rows()[2]?.[1]).toBe("3 days");

    await press(button("Change Trial"));
    expect(need<HTMLInputElement>("#trial-days").value).toBe("3");
    expect(need<HTMLTextAreaElement>("#offer-reason").value).toBe("");
  });

  it("saves with the reason once confirmed, says so in a toast, and shows who changed it", async () => {
    await open();
    await press(button("Change Trial"));
    await type("trial-days", "7");
    await type("offer-reason", "  Longer trial for the launch  ");
    await press(inSheet("Change trial"));
    expect(patches).toEqual([{ ...LIVE, trialDays: 7, reason: "Longer trial for the launch" }]);
    expect(sheet()).toBeNull();
    const toast = need(".toast");
    expect(toast.textContent).toContain("Offer saved.");
    expect(toast.querySelector("a")?.getAttribute("href")).toBe(
      "/audit?audit_action=offer.changed&audit_target=offer",
    );
    expect(rows()[2]).toEqual(["Trial", "7 days", "staff@example.com2026-12-04"]);

    await press(button("Change Trial"));
    await type("trial-days", "3");
    expect(changes()).toEqual([["Trial days", "7", "3"]]);
  });

  it("keeps the Sheet open with the message and the edits when the save is refused", async () => {
    await open();
    await press(button("Change Month product"));
    await type("month-product-id", "plus.month.2");
    await type("offer-reason", "Rename");
    refusal = json({ message: "Nothing to change: the Offer already has these values" }, 400);
    await press(inSheet("Change month product"));
    expect(need(".banner-error", sheet() ?? host).textContent).toBe(
      "Nothing to change: the Offer already has these values",
    );
    expect(host.querySelector(".toast")).toBeNull();
    expect(need<HTMLInputElement>("#month-product-id").value).toBe("plus.month.2");
    expect(rows()[0]?.[1]).toBe("plus.month");

    refusal = null;
    await press(inSheet("Change month product"));
    expect(sheet()).toBeNull();
    expect(need(".toast").textContent).toContain("Offer saved.");
    expect(rows()[0]?.[1]).toBe("plus.month.2");
  });

  it("sends one save and stays open while it is under way", async () => {
    let release = () => {};
    held = new Promise((resolve) => {
      release = resolve;
    });
    await open();
    await press(button("Change Trial"));
    await type("trial-days", "7");
    await type("offer-reason", "Longer");
    await press(inSheet("Change trial"));
    const working = sheet()?.querySelector<HTMLButtonElement>('button[aria-busy="true"]');
    expect(working?.textContent).toBe("Change trial");
    expect(working?.disabled).toBe(true);
    await act(async () => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    });
    expect(sheet()).not.toBeNull();
    expect(patches).toHaveLength(1);
    release();
    await settle();
    expect(sheet()).toBeNull();
  });
});
