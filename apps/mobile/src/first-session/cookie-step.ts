import {
  acceptAllCookieConsent,
  type CookieConsent,
  essentialOnlyCookieConsent,
} from "@kit/api-contract";

export type CookieChoice = "accept" | "essential" | "confirm";

/** Accept and refuse are drawn the same: refusing must be as easy as accepting. */
export const COOKIE_ACTIONS = [
  { choice: "accept", variant: "secondary" },
  { choice: "essential", variant: "secondary" },
] as const;

export function consentFor(choice: CookieChoice, switches: CookieConsent): CookieConsent {
  switch (choice) {
    case "accept":
      return acceptAllCookieConsent();
    case "essential":
      return essentialOnlyCookieConsent();
    case "confirm":
      return { analysis: switches.analysis, marketing: switches.marketing };
  }
}

export type CookieStore = {
  get: (key: string) => Promise<string | null>;
  set: (key: string, value: string) => Promise<void>;
};

const ASKED_KEY = "kc.first-session.cookies-asked";

/** The first session asks once per device. A device that cannot be read is asked again. */
export async function shouldAskCookies(store: CookieStore): Promise<boolean> {
  try {
    return (await store.get(ASKED_KEY)) === null;
  } catch {
    return true;
  }
}

export async function markCookiesAsked(store: CookieStore): Promise<void> {
  try {
    await store.set(ASKED_KEY, "1");
  } catch {
    // The answer is saved on the account; only the memory of having asked is lost.
  }
}
