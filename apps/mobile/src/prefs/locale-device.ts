import type { UserLocale } from "@kit/domain";
import { USER_LOCALES } from "@kit/domain";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

const KEY = "kit.locale";

/** Same storage split as the sticky size: SecureStore on device, localStorage on Expo Web. */
export async function readStoredLocale(): Promise<UserLocale | null> {
  try {
    const value =
      Platform.OS === "web"
        ? globalThis.localStorage.getItem(KEY)
        : await SecureStore.getItemAsync(KEY);
    return USER_LOCALES.find((locale) => locale === value) ?? null;
  } catch {
    return null;
  }
}

export async function storeLocale(locale: UserLocale): Promise<void> {
  try {
    if (Platform.OS === "web") {
      globalThis.localStorage.setItem(KEY, locale);
      return;
    }
    await SecureStore.setItemAsync(KEY, locale);
  } catch {
    // The language still changes for this run; only the next start falls back to the server.
  }
}
