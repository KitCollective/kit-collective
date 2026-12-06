// @vitest-environment jsdom
import type { IdentityMe } from "@kit/api-contract";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider } from "../auth/AuthProvider.js";
import { AccountPage } from "./AccountPage.js";

// Ticket 52: the Account page in the new shell follows the record-page layout
// (docs/design-system.md, Admin 2.0 · 4: a header with identity, state and actions on the right).

const STAFF: IdentityMe = {
  id: "00000000-0000-4000-8000-000000000052",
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

let host: HTMLElement;
let root: Root;

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

beforeEach(async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("fetch", async (input: string) => {
    const path = new URL(input).pathname.replace(/^\/v1/, "");
    return path === "/identity/me" ? json(200, STAFF) : json(200, { events: [] });
  });
  sessionStorage.setItem("kit.admin.session", JSON.stringify({ token: "t", user: STAFF }));
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => {
    root.render(
      <AuthProvider>
        <MemoryRouter>
          <AccountPage />
        </MemoryRouter>
      </AuthProvider>,
    );
  });
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
});

afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  sessionStorage.clear();
  vi.unstubAllGlobals();
});

describe("Account page", () => {
  it("heads the page with the signed-in Staff member, their access, and Revoke sessions on the right", () => {
    const header = host.querySelector("header");
    expect(header?.querySelector("h2")?.textContent).toBe("Account");
    expect(header?.textContent).toContain("staff@example.com");
    expect(header?.querySelector(".status-pill")?.textContent).toBe("Staff");
    expect(header?.querySelector(".avatar-initials--staff")?.textContent).toBe("ST");

    const actions = header?.querySelector(".record-header-actions");
    const revoke = actions?.querySelector("button");
    expect(revoke?.textContent).toBe("Revoke sessions");
    // Danger text in the open; the danger fill is only on the sheet's confirm button.
    expect(revoke?.className).toContain("btn-danger-text");
    expect(revoke?.className).not.toContain("btn-destructive");
  });

  it("keeps Auth events in a section of the main column, with no box around it", () => {
    const section = host.querySelector("section");
    expect(section?.querySelector("h3")?.textContent).toBe("Auth events");
    expect(host.querySelectorAll("section")).toHaveLength(1);
    expect(host.textContent).toContain("No Auth events yet");
  });
});
