import type { CookieConsent } from "@kit/api-contract";
import { useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { Linking, View } from "react-native";
import Toast from "react-native-toast-message";
import { fetchCookieConsent, updateCookieConsent } from "@/api/identity";
import { useAuth } from "@/auth/AuthProvider";
import { loadAnalysisIfConsented } from "@/consent/analysis-loader";
import { COOKIE_ACTIONS, type CookieChoice, consentFor } from "@/first-session/cookie-step";
import { useKitTheme } from "@/kit-theme";
import { legalRows } from "@/links/legal-links";
import { copy } from "@/locales";
import { DockedBody } from "@/profile/bottom-dock";
import { ProfileScroll } from "@/profile/profile-scroll";
import { profileStyle } from "@/profile/profile-style";
import { SectionHeading } from "@/profile/section";
import { useLoaded } from "@/profile/use-loaded";
import { Button, DrillHeader, EmptyState, ListRow, Screen } from "@/ui";

/** Refuse on the left, accept on the right: the same size and the same look. */
const ANSWERS = [...COOKIE_ACTIONS].reverse();

export default function DataConsentScreen() {
  const router = useRouter();
  const style = profileStyle(useKitTheme());
  const { accessToken } = useAuth();
  /** The switches as set here; null while they still mirror what is saved. */
  const [draft, setDraft] = useState<CookieConsent | null>(null);
  const [saved, setSaved] = useState<CookieConsent | null>(null);
  const [saving, setSaving] = useState<CookieChoice | null>(null);

  const load = useCallback(async () => {
    if (!accessToken) {
      throw new Error("Signed out");
    }
    const current = await fetchCookieConsent(accessToken);
    loadAnalysisIfConsented(current);
    return current;
  }, [accessToken]);
  const { state, reload } = useLoaded(load);

  const shown = draft ?? saved ?? (state.status === "ready" ? state.value : null);
  const privacy = legalRows().filter((row) => row.id === "privacy");
  const text = copy.settings.consent;
  const cookies = copy.firstSession.cookies;

  async function save(choice: CookieChoice, switches: CookieConsent) {
    if (!accessToken) {
      return false;
    }
    setSaving(choice);
    try {
      const next = await updateCookieConsent(accessToken, consentFor(choice, switches));
      loadAnalysisIfConsented(next);
      setSaved(next);
      setDraft(null);
      return true;
    } catch {
      Toast.show({ type: "kitError", position: "bottom", text1: cookies.saveFailed });
      return false;
    } finally {
      setSaving(null);
    }
  }

  return (
    <Screen testID="profile-data-consent">
      <DrillHeader title={text.title} backLabel={copy.profile.back} onBack={() => router.back()} />
      {state.status === "error" ? (
        <EmptyState
          title={text.loadFailed}
          action={{ label: copy.profile.retry, onPress: reload }}
        />
      ) : null}
      {shown ? (
        <DockedBody
          dock={
            <>
              <View style={style.pair}>
                {ANSWERS.map((action) => (
                  <View key={action.choice} style={style.half}>
                    <Button
                      variant={action.variant}
                      label={cookies.actions[action.choice]}
                      loading={saving === action.choice}
                      disabled={saving !== null && saving !== action.choice}
                      onPress={() => void save(action.choice, shown)}
                      testID={`consent-${action.choice}`}
                    />
                  </View>
                ))}
              </View>
              <Button
                variant="text"
                label={text.save}
                loading={saving === "confirm"}
                disabled={saving !== null && saving !== "confirm"}
                onPress={() => void save("confirm", shown).then((ok) => ok && router.back())}
                testID="consent-save"
              />
            </>
          }
        >
          <ProfileScroll>
            <SectionHeading title={text.section} />
            <ListRow variant="status" title={cookies.necessary} status={cookies.necessaryStatus} />
            <ListRow
              variant="switch"
              title={cookies.analysis}
              helper={cookies.analysisHelper}
              on={shown.analysis}
              disabled={saving !== null}
              onChange={(analysis) => setDraft({ ...shown, analysis })}
              testID="consent-analysis"
            />
            <ListRow
              variant="switch"
              title={cookies.marketing}
              helper={cookies.marketingHelper}
              on={shown.marketing}
              disabled={saving !== null}
              onChange={(marketing) => setDraft({ ...shown, marketing })}
              testID="consent-marketing"
            />
            <SectionHeading title={text.dataSection} />
            <ListRow
              variant="link"
              title={text.myData}
              onPress={() => router.push("/(tabs)/profile/my-data")}
              testID="consent-my-data"
            />
            {privacy.map((row) => (
              <ListRow
                key={row.id}
                variant="link"
                title={row.title}
                onPress={() => void Linking.openURL(row.url)}
              />
            ))}
          </ProfileScroll>
        </DockedBody>
      ) : null}
    </Screen>
  );
}
