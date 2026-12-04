import { SuspendedBanner } from "@/auth/suspended-banner";
import { BrandMark } from "@/components/brand-mark";
import type { DoorSocialProvider } from "@/first-session/door-email";
import { copy } from "@/locales";
import { Banner, Button, Divider, Inset, Stack, Text, TextField } from "@/ui";

const SOCIAL_PROVIDERS: DoorSocialProvider[] = ["google", "facebook"];

/** The single Kom i gang face: e-mail + Fortsæt, divider, equal social buttons, terms line. */
export function DoorFace({
  email,
  emailError,
  showThrottleBanner,
  showSuspendedBanner,
  socialBusy,
  emailBusy,
  onEmailChange,
  onSubmit,
  onSocial,
}: {
  email: string;
  emailError: string | null;
  showThrottleBanner: boolean;
  showSuspendedBanner: boolean;
  socialBusy: DoorSocialProvider | null;
  emailBusy: boolean;
  onEmailChange: (value: string) => void;
  onSubmit: () => void;
  onSocial: (provider: DoorSocialProvider) => void;
}) {
  const busy = socialBusy !== null;

  return (
    <Stack gap="md">
      {showSuspendedBanner ? <SuspendedBanner /> : null}
      {showThrottleBanner ? <Banner title={copy.auth.throttleBanner} /> : null}
      <Stack gap="xs">
        <Text variant="caption">{copy.firstSession.door.emailLabel}</Text>
        <TextField
          label={copy.firstSession.door.emailLabel}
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
          placeholder={copy.firstSession.door.emailPlaceholder}
        />
      </Stack>
      <Button
        label={copy.firstSession.door.submit}
        testID="door-submit"
        loading={emailBusy}
        disabled={busy}
        onPress={onSubmit}
      />
      <Divider label={copy.firstSession.door.divider} />
      <Stack gap="sm">
        {SOCIAL_PROVIDERS.map((provider) => (
          <Button
            key={provider}
            label={copy.firstSession.door.providers[provider]}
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
          {copy.firstSession.door.terms}
        </Text>
      </Inset>
    </Stack>
  );
}
