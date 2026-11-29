import { useRouter } from "expo-router";
import { useRef, useState } from "react";
import Toast from "react-native-toast-message";
import { useAuth } from "@/auth/AuthProvider";
import {
  CODE_REQUEST_FAILED,
  CODE_VERIFY_FAILED,
  RESEND_COUNTDOWN_SECONDS,
} from "@/first-session/code-entry";
import { CodeScreen, type CodeScreenStatus } from "@/first-session/code-screen";
import { useResendCountdown } from "@/first-session/use-resend-countdown";
import { DockedBody } from "@/profile/bottom-dock";
import {
  codeConfirmed,
  codeSent,
  confirmFailed,
  EMAIL_CHANGE_PROBLEM_MESSAGE,
  type EmailChangeState,
  sendFailed,
  startEmailChange,
  submitAddress,
  typeCode,
} from "@/profile/email-change";
import { confirmEmailChange, requestEmailChangeCode } from "@/profile/email-change-api";
import { PROFILE_COPY } from "@/profile/profile-copy";
import { ProfileScroll } from "@/profile/profile-scroll";
import { EMAIL_CHANGE_COPY } from "@/profile/settings-copy";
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
        showFailure(CODE_VERIFY_FAILED);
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
      showFailure(CODE_REQUEST_FAILED);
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
        title={EMAIL_CHANGE_COPY.screen}
        backLabel={PROFILE_COPY.back}
        onBack={() => router.back()}
      />
      <DockedBody
        dock={
          <Button
            label={EMAIL_CHANGE_COPY.send}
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
                  {EMAIL_CHANGE_COPY.title}
                </Text>
                {user ? (
                  <Text variant="body" color="contentSecondary">
                    {EMAIL_CHANGE_COPY.current(maskEmail(user.email))}
                  </Text>
                ) : null}
              </Stack>
              <TextField
                label={EMAIL_CHANGE_COPY.field}
                placeholder={EMAIL_CHANGE_COPY.field}
                value={address}
                onChangeText={setAddress}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="email"
                textContentType="emailAddress"
                autoFocus
                error={state.problem ? EMAIL_CHANGE_PROBLEM_MESSAGE[state.problem] : undefined}
                testID="email-change-address"
              />
            </Stack>
          </Inset>
        </ProfileScroll>
      </DockedBody>
    </Screen>
  );
}
