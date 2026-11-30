import { copy } from "@/locales";

export type DoorSocialProvider = "google" | "facebook";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Syntactic check only: something@domain.tld. The server decides whether the address exists. */
export function isValidEmail(value: string): boolean {
  return EMAIL_PATTERN.test(value.trim());
}

/** The e-mail field's error, or null when the address can be sent. */
export function emailError(value: string): string | null {
  return isValidEmail(value) ? null : copy.firstSession.door.emailInvalid;
}

/** Bottom-toast copy when a provider sign-in is cancelled or fails. */
export function socialCancelledMessage(provider: DoorSocialProvider): string {
  return copy.firstSession.door.socialCancelled(copy.firstSession.door.providers[provider]);
}
