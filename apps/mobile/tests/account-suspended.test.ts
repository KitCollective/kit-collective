import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiFetch, onAccountSuspended } from "../src/api/api-fetch";
import { resolveAuthErrorFeedback } from "../src/auth/auth-error-feedback";
import {
  IdentityAuthError,
  identityAuthErrorWithCode,
  isAccountSuspendedError,
} from "../src/auth/identity-auth-error";
import { suspendedNotice, suspendedSessionEnd } from "../src/auth/suspended-session";
import { codeFailureFromError } from "../src/first-session/code-entry";
import { copy } from "../src/locales";
import { auth as authDa } from "../src/locales/da/auth";
import { auth as authEn } from "../src/locales/en/auth";

const suspendedBody = { code: "ACCOUNT_SUSPENDED", message: "This account is suspended." };

function answer(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

/** The error a sign-in route answers for a suspended account, as the app reads it. */
function refusedSignIn(): Promise<IdentityAuthError> {
  return identityAuthErrorWithCode(answer(403, { ...suspendedBody, statusCode: 403 }), {
    fallbackMessage: "Kunne ikke logge ind",
  });
}

describe("a sign-in the API refuses as suspended (ticket 29)", () => {
  it("keeps the code from the answer, and only that code counts as suspended", async () => {
    const error = await refusedSignIn();
    expect(error.status).toBe(403);
    expect(isAccountSuspendedError(error)).toBe(true);

    const wrongCode = await identityAuthErrorWithCode(answer(401, { message: "Invalid code" }), {
      fallbackMessage: "Forkert kode",
    });
    expect(isAccountSuspendedError(wrongCode)).toBe(false);
    expect(isAccountSuspendedError(new Error("ACCOUNT_SUSPENDED"))).toBe(false);
    const notJson = await identityAuthErrorWithCode(new Response("<html>", { status: 403 }), {
      fallbackMessage: "Kunne ikke logge ind",
    });
    expect(isAccountSuspendedError(notJson)).toBe(false);
  });

  it("shows the suspended Banner on the door, not a field error or the throttle Banner", async () => {
    expect(resolveAuthErrorFeedback(await refusedSignIn(), "Fallback")).toEqual({
      fieldError: null,
      showThrottleBanner: false,
      showSuspendedBanner: true,
    });
    expect(resolveAuthErrorFeedback(new IdentityAuthError(429, "x"), "Fallback")).toEqual({
      fieldError: null,
      showThrottleBanner: true,
      showSuspendedBanner: false,
    });
  });

  it("is its own outcome on the code screen, not a wrong code", async () => {
    expect(codeFailureFromError(await refusedSignIn())).toBe("suspended");
    expect(codeFailureFromError(new IdentityAuthError(403, "x"))).toBe("failed");
  });

  it("is what the code screen and every social button show, through the same Banner", () => {
    const host = readFileSync(join(__dirname, "../app/(first-session)/index.tsx"), "utf8");
    // The e-mail and the social buttons read the flag from the feedback; the code step from its
    // own outcome. The door and the code screen both show it.
    expect(host.match(/setShowSuspendedBanner\(feedback\.showSuspendedBanner\)/g)).toHaveLength(2);
    expect(host).toMatch(/failure === "suspended"\) \{[^}]*setShowSuspendedBanner\(true\)/);
    expect(host).toContain("showSuspendedBanner={showSuspendedBanner}");
    for (const screen of ["door-faces.tsx", "code-screen.tsx"]) {
      const source = readFileSync(join(__dirname, "../src/first-session", screen), "utf8");
      expect(source).toContain("<SuspendedBanner");
    }
  });
});

describe("a live session that ends as suspended (ticket 29)", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("tells the app when a signed-in call answers 401 ACCOUNT_SUSPENDED, and passes the answer on", async () => {
    const heard = vi.fn();
    const stop = onAccountSuspended(heard);
    try {
      vi.stubGlobal("fetch", async () => answer(401, { ...suspendedBody, statusCode: 401 }));
      const response = await apiFetch("https://api.test/v1/collection/jerseys", {
        headers: { Authorization: "Bearer t" },
      });
      expect(response.status).toBe(401);
      expect(heard).toHaveBeenCalledTimes(1);

      vi.stubGlobal("fetch", async () => answer(401, { message: "Unauthorized" }));
      await apiFetch("https://api.test/v1/collection/jerseys");
      vi.stubGlobal("fetch", async () => answer(403, suspendedBody));
      await apiFetch("https://api.test/v1/identity/code/verify");
      expect(heard).toHaveBeenCalledTimes(1);
    } finally {
      stop();
    }
  });

  it("signs out and shows the message once, however many calls fail at once", async () => {
    const signOut = vi.fn(async () => {});
    const show = vi.fn();
    const end = suspendedSessionEnd({ signOut, show });

    await Promise.all([end.run(), end.run(), end.run()]);
    expect(signOut).toHaveBeenCalledTimes(1);
    expect(show).toHaveBeenCalledTimes(1);
    expect(show).toHaveBeenCalledWith(suspendedNotice(null));

    end.reset();
    await end.run();
    expect(signOut).toHaveBeenCalledTimes(2);
  });
});

describe("the suspended message (ticket 29)", () => {
  it("is in both locales, says the account is suspended and not why", () => {
    for (const locale of [authDa, authEn]) {
      const text = `${locale.suspended.title} ${locale.suspended.message(null)}`;
      expect(text.length).toBeGreaterThan(20);
      expect(text).not.toMatch(/spam|reason|årsag|fordi|because/i);
    }
    expect(copy.auth.suspended.title).toBe(authDa.suspended.title);
  });

  it("names the support address when the app has one", () => {
    expect(authDa.suspended.message("support@example.com")).toContain("support@example.com");
    expect(authEn.suspended.message("support@example.com")).toContain("support@example.com");
    expect(suspendedNotice("support@example.com").message).toContain("support@example.com");
  });
});
