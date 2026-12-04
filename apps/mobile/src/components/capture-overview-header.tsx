import { useMemo } from "react";
import { type LayoutChangeEvent, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { FadeScrim } from "@/components/fade-scrim";
import { type Theme, useKitTheme } from "@/kit-theme";
import { copy } from "@/locales";
import { PresentedHeader } from "@/ui";

/** Height to assume for the header before `onMeasure` reports the real one (below the safe-area inset). */
export function headerFallbackHeight(theme: Theme): number {
  // The title row with its caption line, then the block's bottom padding.
  return theme.type.screenTitle.lineHeight + theme.type.caption.lineHeight + theme.space.sm;
}

type CaptureOverviewHeaderProps = {
  title: string;
  /** Quiet line under the title: photos · sorted. None while Vision runs. */
  caption: string | null;
  onClose: () => void;
  /** `close` is the overview's Luk (X). `back` is a chevron for a screen that steps back to it. */
  leading?: "close" | "back";
  /** Prefix of the title, caption and control test ids. */
  testIDPrefix?: string;
  /** Reports the block's height so the list can start under it. */
  onMeasure: (height: number) => void;
};

/** The presented-over top row pinned above a list, under the top fade, reporting its height. */
export function CaptureOverviewHeader({
  title,
  caption,
  onClose,
  leading = "close",
  testIDPrefix = "overview",
  onMeasure,
}: CaptureOverviewHeaderProps) {
  const theme = useKitTheme();
  const styles = useMemo(() => headerStyles(theme), [theme]);
  const insets = useSafeAreaInsets();
  const back = leading === "back";

  return (
    <View style={styles.root} pointerEvents="box-none">
      <View
        onLayout={(event: LayoutChangeEvent) => onMeasure(event.nativeEvent.layout.height)}
        style={[
          styles.block,
          { paddingTop: insets.top + theme.space.sm, backgroundColor: theme.color.canvas },
        ]}
      >
        <PresentedHeader
          title={title}
          caption={caption}
          onClose={onClose}
          closeLabel={back ? copy.capture.common.back : copy.capture.common.close}
          closeIcon={back ? "chevron-back" : "close"}
          closeTestID={`${testIDPrefix}-${back ? "back" : "close"}`}
          titleTestID={`${testIDPrefix}-title`}
          captionTestID={`${testIDPrefix}-caption`}
        />
      </View>
      <FadeScrim edge="top" />
    </View>
  );
}

function headerStyles(theme: Theme) {
  return StyleSheet.create({
    root: {
      position: "absolute",
      top: 0,
      left: 0,
      right: 0,
      zIndex: 1,
    },
    block: {
      paddingBottom: theme.space.sm,
    },
  });
}
