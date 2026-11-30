import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  COOKIE_ACTIONS,
  type CookieStore,
  consentFor,
  markCookiesAsked,
  shouldAskCookies,
} from "@/first-session/cookie-step";
import { collectionHref, createFirstSession, reduceFirstSession } from "@/first-session/session";
import { copy } from "@/locales";

function memoryStore(): CookieStore {
  const values = new Map<string, string>();
  return {
    get: async (key) => values.get(key) ?? null,
    set: async (key, value) => {
      values.set(key, value);
    },
  };
}

describe("cookie step choices", () => {
  it("gives accept and refuse the same weight, one tap each", () => {
    const accept = COOKIE_ACTIONS.find((action) => action.choice === "accept");
    const refuse = COOKIE_ACTIONS.find((action) => action.choice === "essential");

    expect(copy.firstSession.cookies.actions).toEqual({
      accept: "Acceptér alle",
      essential: "Kun nødvendige",
    });
    const sheet = readFileSync(join(__dirname, "../src/first-session/cookie-sheet.tsx"), "utf8");
    expect(sheet).toContain("label={copy.firstSession.cookies.actions[action.choice]}");
    expect(accept?.variant).toBe(refuse?.variant);
  });

  it("refusing stores nothing optional, whatever the switches say", () => {
    const switches = { analysis: true, marketing: true };

    expect(consentFor("essential", switches)).toEqual({ analysis: false, marketing: false });
    expect(consentFor("accept", { analysis: false, marketing: false })).toEqual({
      analysis: true,
      marketing: true,
    });
    expect(consentFor("confirm", { analysis: true, marketing: false })).toEqual({
      analysis: true,
      marketing: false,
    });
  });

  it("asks once on a device", async () => {
    const store = memoryStore();

    expect(await shouldAskCookies(store)).toBe(true);
    await markCookiesAsked(store);
    expect(await shouldAskCookies(store)).toBe(false);
  });

  it("asks again rather than never when the device cannot be read", async () => {
    const broken: CookieStore = {
      get: async () => {
        throw new Error("keychain");
      },
      set: async () => {
        throw new Error("keychain");
      },
    };

    expect(await shouldAskCookies(broken)).toBe(true);
    await expect(markCookiesAsked(broken)).resolves.toBeUndefined();
  });
});

describe("cookie step in the first session", () => {
  const door = reduceFirstSession(createFirstSession({ signedIn: false }), { type: "openDoor" });

  it("comes after sign-in, over the welcome screen, then goes to Samling", () => {
    const asked = reduceFirstSession(door, {
      type: "submitIdentity",
      method: "social",
      askCookies: true,
    });

    expect(asked.place).toBe("cookies");
    expect(asked.showsTabBar).toBe(false);

    const done = reduceFirstSession(asked, { type: "cookiesDone" });
    expect(done.place).toBe("collection");
    expect(collectionHref(done)).toBe("/(tabs)/collection");
  });

  it("carries a draft on to jersey details afterwards", () => {
    const withDraft = reduceFirstSession(
      reduceFirstSession(createFirstSession({ signedIn: false }), {
        type: "photosPicked",
        sessionId: "session-1",
      }),
      { type: "openDoorFromAnalysing" },
    );
    const asked = reduceFirstSession(withDraft, {
      type: "submitIdentity",
      method: "code",
      askCookies: true,
    });

    expect(asked.place).toBe("cookies");
    expect(reduceFirstSession(asked, { type: "cookiesDone" }).place).toBe("jersey-details");
  });

  it("is skipped when the device has already answered", () => {
    expect(reduceFirstSession(door, { type: "submitIdentity", method: "social" }).place).toBe(
      "collection",
    );
  });

  it("is never asked before a code is correct", () => {
    expect(
      reduceFirstSession(door, { type: "submitIdentity", method: "email", askCookies: true }).place,
    ).toBe("code");
  });
});
