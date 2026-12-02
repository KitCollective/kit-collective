import { View } from "react-native";
import type { CameraAccess, CameraAccessAction } from "@/capture/cameraAccess";
import { cameraDeniedStyle } from "@/capture/capture-style";
import { useKitTheme } from "@/kit-theme";
import { copy } from "@/locales";
import { Button, Icon, IconButton, Inline, Inset, Screen, Stack, Text } from "@/ui";

type CameraDeniedScreenProps = {
  access: Extract<CameraAccess, { kind: "denied" }>;
  onAction: (action: CameraAccessAction) => void;
  onClose: () => void;
};

export function CameraDeniedScreen({ access, onAction, onClose }: CameraDeniedScreenProps) {
  const theme = useKitTheme();

  return (
    <Screen testID="camera-denied" safeBottom>
      <Inset x="lg">
        <Inline align="center">
          <IconButton icon="close" label={copy.capture.common.close} onPress={onClose} />
        </Inline>
      </Inset>
      <View style={cameraDeniedStyle(theme).body}>
        <Inset x="lg">
          <Stack gap="md" align="start">
            <Icon name="videocam-off-outline" />
            <View accessible accessibilityRole="header">
              {/* One Text per line: a printed face spaces wrapped lines too far apart. */}
              {access.title.map((line) => (
                <Text key={line} variant="screenTitle">
                  {line}
                </Text>
              ))}
            </View>
            <Text variant="body" color="contentSecondary">
              {access.body}
            </Text>
          </Stack>
        </Inset>
      </View>
      <Inset x="lg">
        <Stack gap="sm">
          <Button
            label={access.primary.label}
            onPress={() => onAction(access.primary.action)}
            testID="camera-denied-settings"
          />
          <Button
            label={access.secondary.label}
            variant="secondary"
            onPress={() => onAction(access.secondary.action)}
            testID="camera-denied-gallery"
          />
        </Stack>
      </Inset>
    </Screen>
  );
}
