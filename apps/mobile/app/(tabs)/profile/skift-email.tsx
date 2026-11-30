import { useRouter } from "expo-router";
import { useRef, useState } from "react";
import Toast from "react-native-toast-message";
import { useAuth } from "@/auth/AuthProvider";
import { RESEND_COUNTDOWN_SECONDS } from "@/first-session/code-entry";
import { CodeScreen, type CodeScreenStatus } from "@/first-session/code-screen";
import { useResendCountdown } from "@/first-session/use-resend-countdown";
import { copy } from "@/locales";
import { DockedBody } from "@/profile/bottom-dock";
import {
  codeConfirmed,
  codeSent,
  confirmFailed,
  type EmailChangeState,
  emailChangeProblemMessage,
  sendFailed,
  startEmailChange,
  submitAddress,
  typeCode,
} from "@/profile/email-change";
import { confirmEmailChange, requestEmailChangeCode } from "@/profile/email-change-api";
import { ProfileScroll } from "@/profile/profile-scroll";
import { maskEmail } from "@/profile/settings-view-model";
import { Button, DrillHeader, Inset, Screen, Stack, Text, TextField } from "@/ui";

function codeScreenStatus(state: EmailChangeState): CodeScreenStatus {
  if (state.step === "verifying") {
    return "verifying";
  }
  if (state.problem === "wrong") {
    return "wrong";
  }
  return state.problem === "expired" || state.problem === "throttled" ? "expired" : "idle";
}

export default function EmailChangeScreen() {
  const router = useRouter();
  const { accessToken, user, refreshUser } = useAuth();
  const resendCountdown = useResendCountdown();

  const [state, setState] = useState<EmailChangeState>(startEmailChange);
  const [address, setAddress] = useState("");
  const confirming = useRef(false);

  const showFailure = (message: string) =>
    Toast.show({ type: "kitError", position: "bottom", text1: message });

  async function sendCode(sending: EmailChangeState) {
    if (!accessToken) {
      return;
    }
    setState(sending);
    try {
      await requestEmailChangeCode(accessToken, sending.email);
      setState(codeSent(sending));
      resendCountdown.start(RESEND_COUNTDOWN_SECONDS);
    } catch (caught) {
      setState(sendFailed(sending, caught));
    }
  }

  function handleSubmitAddress() {
    const next = submitAddress(state, address, user?.email ?? "");
    if (next.step === "sending") {
      void sendCode(next);
    } else {
      setState(next);
    }
  }

  async function confirm(verifying: EmailChangeState) {
    if (!accessToken || confirming.current) {
      return;
    }
    confirming.current = true;
    try {
      await confirmEmailChange(accessToken, verifying.email, verifying.code);
      setState(codeConfirmed(verifying));
      await refreshUser();
      router.back();
    } catch (caught) {
      const next = confirmFailed(verifying, caught);
      setState(next);
      resendCountdown.clear();
      if (next.problem === "failed") {
        showFailure(copy.firstSession.code.verifyFailed);
      }
    } finally {
      confirming.current = false;
    }
  }

  function handleChangeCode(raw: string) {
    const next = typeCode(state, raw);
    setState(next);
    if (next.step === "verifying") {
      void confirm(next);
    }
  }

  async function handleResend() {
    if (!accessToken || state.step === "verifying") {
      return;
    }
    try {
      await requestEmailChangeCode(accessToken, state.email);
      setState(codeSent(state));
      resendCountdown.start(RESEND_COUNTDOWN_SECONDS);
    } catch {
      showFailure(copy.firstSession.code.requestFailed);
    }
  }

  function handleBackToAddress() {
    resendCountdown.clear();
    setState({ ...startEmailChange, email: state.email });
  }

  if (state.step === "code" || state.step === "verifying") {
    return (
      <CodeScreen
        email={state.email}
        code={state.code}
        status={codeScreenStatus(state)}
        resendSeconds={resendCountdown.seconds}
        showThrottleBanner={state.problem === "throttled"}
        onChangeCode={handleChangeCode}
        onResend={() => void handleResend()}
        onWrongEmail={handleBackToAddress}
        onBack={handleBackToAddress}
      />
    );
  }

  if (state.step === "done") {
    return null;
  }

  const sending = state.step === "sending";
  return (
    <Screen testID="profile-email-change">
      <DrillHeader
        title={copy.settings.emailChange.screen}
        backLabel={copy.profile.back}
        onBack={() => router.back()}
      />
      <DockedBody
        dock={
          <Button
            label={copy.settings.emailChange.send}
            loading={sending}
            disabled={address.trim() === ""}
            onPress={handleSubmitAddress}
            testID="email-change-send"
          />
        }
      >
        <ProfileScroll>
          <Inset x="lg" y="lg">
            <Stack gap="lg">
              <Stack gap="sm">
                <Text variant="title" accessibilityRole="header">
                  {copy.settings.emailChange.title}
                </Text>
                {user ? (
                  <Text variant="body" color="contentSecondary">
                    {copy.settings.emailChange.current(maskEmail(user.email))}
                  </Text>
                ) : null}
              </Stack>
              <TextField
                label={copy.settings.emailChange.field}
                placeholder={copy.settings.emailChange.field}
                value={address}
                onChangeText={setAddress}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="email"
                textContentType="emailAddress"
                autoFocus
                error={state.problem ? emailChangeProblemMessage(state.problem) : undefined}
                testID="email-change-address"
              />
            </Stack>
          </Inset>
        </ProfileScroll>
      </DockedBody>
    </Screen>
  );
}
