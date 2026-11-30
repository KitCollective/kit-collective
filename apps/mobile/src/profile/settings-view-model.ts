import type { IdentityLinkedAccount } from "@kit/api-contract";
import { copy } from "@/locales";

/** `c•••@example.com`: enough to recognise the address, not enough to read it over a shoulder. */
export function maskEmail(email: string): string {
  const at = email.indexOf("@");
  return at > 0 ? `${email.charAt(0)}•••${email.slice(at)}` : email;
}

export function loginMethods(linked: IdentityLinkedAccount[]): string {
  const names = copy.prefs.loginProviders;
  return [
    names.email,
    ...linked.filter((entry) => entry.linked).map((entry) => names[entry.provider]),
  ].join(", ");
}

/** What deleting the account removes. `jerseyCount` is null when it could not be fetched. */
export function deleteSentences(jerseyCount: number | null, platform: string): [string, string] {
  const store = platform === "android" ? copy.settings.googlePlay : copy.settings.appStore;
  return [copy.settings.deleteConsequence(jerseyCount), copy.settings.deleteSubscription(store)];
}
