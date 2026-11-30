import type { Entitlement } from "@kit/api-contract";
import { MONTH_NAMES } from "./profile-copy";
import { PLUS_COPY } from "./settings-copy";

const STORE_URLS = {
  iap_apple: "https://apps.apple.com/account/subscriptions",
  iap_google: "https://play.google.com/store/account/subscriptions",
} as const;

export type PlusPrimary =
  | { kind: "choose-plan"; label: string }
  | { kind: "manage"; label: string; url: string };

export type PlusPage = {
  title: string;
  sentence: string | null;
  wishes: string;
  recognition: string;
  primary: PlusPrimary | null;
};

function dayAndMonth(iso: string): string {
  const date = new Date(iso);
  return `${date.getDate()}. ${MONTH_NAMES[date.getMonth()]}`;
}

const withYear = (iso: string) => `${dayAndMonth(iso)} ${new Date(iso).getFullYear()}`;

const choosePlan: PlusPrimary = { kind: "choose-plan", label: PLUS_COPY.choosePlan };

/** The KitCollective+ page for an Entitlement. `wishCount` is null when it is not known. */
export function plusPage(
  entitlement: Entitlement | null,
  { wishCount }: { wishCount: number | null },
): PlusPage {
  const source = entitlement?.source ?? null;
  const expires = entitlement?.expires ?? null;

  if (entitlement?.live) {
    const live = {
      wishes: wishCount === null ? "" : String(wishCount),
      recognition: PLUS_COPY.unlimited,
    };
    if (source === "trial") {
      return {
        ...live,
        title: PLUS_COPY.trial,
        sentence: expires ? PLUS_COPY.trialEnds(dayAndMonth(expires)) : null,
        primary: choosePlan,
      };
    }
    const store = source === "iap_apple" || source === "iap_google" ? source : null;
    return {
      ...live,
      title: PLUS_COPY.paid,
      sentence: store && expires ? PLUS_COPY.renews(withYear(expires)) : null,
      primary: store ? { kind: "manage", label: PLUS_COPY.manage, url: STORE_URLS[store] } : null,
    };
  }

  const had = Boolean(entitlement?.trialUsed || source || expires);
  return {
    title: had ? PLUS_COPY.lapsed : PLUS_COPY.paid,
    sentence: had ? (expires ? PLUS_COPY.ended(dayAndMonth(expires)) : PLUS_COPY.wishesKept) : null,
    wishes: had ? PLUS_COPY.paused : PLUS_COPY.inactive,
    recognition: PLUS_COPY.limited,
    primary: choosePlan,
  };
}
