import type { ReactNode } from "react";
import { Text as NativeText } from "react-native";
import { Sheet } from "@/components/catalog-ui";
import { Button } from "@/components/ui";
import { useKitTheme } from "@/kit-theme";
import { copy } from "@/locales";
import { useKitFontsEnabled } from "@/theme/brand-fonts";
import { textStyle } from "@/ui/text-style";

type ConfirmSheetProps = {
  visible: boolean;
  title: string;
  consequence: string;
  confirmLabel: string;
  onConfirm: () => void;
  onDismiss: () => void;
  loading?: boolean;
  confirmTestID?: string;
};

export function ConfirmSheet({
  visible,
  title,
  consequence,
  confirmLabel,
  onConfirm,
  onDismiss,
  loading = false,
  confirmTestID,
}: ConfirmSheetProps) {
  return (
    <Sheet visible={visible} title={title} sentence={consequence} onDismiss={onDismiss}>
      <Button
        label={confirmLabel}
        variant="destructive"
        width="fill"
        loading={loading}
        testID={confirmTestID}
        onPress={onConfirm}
      />
      <Button
        label={copy.profile.confirmCancel}
        variant="tertiary"
        width="fill"
        onPress={onDismiss}
      />
    </Sheet>
  );
}

export function maskPhone(phone: string | null | undefined): string | null {
  if (!phone) {
    return null;
  }

  const digits = phone.replace(/\D/g, "");
  if (digits.length < 4) {
    return phone;
  }

  const lastFour = digits.slice(-4);
  return `•• •• ${lastFour.slice(0, 2)} ${lastFour.slice(2)}`;
}

export function formatBirthday(isoDate: string | null | undefined): string | null {
  if (!isoDate) {
    return null;
  }

  const [year, month, day] = isoDate.split("-");
  if (!year || !month || !day) {
    return isoDate;
  }

  return `${day}.${month}.${year}`;
}

export function linkedProviderLabel(provider: "google" | "facebook", linked: boolean): string {
  const name = copy.prefs.loginProviders[provider];
  return linked ? copy.prefs.providerLinked(name) : copy.prefs.providerNotLinked(name);
}

export function SettingsSectionLabel({ children }: { children: ReactNode }) {
  const theme = useKitTheme();
  const fontsEnabled = useKitFontsEnabled();

  return (
    <NativeText
      style={[
        textStyle(theme, { variant: "caption", color: "contentSecondary", fontsEnabled }),
        {
          paddingHorizontal: theme.space.lg,
          paddingBottom: theme.space.sm,
          textTransform: "uppercase",
        },
      ]}
    >
      {children}
    </NativeText>
  );
}
