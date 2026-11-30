import { AUTH_THROTTLE_BANNER_MESSAGE } from "@/auth/identity-auth-error";
import { BrandMark } from "@/components/brand-mark";
import {
  DOOR_DIVIDER_LABEL,
  DOOR_EMAIL_LABEL,
  DOOR_EMAIL_PLACEHOLDER,
  DOOR_PROVIDER_LABEL,
  DOOR_SUBMIT_LABEL,
  DOOR_TERMS_LINE,
  type DoorSocialProvider,
} from "@/first-session/door-copy";
import { Banner, Button, Divider, Inset, Stack, Text, TextField } from "@/ui";

const SOCIAL_PROVIDERS: DoorSocialProvider[] = ["google", "facebook"];

/** The single Kom i gang face: e-mail + Fortsæt, divider, equal social buttons, terms line. */
export function DoorFace({
  email,
  emailError,
  showThrottleBanner,
  socialBusy,
  emailBusy,
  onEmailChange,
  onSubmit,
  onSocial,
}: {
  email: string;
  emailError: string | null;
  showThrottleBanner: boolean;
  socialBusy: DoorSocialProvider | null;
  emailBusy: boolean;
  onEmailChange: (value: string) => void;
  onSubmit: () => void;
  onSocial: (provider: DoorSocialProvider) => void;
}) {
  const busy = socialBusy !== null;

  return (
    <Stack gap="md">
      {showThrottleBanner ? <Banner title={AUTH_THROTTLE_BANNER_MESSAGE} /> : null}
      <Stack gap="xs">
        <Text variant="caption">{DOOR_EMAIL_LABEL}</Text>
        <TextField
          label={DOOR_EMAIL_LABEL}
          testID="door-email"
          value={email}
          error={emailError ?? undefined}
          onChangeText={onEmailChange}
          onSubmitEditing={onSubmit}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="email"
          keyboardType="email-address"
          returnKeyType="go"
          placeholder={DOOR_EMAIL_PLACEHOLDER}
        />
      </Stack>
      <Button
        label={DOOR_SUBMIT_LABEL}
        testID="door-submit"
        loading={emailBusy}
        disabled={busy}
        onPress={onSubmit}
      />
      <Divider label={DOOR_DIVIDER_LABEL} />
      <Stack gap="sm">
        {SOCIAL_PROVIDERS.map((provider) => (
          <Button
            key={provider}
            label={DOOR_PROVIDER_LABEL[provider]}
            testID={`door-${provider}`}
            variant="secondary"
            leading={<BrandMark provider={provider} size={20} accessibilityElementsHidden />}
            loading={socialBusy === provider}
            disabled={busy}
            onPress={() => onSocial(provider)}
          />
        ))}
      </Stack>
      <Inset y="sm">
        <Text variant="caption" color="contentSecondary" align="center" testID="door-terms">
          {DOOR_TERMS_LINE}
        </Text>
      </Inset>
    </Stack>
  );
}
