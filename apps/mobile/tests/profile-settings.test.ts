import type { Entitlement } from "@kit/api-contract";
import { describe, expect, it, vi } from "vitest";
import { logOut } from "../src/profile/log-out";
import { plusPage } from "../src/profile/plus-page";
import { deleteSentences, loginMethods, maskEmail } from "../src/profile/settings-view-model";

describe("maskEmail", () => {
  it("keeps the first letter and the domain", () => {
    expect(maskEmail("collector@example.com")).toBe("c•••@example.com");
  });

  it("leaves something that is not an address alone", () => {
    expect(maskEmail("collector")).toBe("collector");
  });
});

describe("loginMethods", () => {
  it("lists e-mail and the linked accounts only", () => {
    expect(
      loginMethods([
        { provider: "google", linked: true },
        { provider: "facebook", linked: false },
      ]),
    ).toBe("E-mail, Google");
    expect(loginMethods([])).toBe("E-mail");
  });
});

describe("deleteSentences", () => {
  it("names how many jerseys go and where a subscription is cancelled", () => {
    expect(deleteSentences(33, "ios")).toEqual([
      "Din profil og alle 33 trøjer slettes permanent. Det kan ikke fortrydes.",
      "Et abonnement skal du selv opsige i App Store.",
    ]);
    expect(deleteSentences(1, "android")).toEqual([
      "Din profil og din trøje slettes permanent. Det kan ikke fortrydes.",
      "Et abonnement skal du selv opsige i Google Play.",
    ]);
  });

  it("promises no number it does not have", () => {
    expect(deleteSentences(null, "ios")[0]).toBe(
      "Din profil og alle dine trøjer slettes permanent. Det kan ikke fortrydes.",
    );
  });
});

describe("logOut", () => {
  const actions = () => ({
    endSession: vi.fn(() => Promise.resolve()),
    endAllSessions: vi.fn(() => Promise.resolve()),
    forgetLocalSession: vi.fn(() => Promise.resolve()),
  });

  it("signs this device out even when the server cannot be told", async () => {
    const calls = actions();
    calls.endSession.mockRejectedValue(new Error("offline"));
    await expect(logOut("here", calls)).resolves.toBe("signed-out");
    expect(calls.forgetLocalSession).toHaveBeenCalled();
    expect(calls.endAllSessions).not.toHaveBeenCalled();
  });

  it("revokes every session before signing this device out", async () => {
    const calls = actions();
    await expect(logOut("everywhere", calls)).resolves.toBe("signed-out");
    expect(calls.endAllSessions).toHaveBeenCalled();
    expect(calls.forgetLocalSession).toHaveBeenCalled();
  });

  it("stays signed in when the other devices could not be signed out", async () => {
    const calls = actions();
    calls.endAllSessions.mockRejectedValue(new Error("offline"));
    await expect(logOut("everywhere", calls)).resolves.toBe("failed");
    expect(calls.forgetLocalSession).not.toHaveBeenCalled();
  });
});

describe("plusPage", () => {
  const entitlement = (overrides: Partial<Entitlement>): Entitlement => ({
    live: false,
    source: null,
    expires: null,
    trialUsed: false,
    ...overrides,
  });

  it("says when a trial ends and that nothing is charged", () => {
    const page = plusPage(
      entitlement({ live: true, source: "trial", expires: "2026-11-30T12:00:00.000Z" }),
      { wishCount: 3 },
    );
    expect(page).toMatchObject({
      title: "Gratis prøve",
      sentence: "Slutter 30. november. Intet trækkes.",
      wishes: "3",
      recognition: "Ubegrænset",
      primary: { kind: "choose-plan", label: "Vælg plan" },
    });
  });

  it("sends a paid plan to the store that sold it", () => {
    const page = plusPage(
      entitlement({ live: true, source: "iap_apple", expires: "2027-11-28T12:00:00.000Z" }),
      { wishCount: 3 },
    );
    expect(page).toMatchObject({
      title: "KitCollective+",
      sentence: "Fornyes 28. november 2027.",
      primary: {
        kind: "manage",
        label: "Administrer abonnement",
        url: "https://apps.apple.com/account/subscriptions",
      },
    });
  });

  it("keeps the wishes of a lapsed Collector on pause", () => {
    const page = plusPage(
      entitlement({ source: "trial", trialUsed: true, expires: "2026-10-12T12:00:00.000Z" }),
      { wishCount: null },
    );
    expect(page).toMatchObject({
      title: "Udløbet",
      sentence: "Sluttede 12. oktober. Dine ønsker er gemt.",
      wishes: "På pause",
      recognition: "Begrænset",
      primary: { kind: "choose-plan" },
    });
  });

  it("promises nothing to a Collector who never had Plus", () => {
    expect(plusPage(entitlement({}), { wishCount: null })).toMatchObject({
      title: "KitCollective+",
      sentence: null,
      wishes: "Ikke aktiv",
      recognition: "Begrænset",
    });
  });

  it("offers nothing to manage on a plan that no store sold", () => {
    const page = plusPage(entitlement({ live: true, source: "comp" }), {
      wishCount: 0,
    });
    expect(page.primary).toBeNull();
    expect(page.sentence).toBeNull();
  });
});
