import type { IdentityLinkedAccount } from "@kit/api-contract";

/** `c•••@example.com`: enough to recognise the address, not enough to read it over a shoulder. */
export function maskEmail(email: string): string {
  const at = email.indexOf("@");
  return at > 0 ? `${email.charAt(0)}•••${email.slice(at)}` : email;
}

const PROVIDER_NAMES = { google: "Google", facebook: "Facebook" } as const;

export function loginMethods(linked: IdentityLinkedAccount[]): string {
  return [
    "E-mail",
    ...linked.filter((entry) => entry.linked).map((entry) => PROVIDER_NAMES[entry.provider]),
  ].join(", ");
}

/** What deleting the account removes. `jerseyCount` is null when it could not be fetched. */
export function deleteSentences(jerseyCount: number | null, platform: string): [string, string] {
  const jerseys =
    jerseyCount === null || jerseyCount === 0
      ? "alle dine trøjer"
      : jerseyCount === 1
        ? "din trøje"
        : `alle ${jerseyCount} trøjer`;
  const store = platform === "android" ? "Google Play" : "App Store";
  return [
    `Din profil og ${jerseys} slettes permanent. Det kan ikke fortrydes.`,
    `Et abonnement skal du selv opsige i ${store}.`,
  ];
}
