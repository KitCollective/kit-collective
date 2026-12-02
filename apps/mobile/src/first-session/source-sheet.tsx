import { Pressable, View } from "react-native";
import { Sheet } from "@/components/catalog-ui";
import { Button } from "@/components/ui";
import type { OwnPhotoSource } from "@/first-session/own-photo-source";
import { useKitTheme } from "@/kit-theme";
import { copy } from "@/locales";
import { Icon, type IconName, Text } from "@/ui";
import { sourceSheetStyle } from "./source-sheet-style";

type SourceOption = {
  source: OwnPhotoSource;
  icon: IconName;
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
  const theme = useKitTheme();
  const style = sourceSheetStyle(theme);

  return (
    <Sheet
      visible={visible}
      title={copy.firstSession.source.title}
      sentence={copy.firstSession.source.sentence}
      onDismiss={onDismiss}
      onModalHide={onModalHide}
      hideChrome
    >
      <View style={style.group}>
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
                style.row,
                index > 0 && style.rowDivider,
                pressed && style.rowPressed,
              ]}
            >
              <Icon name={option.icon} />
              <View style={style.rowBody}>
                <Text variant="label">{text.title}</Text>
                <Text variant="caption" color="contentSecondary">
                  {text.helper}
                </Text>
              </View>
              <Icon name="chevron-forward" color="contentSecondary" />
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
