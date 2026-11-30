import { Pressable as NativePressable, View } from "react-native";
import { sourceSheetStyle } from "@/capture/capture-style";
import type { CaptureSource } from "@/capture/captureSourceFlow";
import { CHOOSER_VISION_COPY, type ChooserVisionModel } from "@/capture/chooserVision";
import { useKitTheme } from "@/kit-theme";
import { Button, Divider, Icon, type IconName, Inline, Sheet, Stack, Switch, Text } from "@/ui";

type CaptureSourceSheetProps = {
  visible: boolean;
  onDismiss: () => void;
  onConfirm: (source: CaptureSource) => void;
  onModalHide?: () => void;
  vision: ChooserVisionModel;
  onVisionChange: (next: boolean) => void;
  /** Out of quota the helper is a link; the host presents KitCollective+ after the Sheet closes. */
  onOpenPaywall: () => void;
};

type SourceOption = {
  source: CaptureSource;
  title: string;
  helper: string;
  icon: IconName;
};

const SOURCE_OPTIONS: readonly SourceOption[] = [
  { source: "camera", title: "Tag billeder", helper: "Kamera", icon: "camera-outline" },
  { source: "gallery", title: "Vælg billeder", helper: "Fotos eller filer", icon: "image-outline" },
];

/**
 * Capture chooser for the Samling capture button (board Tilføj · Vælg kilde). Two equal tiles,
 * each a direct action: tapping one commits the source and dismisses the Sheet. The Sheet never
 * asks single versus bulk: the photo count decides. The Vision row holds the per-device switch
 * and, for free collectors, the quota line.
 */
export function CaptureSourceSheet({
  visible,
  onDismiss,
  onConfirm,
  onModalHide,
  vision,
  onVisionChange,
  onOpenPaywall,
}: CaptureSourceSheetProps) {
  const theme = useKitTheme();
  const style = sourceSheetStyle(theme);

  return (
    <Sheet
      visible={visible}
      title="Tilføj trøje"
      sentence={vision.caption}
      onDismiss={onDismiss}
      dismissLabel="Luk"
      onModalHide={onModalHide}
    >
      <Inline gap="md" align="stretch">
        {SOURCE_OPTIONS.map((option) => (
          <NativePressable
            key={option.source}
            accessibilityRole="button"
            accessibilityLabel={`${option.title}. ${option.helper}`}
            testID={`capture-source-${option.source}`}
            onPress={() => onConfirm(option.source)}
            style={style.tileSlot}
          >
            {({ pressed }) => (
              <View style={sourceSheetStyle(theme, { pressed }).tile}>
                <Icon name={option.icon} />
                <Stack>
                  <Text variant="label">{option.title}</Text>
                  <Text variant="caption" color="contentSecondary">
                    {option.helper}
                  </Text>
                </Stack>
              </View>
            )}
          </NativePressable>
        ))}
      </Inline>

      <Inline gap="md" justify="between" testID="capture-vision-row">
        <View style={style.grow}>
          <Stack>
            <Text variant="label">{CHOOSER_VISION_COPY.label}</Text>
            {vision.helperIsLink ? (
              <Button
                label={vision.helper}
                variant="text"
                testID="capture-vision-upgrade"
                onPress={onOpenPaywall}
              />
            ) : (
              <Text variant="caption" color="contentSecondary">
                {vision.helper}
              </Text>
            )}
            {vision.quotaLine ? (
              <Text
                variant="caption"
                color={vision.quotaTone === "danger" ? "danger" : "contentSecondary"}
                testID="capture-vision-quota"
              >
                {vision.quotaLine}
              </Text>
            ) : null}
          </Stack>
        </View>
        <Switch
          value={vision.switchOn}
          disabled={vision.switchDisabled}
          onChange={onVisionChange}
          label={CHOOSER_VISION_COPY.label}
          testID="capture-vision-switch"
        />
      </Inline>

      <Stack>
        <Divider />
        <Button label="Annuller" variant="text" onPress={onDismiss} />
      </Stack>
    </Sheet>
  );
}
