import { useEffect, useRef } from "react";
import { fetchPrefs } from "@/api/identity";
import { useAuth } from "@/auth/AuthProvider";
import { setLocale } from "@/locales";
import { readStoredLocale } from "./locale-device";
import { applyLocale } from "./use-language";

/**
 * Renders nothing. Starts in the language last chosen on this phone, then follows the
 * signed-in collector's saved choice, so a new phone reads the language they picked before.
 */
export function LocaleBinding() {
  const { accessToken } = useAuth();
  // The account's saved choice beats the phone's, whichever answer comes first.
  const serverApplied = useRef(false);

  useEffect(() => {
    let current = true;
    void readStoredLocale().then((stored) => {
      if (current && stored && !serverApplied.current) {
        setLocale(stored);
      }
    });
    return () => {
      current = false;
    };
  }, []);

  useEffect(() => {
    if (!accessToken) {
      return;
    }
    let current = true;
    void fetchPrefs(accessToken)
      .then((prefs) => {
        if (current) {
          serverApplied.current = true;
          applyLocale(prefs.locale);
        }
      })
      .catch(() => undefined);
    return () => {
      current = false;
    };
  }, [accessToken]);

  return null;
}
