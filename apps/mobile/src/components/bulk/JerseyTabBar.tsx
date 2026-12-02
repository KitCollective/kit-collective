import { Ionicons } from "@expo/vector-icons";
import { useEffect, useMemo, useRef } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated, {
  Easing,
  Keyframe,
  LinearTransition,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import type { CaptureJerseyDraft } from "@/capture/captureSessionTypes";
import { type Theme, useKitTheme } from "@/kit-theme";
import { copy } from "@/locales";
import { useKitFontsEnabled } from "@/theme/brand-fonts";
import { textStyle } from "@/ui/text-style";

type JerseyTabBarProps = {
  drafts: CaptureJerseyDraft[];
  activeDraftId: string;
  onSelectDraft: (draftId: string) => void;
  onAddJersey: () => void;
  /** The per-jersey photo count badge: two or more jerseys only. */
  showPhotoCount?: boolean;
};

/** The lock's easing as a reanimated function (the same curve `theme.motion.easing.out` names). */
function lockEase(theme: Theme) {
  return Easing.bezier(...theme.motion.easing.out);
}

export function jerseyTabStep(theme: Theme): number {
  return theme.size.hitTarget + theme.space.sm;
}

/** Width of the index with `count` jerseys plus the add circle, for the one-jersey header slot. */
export function jerseyTabBarWidth(theme: Theme, count: number): number {
  return (count + 1) * theme.size.hitTarget + count * theme.space.sm + theme.space.sm;
}

export function jerseyTabPillX(theme: Theme, index: number): number {
  return Math.max(0, index) * jerseyTabStep(theme);
}

function tabEntering(theme: Theme) {
  return new Keyframe({
    0: {
      opacity: 0,
      transform: [{ scale: theme.motion.pressScale }],
    },
    100: {
      opacity: 1,
      transform: [{ scale: 1 }],
      easing: lockEase(theme),
    },
  }).duration(theme.motion.duration.slow);
}

function stripLayout(theme: Theme) {
  return LinearTransition.duration(theme.motion.duration.slow).easing(lockEase(theme));
}

export function JerseyTabBar({
  drafts,
  activeDraftId,
  onSelectDraft,
  onAddJersey,
  showPhotoCount = true,
}: JerseyTabBarProps) {
  const theme = useKitTheme();
  const fontsEnabled = useKitFontsEnabled();
  const reduceMotion = theme.motion.reduced;
  const styles = useMemo(() => tabBarStyles(theme), [theme]);
  const selectedIndex = Math.max(
    0,
    drafts.findIndex((draft) => draft.id === activeDraftId),
  );
  const pillX = useSharedValue(jerseyTabPillX(theme, selectedIndex));
  const pillMounted = useRef(false);
  const seenIdsRef = useRef<Set<string> | null>(null);
  if (seenIdsRef.current === null) {
    seenIdsRef.current = new Set(drafts.map((draft) => draft.id));
  }

  useEffect(() => {
    for (const draft of drafts) {
      seenIdsRef.current?.add(draft.id);
    }
  }, [drafts]);

  useEffect(() => {
    const nextX = jerseyTabPillX(theme, selectedIndex);
    if (!pillMounted.current || reduceMotion) {
      pillMounted.current = true;
      pillX.set(nextX);
      return;
    }
    pillX.set(withTiming(nextX, { duration: theme.motion.duration.slow, easing: lockEase(theme) }));
  }, [pillX, reduceMotion, selectedIndex, theme]);

  const pillStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: pillX.get() }],
  }));
  const inverseStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: -pillX.get() }],
  }));

  return (
    <View accessibilityRole="tablist" style={styles.container}>
      <Animated.ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.strip}
      >
        <View style={styles.tabTrack}>
          {drafts.map((draft, index) => {
            const selected = draft.id === activeDraftId;
            const photoCount = draft.photos.length;
            const jerseyNumber = index + 1;
            const isNew = !seenIdsRef.current!.has(draft.id);

            return (
              <Animated.View
                key={draft.id}
                entering={!reduceMotion && isNew ? tabEntering(theme) : undefined}
                layout={reduceMotion ? undefined : stripLayout(theme)}
                style={styles.tabWrap}
              >
                <Pressable
                  accessibilityRole="tab"
                  accessibilityState={{ selected }}
                  accessibilityLabel={copy.capture.jerseyTabs.tabLabel(jerseyNumber, photoCount)}
                  onPress={() => onSelectDraft(draft.id)}
                  style={({ pressed }) => [
                    styles.tab,
                    { backgroundColor: theme.color.fillSecondary },
                    pressed && styles.pressed,
                  ]}
                >
                  <Text style={textStyle(theme, { variant: "label", fontsEnabled })}>
                    {jerseyNumber}
                  </Text>
                </Pressable>
                {showPhotoCount && photoCount > 0 ? (
                  <View
                    style={[
                      styles.countBadge,
                      {
                        backgroundColor: selected ? theme.color.surface : theme.color.fillPrimary,
                        borderColor: theme.color.canvas,
                      },
                    ]}
                    accessibilityElementsHidden
                  >
                    <Text
                      style={textStyle(theme, {
                        variant: "caption",
                        color: selected ? "contentPrimary" : "contentInverse",
                        fontsEnabled,
                      })}
                    >
                      {photoCount}
                    </Text>
                  </View>
                ) : null}
              </Animated.View>
            );
          })}

          <Animated.View
            pointerEvents="none"
            accessibilityElementsHidden
            style={[styles.pill, { backgroundColor: theme.color.fillPrimary }, pillStyle]}
          >
            <Animated.View style={[styles.inverseRow, inverseStyle]}>
              {drafts.map((draft, index) => (
                <View key={`inverse-${draft.id}`} style={styles.inverseCell}>
                  <Text
                    style={textStyle(theme, {
                      variant: "label",
                      color: "contentInverse",
                      fontsEnabled,
                    })}
                  >
                    {index + 1}
                  </Text>
                </View>
              ))}
            </Animated.View>
          </Animated.View>
        </View>

        <Animated.View key="add-jersey" layout={reduceMotion ? undefined : stripLayout(theme)}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={copy.capture.common.addJersey}
            testID="jersey-index-add"
            onPress={onAddJersey}
            style={({ pressed }) => [
              styles.addButton,
              { backgroundColor: theme.color.fillSecondary },
              pressed && styles.pressed,
            ]}
          >
            <Ionicons
              name="add"
              size={theme.space.xl}
              color={theme.color.contentPrimary}
              accessibilityElementsHidden
            />
          </Pressable>
        </Animated.View>
      </Animated.ScrollView>
    </View>
  );
}

function tabBarStyles(theme: Theme) {
  const tab = theme.size.hitTarget;
  const outset = theme.space.sm;
  const badge = theme.type.caption.lineHeight;

  return StyleSheet.create({
    container: {
      minHeight: tab + outset,
    },
    strip: {
      gap: theme.space.sm,
      alignItems: "center",
      paddingTop: outset,
      paddingRight: outset,
    },
    tabTrack: {
      flexDirection: "row",
      alignItems: "center",
      gap: theme.space.sm,
    },
    pill: {
      position: "absolute",
      top: 0,
      left: 0,
      width: tab,
      height: tab,
      borderRadius: theme.radius.pill,
      overflow: "hidden",
      zIndex: 1,
    },
    inverseRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: theme.space.sm,
    },
    inverseCell: {
      width: tab,
      height: tab,
      justifyContent: "center",
      alignItems: "center",
    },
    tabWrap: {
      width: tab,
      height: tab,
    },
    addButton: {
      width: tab,
      height: tab,
      borderRadius: theme.radius.pill,
      justifyContent: "center",
      alignItems: "center",
    },
    tab: {
      width: tab,
      height: tab,
      borderRadius: theme.radius.pill,
      justifyContent: "center",
      alignItems: "center",
      overflow: "hidden",
    },
    pressed: {
      opacity: 0.9,
      transform: [{ scale: theme.motion.pressScale }],
    },
    countBadge: {
      position: "absolute",
      top: -outset,
      right: -outset,
      minWidth: badge,
      height: badge,
      borderRadius: theme.radius.pill,
      borderWidth: 1,
      alignItems: "center",
      justifyContent: "center",
      zIndex: 2,
    },
  });
}
