import { Pressable as NativePressable, View } from "react-native";
import { sourceSheetStyle } from "@/capture/capture-style";
import type { CaptureSource } from "@/capture/captureSourceFlow";
import type { ChooserVisionModel } from "@/capture/chooserVision";
import { useKitTheme } from "@/kit-theme";
import { copy } from "@/locales";
import { Button, Divider, Icon, type IconName, Inline, Sheet, Stack, Switch, Text } from "@/ui";
import { useLargeText } from "@/ui/use-large-text";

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
  icon: IconName;
};

const SOURCE_OPTIONS: readonly SourceOption[] = [
  { source: "camera", icon: "camera-outline" },
  { source: "gallery", icon: "image-outline" },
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
  const { largeText } = useLargeText();
  const style = sourceSheetStyle(theme, { largeText });

  return (
    <Sheet
      visible={visible}
      title={copy.capture.source.title}
      sentence={vision.caption}
      onDismiss={onDismiss}
      dismissLabel={copy.capture.common.close}
      onModalHide={onModalHide}
    >
      <View style={style.tiles}>
        {SOURCE_OPTIONS.map((option) => {
          const { title, helper } = copy.capture.source.options[option.source];
          return (
            <NativePressable
              key={option.source}
              accessibilityRole="button"
              accessibilityLabel={copy.capture.source.optionLabel(title, helper)}
              testID={`capture-source-${option.source}`}
              onPress={() => onConfirm(option.source)}
              style={style.tileSlot}
            >
              {({ pressed }) => (
                <View style={sourceSheetStyle(theme, { pressed }).tile}>
                  <Icon name={option.icon} />
                  <Stack>
                    <Text variant="label">{title}</Text>
                    <Text variant="caption" color="contentSecondary">
                      {helper}
                    </Text>
                  </Stack>
                </View>
              )}
            </NativePressable>
          );
        })}
      </View>

      <Inline gap="md" justify="between" testID="capture-vision-row">
        <View style={style.grow}>
          <Stack>
            <Text variant="label">{copy.capture.chooser.label}</Text>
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
          label={copy.capture.chooser.label}
          testID="capture-vision-switch"
        />
      </Inline>

      <Stack>
        <Divider />
        <Button label={copy.capture.common.cancel} variant="text" onPress={onDismiss} />
      </Stack>
    </Sheet>
  );
}
