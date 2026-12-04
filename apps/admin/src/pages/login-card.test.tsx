// @vitest-environment jsdom
import type { IdentityMe } from "@kit/api-contract";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider } from "../auth/AuthProvider.js";
import { RequireAdmin } from "../auth/RequireAdmin.js";
import { LoginPage } from "./LoginPage.js";
import { ResetCompletePage } from "./ResetCompletePage.js";
import { ResetRequestPage } from "./ResetRequestPage.js";
import { VerifyPage } from "./VerifyPage.js";

// Ticket 52: the sign-in, reset and verify cards (docs/design-system.md, Admin 2.0 · Login and reset).

const STORAGE_KEY = "kit.admin.session";
const NO_STAFF_ACCESS = "This account has no Staff access";
const RESET_ANSWER = "If an account exists for that e-mail, a reset link is on its way.";

function me(role: IdentityMe["role"], email: string): IdentityMe {
  return {
    id: "00000000-0000-4000-8000-000000000052",
    email,
    role,
    handle: "card_user",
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
}

function session(role: IdentityMe["role"], email: string, accessToken: string) {
  return { accessToken, user: me(role, email) };
}

type Handler = (path: string, init: RequestInit) => Response | Promise<Response>;
type Sent = { path: string; method: string; authorization: string | null; body: unknown };

let handler: Handler;
let sent: Sent[];
let host: HTMLElement;
let root: Root;

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

function Workspace() {
  const { pathname } = useLocation();
  return <p data-testid="workspace">workspace {pathname}</p>;
}

async function settle() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

async function open(entry: string) {
  await act(async () => {
    root.render(
      <AuthProvider>
        <MemoryRouter initialEntries={[entry]}>
          <Routes>
            <Route
              path="/login"
              element={<LoginPage requestIdToken={async () => "google-id-token"} />}
            />
            <Route path="/reset" element={<ResetRequestPage />} />
            <Route path="/reset/complete" element={<ResetCompletePage />} />
            <Route path="/verify" element={<VerifyPage />} />
            <Route element={<RequireAdmin />}>
              <Route path="*" element={<Workspace />} />
            </Route>
          </Routes>
        </MemoryRouter>
      </AuthProvider>,
    );
  });
  await settle();
}

function field(id: string): HTMLInputElement {
  const input = host.querySelector<HTMLInputElement>(`#${id}`);
  if (!input) {
    throw new Error(`no field #${id}`);
  }
  return input;
}

async function type(id: string, value: string) {
  await act(async () => {
    const input = field(id);
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

async function submit() {
  await act(async () => {
    host.querySelector("form")?.requestSubmit();
  });
  await settle();
}

async function signIn(email: string, password: string) {
  await type("email", email);
  await type("password", password);
  await submit();
}

function messages(): string[] {
  return [...host.querySelectorAll("[role=alert]")].map((node) => node.textContent ?? "");
}

/** The one message sits above the fields: it comes before the first input in the form. */
function messageIsAboveFields() {
  const message = host.querySelector("form [role=alert]");
  const firstInput = host.querySelector("form input");
  return Boolean(
    message &&
      firstInput &&
      message.compareDocumentPosition(firstInput) & Node.DOCUMENT_POSITION_FOLLOWING,
  );
}

function focusedId() {
  return document.activeElement?.id ?? null;
}

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  sent = [];
  handler = () => json(404, { message: "Not found" });
  vi.stubGlobal("fetch", async (input: string, init: RequestInit = {}) => {
    const path = new URL(input).pathname.replace(/^\/v1/, "");
    sent.push({
      path,
      method: init.method ?? "GET",
      authorization: new Headers(init.headers).get("authorization"),
      body: typeof init.body === "string" ? JSON.parse(init.body) : null,
    });
    return handler(path, init);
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
});

describe("Sign in card", () => {
  it("shows the lockup, Sign in to Admin, e-mail, password with Forgot it?, Sign in, Google, Facebook", async () => {
    await open("/login");

    const card = host.querySelector("form");
    expect(card?.querySelector("img")?.getAttribute("src")).toBe(
      "/assets/kitcollective-lockup-black.svg",
    );
    expect(card?.querySelector("h1")?.textContent).toBe("Sign in to Admin");
    expect(host.querySelector("label[for=email]")?.textContent).toBe("E-mail");
    expect(host.querySelector("label[for=password]")?.textContent).toBe("Password");

    const forgot = [...host.querySelectorAll("a")].find(
      (link) => link.textContent === "Forgot it?",
    );
    expect(forgot?.getAttribute("href")).toBe("/reset");
    // "Forgot it?" belongs to the password field, between its label and the Sign in button.
    const password = field("password");
    expect(forgot && password.compareDocumentPosition(forgot)).toBe(
      Node.DOCUMENT_POSITION_PRECEDING,
    );

    const order = [...(card?.querySelectorAll("input, button") ?? [])].map((node) =>
      node instanceof HTMLInputElement ? `#${node.id}` : (node.textContent ?? ""),
    );
    expect(order).toEqual([
      "#email",
      "#password",
      "Sign in",
      "Continue with Google",
      "Continue with Facebook",
    ]);
  });

  it("tells a Collector without Staff access so, keeps them out and ends the session it got", async () => {
    handler = (path) => {
      if (path === "/identity/login") {
        return json(200, session("user", "collector@example.com", "collector-token"));
      }
      if (path === "/identity/logout") {
        return new Response(null, { status: 204 });
      }
      return json(401, { message: "Unauthorized" });
    };
    await open("/login");

    await signIn("collector@example.com", "a-password");

    expect(messages()).toEqual([NO_STAFF_ACCESS]);
    expect(messageIsAboveFields()).toBe(true);
    expect(host.querySelector("[data-testid=workspace]")).toBeNull();
    expect(sessionStorage.getItem(STORAGE_KEY)).toBeNull();
    expect(focusedId()).toBe("email");
    expect(field("email").getAttribute("aria-invalid")).toBe("true");
    expect(
      sent.some(
        (request) =>
          request.path === "/identity/logout" &&
          request.method === "POST" &&
          request.authorization === "Bearer collector-token",
      ),
    ).toBe(true);
  });

  it("tells a Collector without Staff access so after Google as well", async () => {
    handler = (path) =>
      path === "/identity/social"
        ? json(200, session("user", "collector@example.com", "social-token"))
        : new Response(null, { status: 204 });
    await open("/login");

    const google = [...host.querySelectorAll("button")].find(
      (button) => button.textContent === "Continue with Google",
    );
    await act(async () => google?.click());
    await settle();
    await settle();

    expect(messages()).toEqual([NO_STAFF_ACCESS]);
    expect(host.querySelector("[data-testid=workspace]")).toBeNull();
    expect(
      sent.some(
        (request) =>
          request.path === "/identity/logout" && request.authorization === "Bearer social-token",
      ),
    ).toBe(true);
  });

  it("lets Staff in", async () => {
    handler = (path) =>
      path === "/identity/login"
        ? json(200, session("admin", "staff@example.com", "staff-token"))
        : json(200, me("admin", "staff@example.com"));
    await open("/login");

    await signIn("staff@example.com", "a-password");

    expect(host.querySelector("[data-testid=workspace]")).not.toBeNull();
    expect(sent.some((request) => request.path === "/identity/logout")).toBe(false);
  });

  it("shows one message above the fields and focuses the e-mail when sign-in is refused", async () => {
    handler = () => json(401, { message: "Unauthorized" });
    await open("/login");

    await signIn("staff@example.com", "wrong-password");

    expect(messages()).toEqual(["Invalid email or password"]);
    expect(host.querySelector("[role=alert]")?.className).toBe("banner-error");
    expect(messageIsAboveFields()).toBe(true);
    expect(focusedId()).toBe("email");
  });

  it("asks for the first missing field, focuses it and sends nothing", async () => {
    await open("/login");

    await submit();
    expect(messages()).toEqual(["Enter your e-mail."]);
    expect(focusedId()).toBe("email");
    expect(field("email").getAttribute("aria-invalid")).toBe("true");
    expect(field("password").getAttribute("aria-invalid")).toBeNull();

    await type("email", "staff@example.com");
    await submit();
    expect(messages()).toEqual(["Enter your password."]);
    expect(focusedId()).toBe("password");
    expect(field("email").getAttribute("aria-invalid")).toBeNull();
    expect(field("password").getAttribute("aria-invalid")).toBe("true");

    expect(sent.filter((request) => request.path.startsWith("/identity/login"))).toEqual([]);
  });

  it("names the message as the description of the field that has the error", async () => {
    await open("/login");
    await submit();

    const describedBy = field("email").getAttribute("aria-describedby");
    expect(describedBy).toBeTruthy();
    expect(host.querySelector(`#${describedBy}`)?.textContent).toBe("Enter your e-mail.");
  });

  it("keeps to one message when the session had ended and sign-in then fails", async () => {
    sessionStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ token: "old-token", user: me("admin", "staff@example.com") }),
    );
    handler = () => json(401, { message: "Unauthorized" });
    await open("/");
    expect(messages()).toEqual(["Your session has ended. Sign in again."]);

    await signIn("staff@example.com", "wrong-password");

    expect(messages()).toEqual(["Invalid email or password"]);
  });

  it("shows the throttle as the one message", async () => {
    handler = () => json(429, { message: "Too Many Requests" });
    await open("/login");

    await signIn("staff@example.com", "a-password");

    expect(messages()).toEqual(["Too many attempts. Wait a moment and try again."]);
    // A wait, not a wrong field: a warning, and no field is marked.
    expect(host.querySelector("[role=alert]")?.className).toBe("banner-warning");
    expect(host.querySelector("[aria-invalid]")).toBeNull();
  });
});

describe("Reset card", () => {
  it("is the same card with one field and a link back to sign in", async () => {
    await open("/reset");

    expect(host.querySelector("form img")?.getAttribute("src")).toBe(
      "/assets/kitcollective-lockup-black.svg",
    );
    expect(host.querySelectorAll("form input")).toHaveLength(1);
    expect(host.querySelector("label[for=email]")?.textContent).toBe("E-mail");
    const back = [...host.querySelectorAll("a")].find(
      (link) => link.textContent === "Back to sign in",
    );
    expect(back?.getAttribute("href")).toBe("/login");
  });

  it("answers the same sentence for an address that exists and one that does not", async () => {
    handler = () => json(200, { accepted: true });
    const answers: string[] = [];
    for (const email of ["staff@example.com", "nobody@example.com"]) {
      await open("/reset");
      await type("email", email);
      await submit();
      answers.push(host.querySelector("form")?.textContent ?? "");
      await act(async () => root.unmount());
      root = createRoot(host);
    }

    expect(answers[0]).toContain(RESET_ANSWER);
    expect(answers[1]).toBe(answers[0]);
    expect(answers[0]).not.toContain("staff@example.com");
    expect(sent.map((request) => request.body)).toEqual([
      { email: "staff@example.com" },
      { email: "nobody@example.com" },
    ]);
  });

  it("asks for the e-mail, focuses it and sends nothing", async () => {
    await open("/reset");

    await submit();

    expect(messages()).toEqual(["Enter your e-mail."]);
    expect(messageIsAboveFields()).toBe(true);
    expect(focusedId()).toBe("email");
    expect(sent).toEqual([]);
  });

  it("shows a failed request above the field and focuses it", async () => {
    handler = () => json(500, { message: "Internal" });
    await open("/reset");

    await type("email", "staff@example.com");
    await submit();

    expect(messages()).toEqual(["Could not send a reset link."]);
    expect(focusedId()).toBe("email");
  });
});

describe("New password card", () => {
  it("keeps the code from the link and asks for a new password of at least 8 characters", async () => {
    await open("/reset/complete?token=link-code");

    expect(field("token").value).toBe("link-code");
    await type("password", "short");
    await submit();

    expect(messages()).toEqual(["Use at least 8 characters."]);
    expect(messageIsAboveFields()).toBe(true);
    expect(focusedId()).toBe("password");
    expect(sent).toEqual([]);
  });

  it("asks for the code first when both fields are empty", async () => {
    await open("/reset/complete");

    await submit();

    expect(messages()).toEqual(["Enter the code from the e-mail."]);
    expect(focusedId()).toBe("token");
  });

  it("puts a refused code above the fields and focuses the code", async () => {
    handler = () => json(400, { message: "Invalid token" });
    await open("/reset/complete?token=old-code");

    await type("password", "a-new-password");
    await submit();

    expect(messages()).toEqual(["This link is invalid or expired."]);
    expect(focusedId()).toBe("token");
    expect(sent.map((request) => request.body)).toEqual([
      { token: "old-code", password: "a-new-password" },
    ]);
  });

  it("confirms a saved password", async () => {
    handler = () => json(200, { accepted: true });
    await open("/reset/complete?token=good-code");

    await type("password", "a-new-password");
    await submit();

    expect(host.textContent).toContain("Password updated. Other sessions were revoked.");
    expect(messages()).toEqual([]);
  });
});

describe("Verify card", () => {
  it("asks for the code, focuses it and sends nothing", async () => {
    await open("/verify");

    await submit();

    expect(messages()).toEqual(["Enter the code from the e-mail."]);
    expect(focusedId()).toBe("token");
    expect(sent).toEqual([]);
  });

  it("puts a refused code above the field and focuses it", async () => {
    handler = () => json(400, { message: "Invalid token" });
    await open("/verify?token=old-code");

    await submit();

    expect(messages()).toEqual(["This link is invalid or expired."]);
    expect(messageIsAboveFields()).toBe(true);
    expect(focusedId()).toBe("token");
  });

  it("confirms a verified e-mail", async () => {
    handler = () => json(200, { emailVerified: true });
    await open("/verify?token=good-code");

    await submit();

    expect(messages()).toEqual([]);
    expect(host.textContent).toContain("E-mail verified. You can sign in.");
  });
});
