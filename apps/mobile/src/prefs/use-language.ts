import type { UserLocale } from "@kit/domain";
import { setLocale } from "@/locales";
import { storeLocale } from "./locale-device";

/** The one place a language choice takes effect: now, and on the next start. */
export function applyLocale(locale: UserLocale): void {
  setLocale(locale);
  void storeLocale(locale);
}
