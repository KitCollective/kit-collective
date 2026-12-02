import { Ionicons } from "@expo/vector-icons";
import { PHOTO_ROLE_LABELS_DA, PHOTO_ROLES, type PhotoRole } from "@kit/domain";
import { Image, Modal, Pressable, TextInput, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Chip } from "@/components/chip";
import { Button, ButtonDock } from "@/components/ui";
import { useKitTheme } from "@/kit-theme";
import { copy } from "@/locales";
import { useKitFontsEnabled } from "@/theme/brand-fonts";
import { Text } from "@/ui";
import { textStyle } from "@/ui/text-style";

type PhotoLightboxProps = {
  visible: boolean;
  role: PhotoRole;
  uri: string;
  label?: string;
  onDismiss: () => void;
  onReplace: () => void;
  onDelete: () => void;
  onChangeRole: (toRole: PhotoRole) => void;
  onChangeLabel?: (label: string) => void;
};

/** Full-size photo preview with replace, delete, and role-change actions (KIT-208). */
export function PhotoLightbox({
  visible,
  role,
  uri,
  label = "",
  onDismiss,
  onReplace,
  onDelete,
  onChangeRole,
  onChangeLabel,
}: PhotoLightboxProps) {
  const theme = useKitTheme();
  const fontsEnabled = useKitFontsEnabled();
  const insets = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();
  // The widest the preview grows: fifteen `xl` steps.
  const previewMaxWidth = theme.space.xl * 15;
  const previewWidth = Math.min(windowWidth - theme.space.xl * 2, previewMaxWidth);
  const previewHeight = previewWidth / theme.size.tileAspect;
  const roleLabel =
    role === "other" ? label.trim() || PHOTO_ROLE_LABELS_DA.other : PHOTO_ROLE_LABELS_DA[role];
  const suggestionLabels = ["Vaskemærke", "ID-kode", "Slitage"];
  const roleRow = {
    width: "100%" as const,
    gap: theme.space.sm,
    alignItems: "center" as const,
  };
  const chipRow = {
    flexDirection: "row" as const,
    flexWrap: "wrap" as const,
    justifyContent: "center" as const,
    gap: theme.space.sm,
  };

  return (
    <Modal
      animationType="fade"
      transparent={false}
      visible={visible}
      onRequestClose={onDismiss}
      accessibilityViewIsModal
    >
      <View style={{ flex: 1, backgroundColor: theme.color.canvas, paddingTop: insets.top }}>
        <View
          style={{
            paddingHorizontal: theme.space.lg,
            paddingVertical: theme.space.sm,
            minHeight: theme.size.hitTarget,
            justifyContent: "center",
          }}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={copy.capture.common.close}
            onPress={onDismiss}
            style={({ pressed }) => [
              {
                width: theme.size.hitTarget,
                height: theme.size.hitTarget,
                borderRadius: theme.radius.pill,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: theme.color.fillTertiary,
              },
              pressed && { opacity: 0.85 },
            ]}
          >
            <Ionicons
              name="close"
              size={22}
              color={theme.color.contentPrimary}
              accessibilityElementsHidden
            />
          </Pressable>
        </View>

        <View
          style={{
            flex: 1,
            alignItems: "center",
            justifyContent: "center",
            gap: theme.space.md,
            paddingHorizontal: theme.space.xl,
          }}
        >
          <Image
            source={{ uri }}
            style={{
              width: previewWidth,
              height: previewHeight,
              borderRadius: theme.radius.md,
              borderWidth: 1,
              backgroundColor: theme.color.fillSecondary,
              borderColor: theme.color.borderSubtle,
            }}
            accessibilityLabel={copy.capture.lightbox.imageLabel(roleLabel)}
            accessibilityIgnoresInvertColors
          />
          <Text variant="label">{roleLabel}</Text>

          <View style={roleRow}>
            <Text variant="caption" color="contentSecondary">
              {copy.capture.lightbox.changeRole}
            </Text>
            <View style={chipRow}>
              {PHOTO_ROLES.map((candidate) => (
                <Chip
                  key={candidate}
                  label={PHOTO_ROLE_LABELS_DA[candidate]}
                  selected={candidate === role}
                  accessibilityRole="radio"
                  onPress={() => {
                    if (candidate !== role) {
                      onChangeRole(candidate);
                    }
                  }}
                />
              ))}
            </View>
          </View>

          {role === "other" ? (
            <View style={roleRow}>
              <Text variant="caption" color="contentSecondary">
                {copy.capture.lightbox.description}
              </Text>
              <TextInput
                accessibilityLabel={copy.capture.lightbox.description}
                placeholder={copy.capture.lightbox.descriptionPlaceholder}
                placeholderTextColor={theme.color.contentSecondary}
                value={label}
                onChangeText={onChangeLabel}
                style={[
                  textStyle(theme, { variant: "body", fontsEnabled }),
                  {
                    width: "100%",
                    borderWidth: 1,
                    borderRadius: theme.radius.md,
                    paddingHorizontal: theme.space.lg,
                    paddingVertical: theme.space.sm,
                    minHeight: theme.size.hitTarget,
                    borderColor: theme.color.borderSubtle,
                    backgroundColor: theme.color.surface,
                  },
                ]}
              />
              <View style={chipRow}>
                {suggestionLabels.map((suggestion) => (
                  <Chip
                    key={suggestion}
                    label={suggestion}
                    selected={label === suggestion}
                    onPress={() => onChangeLabel?.(suggestion)}
                  />
                ))}
              </View>
            </View>
          ) : null}
        </View>

        <ButtonDock>
          <Button
            label={copy.capture.lightbox.replace}
            variant="secondary"
            width="fill"
            onPress={onReplace}
          />
          <Button
            label={copy.capture.lightbox.delete}
            variant="destructive"
            width="fill"
            onPress={onDelete}
          />
        </ButtonDock>
      </View>
    </Modal>
  );
}
