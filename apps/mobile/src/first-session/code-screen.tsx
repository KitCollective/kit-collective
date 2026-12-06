import { SuspendedBanner } from "@/auth/suspended-banner";
import { CODE_CELL_COUNT, type CodeStepStatus, codeStepState } from "@/first-session/code-entry";
import { copy } from "@/locales";
import { Banner, Button, CodeField, IconButton, Inline, Inset, Screen, Stack, Text } from "@/ui";

export type CodeScreenStatus = CodeStepStatus;

export type CodeScreenProps = {
  email: string;
  /** Digits typed so far, "" to 6 characters, already sanitised by the host. */
  code: string;
  status: CodeScreenStatus;
  /** Seconds left before Send igen is allowed; 0 or less means it is enabled. */
  resendSeconds: number;
  showThrottleBanner: boolean;
  /** Only the sign-in code says this; changing an e-mail does not. */
  showSuspendedBanner?: boolean;
  /** Digits only; the host decides when to submit. */
  onChangeCode: (value: string) => void;
  /** Send igen (enabled) or Send ny kode (status "expired"). */
  onResend: () => void;
  onWrongEmail: () => void;
  onBack: () => void;
};

/**
 * The e-mail code step of the first session. The sixth digit is submitted by the
 * host, there is no submit button. Errors mark the boxes and say what to do.
 */
export function CodeScreen({
  email,
  code,
  status,
  resendSeconds,
  showThrottleBanner,
  showSuspendedBanner = false,
  onChangeCode,
  onResend,
  onWrongEmail,
  onBack,
}: CodeScreenProps) {
  const state = codeStepState(status, resendSeconds);
  const expired = status === "expired";

  return (
    <Screen testID="code-screen" safeBottom avoidKeyboard>
      <Stack fill>
        <Inset x="lg" y="xl">
          <Stack gap="lg">
            {/* Back and the title share the top row; the title wraps beside the button. */}
            <Inline gap="md" align="start">
              <IconButton
                variant="soft"
                icon="chevron-back"
                label={copy.firstSession.code.back}
                onPress={onBack}
                testID="code-back"
              />
              <Stack gap="sm" align="start" fill>
                <Text variant="title" accessibilityRole="header" testID="code-title">
                  {copy.firstSession.code.title(CODE_CELL_COUNT, email)}
                </Text>
                <Button
                  label={copy.firstSession.code.wrongEmail}
                  testID="code-wrong-email"
                  variant="link"
                  onPress={onWrongEmail}
                />
              </Stack>
            </Inline>
            {showSuspendedBanner ? <SuspendedBanner /> : null}
            {showThrottleBanner ? <Banner title={copy.auth.throttleBanner} /> : null}
            <Stack gap="sm">
              <CodeField
                // A new code remounts the field, so the keyboard comes back with it.
                key={expired ? "expired" : "open"}
                value={code}
                onChangeValue={onChangeCode}
                length={CODE_CELL_COUNT}
                label={copy.firstSession.code.progress(code.length, CODE_CELL_COUNT)}
                autoFocus={!expired}
                editable={!expired}
                error={status === "wrong"}
                testID="code-input"
              />
              {state.error ? (
                <Text
                  variant="caption"
                  color="danger"
                  accessibilityRole="alert"
                  testID="code-error"
                >
                  {state.error}
                </Text>
              ) : null}
            </Stack>
            <Inline>
              <Button
                label={state.resend.label}
                testID="code-resend"
                variant={state.resend.primary ? "primary" : "secondary"}
                disabled={state.resend.disabled}
                onPress={onResend}
              />
            </Inline>
          </Stack>
        </Inset>
      </Stack>
    </Screen>
  );
}
