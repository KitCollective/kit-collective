import { type CookieConsent, essentialOnlyCookieConsent } from "@kit/api-contract";
import { useEffect, useRef, useState } from "react";
import { fetchCookieConsent, updateCookieConsent } from "@/api/identity";
import { useAuth } from "@/auth/AuthProvider";
import { loadAnalysisIfConsented } from "@/consent/analysis-loader";
import { COOKIE_ACTIONS, type CookieChoice, consentFor } from "@/first-session/cookie-step";
import { copy } from "@/locales";
import { Banner, Button, ListRow, Sheet, Stack } from "@/ui";

type CookieSheetProps = {
  visible: boolean;
  /** The choice is saved on the account. */
  onAnswered: () => void;
  /** Closed without answering: nothing is changed and the device is asked again. */
  onDismiss: () => void;
};

/** The cookie step of the first session. Optional cookies stay off until one is chosen. */
export function CookieSheet({ visible, onAnswered, onDismiss }: CookieSheetProps) {
  const { accessToken } = useAuth();
  const [switches, setSwitches] = useState<CookieConsent>(essentialOnlyCookieConsent);
  const [saving, setSaving] = useState<CookieChoice | null>(null);
  const [failed, setFailed] = useState(false);
  const touched = useRef(false);

  // An account that chose before keeps its choice on the switches.
  useEffect(() => {
    if (!visible || !accessToken) {
      return;
    }
    let active = true;
    fetchCookieConsent(accessToken).then(
      (current) => {
        if (active && !touched.current) {
          setSwitches(current);
        }
      },
      () => {
        // The switches stay off, which is the safe answer.
      },
    );
    return () => {
      active = false;
    };
  }, [accessToken, visible]);

  function change(next: Partial<CookieConsent>) {
    touched.current = true;
    setSwitches((current) => ({ ...current, ...next }));
  }

  async function choose(choice: CookieChoice) {
    if (!accessToken || saving) {
      return;
    }
    setSaving(choice);
    setFailed(false);
    try {
      const saved = await updateCookieConsent(accessToken, consentFor(choice, switches));
      loadAnalysisIfConsented(saved);
      onAnswered();
    } catch {
      setFailed(true);
    } finally {
      setSaving(null);
    }
  }

  return (
    <Sheet
      visible={visible}
      title={copy.firstSession.cookies.title}
      onDismiss={onDismiss}
      dismissLabel={copy.firstSession.cookies.dismiss}
      testID="cookie-sheet"
    >
      <Stack>
        <ListRow
          flush
          variant="status"
          title={copy.firstSession.cookies.necessary}
          status={copy.firstSession.cookies.necessaryStatus}
        />
        <ListRow
          flush
          variant="switch"
          title={copy.firstSession.cookies.analysis}
          helper={copy.firstSession.cookies.analysisHelper}
          testID="cookie-analysis"
          on={switches.analysis}
          onChange={(analysis) => change({ analysis })}
        />
        <ListRow
          flush
          variant="switch"
          title={copy.firstSession.cookies.marketing}
          helper={copy.firstSession.cookies.marketingHelper}
          testID="cookie-marketing"
          on={switches.marketing}
          onChange={(marketing) => change({ marketing })}
        />
      </Stack>
      {failed ? (
        <Banner
          variant="error"
          title={copy.firstSession.cookies.saveFailed}
          testID="cookie-failed"
        />
      ) : null}
      <Stack gap="sm">
        {COOKIE_ACTIONS.map((action) => (
          <Button
            key={action.choice}
            label={copy.firstSession.cookies.actions[action.choice]}
            testID={`cookie-${action.choice}`}
            variant={action.variant}
            loading={saving === action.choice}
            disabled={saving !== null && saving !== action.choice}
            onPress={() => {
              void choose(action.choice);
            }}
          />
        ))}
        <Button
          label={copy.firstSession.cookies.confirm}
          testID="cookie-confirm"
          variant="text"
          loading={saving === "confirm"}
          disabled={saving !== null && saving !== "confirm"}
          onPress={() => {
            void choose("confirm");
          }}
        />
      </Stack>
    </Sheet>
  );
}
