import {
  acceptAllCookieConsent,
  type CookieConsent,
  essentialOnlyCookieConsent,
} from "@kit/api-contract";

export type CookieChoice = "accept" | "essential" | "confirm";

export const COOKIE_TITLE = "Cookies";
export const COOKIE_NECESSARY_LABEL = "Nødvendige";
export const COOKIE_NECESSARY_STATUS = "Altid aktive";
export const COOKIE_ANALYSIS_LABEL = "Analyse";
export const COOKIE_ANALYSIS_HELPER = "Hjælper os med at forbedre appen.";
export const COOKIE_MARKETING_LABEL = "Marketing";
export const COOKIE_MARKETING_HELPER = "Relevante tilbud og nyheder.";
export const COOKIE_CONFIRM_LABEL = "Bekræft mine valg";
export const COOKIE_SAVE_FAILED = "Kunne ikke gemme dit valg. Prøv igen.";
export const COOKIE_DISMISS_LABEL = "Luk cookies";

/** Accept and refuse are drawn the same: refusing must be as easy as accepting. */
export const COOKIE_ACTIONS = [
  { choice: "accept", label: "Acceptér alle", variant: "secondary" },
  { choice: "essential", label: "Kun nødvendige", variant: "secondary" },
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
