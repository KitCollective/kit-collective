import { Ionicons } from "@expo/vector-icons";
import type { ComponentProps } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Sheet } from "@/components/catalog-ui";
import { Button } from "@/components/ui";
import type { OwnPhotoSource } from "@/first-session/own-photo-source";
import { copy } from "@/locales";
import { useTypography } from "@/theme/brand-fonts";
import { radius, space } from "@/theme/tokens";
import { useTheme } from "@/theme/use-theme";

type SourceOption = {
  source: OwnPhotoSource;
  icon: ComponentProps<typeof Ionicons>["name"];
};

const SOURCE_OPTIONS: readonly SourceOption[] = [
  { source: "camera", icon: "camera-outline" },
  { source: "library", icon: "images-outline" },
  { source: "files", icon: "folder-outline" },
];

type FirstSessionSourceSheetProps = {
  visible: boolean;
  onDismiss: () => void;
  onConfirm: (source: OwnPhotoSource) => void;
  onModalHide?: () => void;
};

/**
 * Source sheet over the welcome screen (Kom i gang). Same anatomy as the
 * capture Chooser Sheet: each row is a direct action, a footer Annuller cancels,
 * no top-left Luk (docs/design-system.md -> Sheet, hideChrome).
 */
export function FirstSessionSourceSheet({
  visible,
  onDismiss,
  onConfirm,
  onModalHide,
}: FirstSessionSourceSheetProps) {
  const theme = useTheme();
  const typography = useTypography();

  return (
    <Sheet
      visible={visible}
      title={copy.firstSession.source.title}
      sentence={copy.firstSession.source.sentence}
      onDismiss={onDismiss}
      onModalHide={onModalHide}
      hideChrome
    >
      <View style={[styles.group, { borderColor: theme.borderSubtle }]}>
        {SOURCE_OPTIONS.map((option, index) => {
          const text = copy.firstSession.source.options[option.source];
          return (
            <Pressable
              key={option.source}
              accessibilityRole="button"
              accessibilityLabel={copy.firstSession.source.optionSpoken(text.title, text.helper)}
              testID={`source-sheet-${option.source}`}
              onPress={() => onConfirm(option.source)}
              style={({ pressed }) => [
                styles.row,
                index > 0 && { borderTopWidth: 1, borderTopColor: theme.borderSubtle },
                pressed && { backgroundColor: theme.fillSecondary },
              ]}
            >
              <Ionicons name={option.icon} size={22} color={theme.contentPrimary} />
              <View style={styles.rowBody}>
                <Text style={[typography.label, { color: theme.contentPrimary }]}>
                  {text.title}
                </Text>
                <Text style={[typography.caption, { color: theme.contentSecondary }]}>
                  {text.helper}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color={theme.contentMuted} />
            </Pressable>
          );
        })}
      </View>
      <Button
        label={copy.firstSession.source.cancel}
        variant="tertiary"
        width="fill"
        testID="source-sheet-cancel"
        onPress={onDismiss}
      />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  group: {
    borderWidth: 1,
    borderRadius: radius.md,
    overflow: "hidden",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.gapMd,
    minHeight: 56,
    paddingHorizontal: space.insetMd,
    paddingVertical: space.insetSm,
  },
  rowBody: {
    flex: 1,
    gap: 2,
  },
});
