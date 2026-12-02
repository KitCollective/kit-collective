import { Ionicons } from "@expo/vector-icons";
import { type ComponentProps, useMemo } from "react";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { Easing, FadeOut, LinearTransition } from "react-native-reanimated";
import { type Theme, useKitTheme } from "@/kit-theme";
import { copy } from "@/locales";
import { useKitFontsEnabled } from "@/theme/brand-fonts";
import { textStyle } from "@/ui/text-style";

type UnboundPhotosRowProps = {
  uris: string[];
  activeTabLabel: string;
  onPressPhoto: (uri: string) => void;
  onDiscardPhoto: (uri: string) => void;
  /** When omitted there is no Upload tile (Confirm; the Foto tile on the photo strip adds). */
  onUpload?: () => void;
};

type UnboundPhotoThumbProps = {
  uri: string;
  index: number;
  total: number;
  activeTabLabel: string;
  layout?: ComponentProps<typeof Animated.View>["layout"];
  exiting?: ComponentProps<typeof Animated.View>["exiting"];
  onPressPhoto: (uri: string) => void;
  onDiscardPhoto: (uri: string) => void;
};

function UnboundPhotoThumb({
  uri,
  index,
  total,
  activeTabLabel,
  layout,
  exiting,
  onPressPhoto,
  onDiscardPhoto,
}: UnboundPhotoThumbProps) {
  const theme = useKitTheme();
  const styles = useMemo(() => unboundStyles(theme), [theme]);

  return (
    <Animated.View style={styles.thumbWrap} exiting={exiting} layout={layout}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={copy.capture.sandbox.photoLabel(index + 1, total)}
        accessibilityHint={copy.capture.sandbox.photoHint(activeTabLabel)}
        onPress={() => onPressPhoto(uri)}
        style={({ pressed }) => [pressed && styles.pressed]}
      >
        <Image
          source={{ uri }}
          style={[
            styles.thumb,
            {
              backgroundColor: theme.color.fillSecondary,
              borderColor: theme.color.borderSubtle,
            },
          ]}
          accessibilityIgnoresInvertColors
        />
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={copy.capture.sandbox.discardLabel(index + 1)}
        onPress={() => onDiscardPhoto(uri)}
        style={({ pressed }) => [styles.discardHit, pressed && styles.pressed]}
      >
        <View style={[styles.discardBadge, { backgroundColor: theme.color.surface }]}>
          <Ionicons
            name="close-circle"
            size={theme.space.xl}
            color={theme.color.danger}
            accessibilityElementsHidden
          />
        </View>
      </Pressable>
    </Animated.View>
  );
}

export function UnboundPhotosRow({
  uris,
  activeTabLabel,
  onPressPhoto,
  onDiscardPhoto,
  onUpload,
}: UnboundPhotosRowProps) {
  const theme = useKitTheme();
  const fontsEnabled = useKitFontsEnabled();
  const styles = useMemo(() => unboundStyles(theme), [theme]);
  const reduceMotion = theme.motion.reduced;
  const ease = Easing.bezier(...theme.motion.easing.out);
  const layout = reduceMotion
    ? undefined
    : LinearTransition.duration(theme.motion.duration.slow).easing(ease);
  const exiting = reduceMotion
    ? undefined
    : FadeOut.duration(theme.motion.duration.slow).easing(ease);

  return (
    <Animated.ScrollView
      horizontal
      nestedScrollEnabled
      showsHorizontalScrollIndicator={false}
      accessibilityRole="list"
      accessibilityLabel={copy.capture.sandbox.listLabel(uris.length)}
      contentContainerStyle={styles.strip}
    >
      {uris.map((uri, index) => (
        <UnboundPhotoThumb
          key={uri}
          uri={uri}
          index={index}
          total={uris.length}
          activeTabLabel={activeTabLabel}
          layout={layout}
          exiting={exiting}
          onPressPhoto={onPressPhoto}
          onDiscardPhoto={onDiscardPhoto}
        />
      ))}

      {onUpload ? (
        <Animated.View layout={layout}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={copy.capture.sandbox.uploadLabel}
            accessibilityHint={copy.capture.sandbox.uploadHint}
            onPress={onUpload}
            style={({ pressed }) => [
              styles.uploadTile,
              {
                backgroundColor: theme.color.fillSecondary,
                borderColor: theme.color.borderSubtle,
              },
              pressed && styles.pressed,
            ]}
          >
            <Text
              style={textStyle(theme, {
                variant: "caption",
                color: "contentSecondary",
                fontsEnabled,
              })}
            >
              {copy.capture.sandbox.upload}
            </Text>
          </Pressable>
        </Animated.View>
      ) : null}
    </Animated.ScrollView>
  );
}

function unboundStyles(theme: Theme) {
  const thumbWidth = theme.space.lg * 3;
  const thumbHeight = thumbWidth / theme.size.tileAspect;

  return StyleSheet.create({
    strip: {
      gap: theme.space.sm,
      alignItems: "center",
    },
    thumbWrap: {
      width: thumbWidth,
      height: thumbHeight,
      overflow: "hidden",
      borderRadius: theme.radius.md,
    },
    pressed: {
      opacity: 0.9,
    },
    thumb: {
      width: thumbWidth,
      height: thumbHeight,
      borderRadius: theme.radius.md,
      borderWidth: 1,
    },
    discardHit: {
      position: "absolute",
      top: 0,
      right: 0,
      zIndex: 2,
      minWidth: theme.size.hitTarget,
      minHeight: theme.size.hitTarget,
      alignItems: "flex-end",
      justifyContent: "flex-start",
    },
    discardBadge: {
      width: theme.space.xl,
      height: theme.space.xl,
      borderRadius: theme.radius.pill,
      alignItems: "center",
      justifyContent: "center",
    },
    uploadTile: {
      width: thumbWidth,
      height: thumbHeight,
      minWidth: theme.size.hitTarget,
      minHeight: theme.size.hitTarget,
      borderRadius: theme.radius.md,
      borderWidth: 1,
      borderStyle: "dashed",
      alignItems: "center",
      justifyContent: "center",
    },
  });
}
