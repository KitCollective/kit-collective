import type { Entitlement } from "@kit/api-contract";
import { copy } from "@/locales";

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
  return copy.premium.page.dayAndMonth(date.getDate(), copy.profile.months[date.getMonth()] ?? "");
}

const withYear = (iso: string) =>
  copy.premium.page.withYear(dayAndMonth(iso), new Date(iso).getFullYear());

const choosePlan = (): PlusPrimary => ({
  kind: "choose-plan",
  label: copy.premium.page.choosePlan,
});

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
      recognition: copy.premium.page.unlimited,
    };
    if (source === "trial") {
      return {
        ...live,
        title: copy.premium.page.trial,
        sentence: expires ? copy.premium.page.trialEnds(dayAndMonth(expires)) : null,
        primary: choosePlan(),
      };
    }
    const store = source === "iap_apple" || source === "iap_google" ? source : null;
    return {
      ...live,
      title: copy.premium.name,
      sentence: store && expires ? copy.premium.page.renews(withYear(expires)) : null,
      primary: store
        ? { kind: "manage", label: copy.premium.page.manage, url: STORE_URLS[store] }
        : null,
    };
  }

  const had = Boolean(entitlement?.trialUsed || source || expires);
  return {
    title: had ? copy.premium.page.lapsed : copy.premium.name,
    sentence: had
      ? expires
        ? copy.premium.page.ended(dayAndMonth(expires))
        : copy.premium.page.wishesKept
      : null,
    wishes: had ? copy.premium.page.paused : copy.premium.page.inactive,
    recognition: copy.premium.page.limited,
    primary: choosePlan(),
  };
}
