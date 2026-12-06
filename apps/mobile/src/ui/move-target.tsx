import type { ReactNode } from "react";
import { Pressable as NativePressable, View } from "react-native";
import { useKitTheme } from "@/kit-theme";
import { Crest } from "./crest";
import { moveTargetStyle } from "./move-target-style";
import { StatusPill } from "./status-pill";
import { Text } from "./text";

export type MoveTargetProps = {
  title: string;
  crestName?: string | null;
  /** The side's mark; the crest shows the side's first letter without one. */
  crestUri?: string | null;
  crestHeaders?: Record<string, string>;
  /** The photo count, or the words that move the chosen photo here. */
  trailing: string;
  /** Only on a pile that waits for the Collector's look. */
  pill?: string | null;
  /** The chosen photo can be moved here: the heading becomes the button. */
  canTake: boolean;
  onTake: () => void;
  /** The photos of this pile. */
  children: ReactNode;
  testID?: string;
};

/** One pile of a bulk add, and a place a photo can be tapped over to. */
export function MoveTarget({
  title,
  crestName,
  crestUri,
  crestHeaders,
  trailing,
  pill,
  canTake,
  onTake,
  children,
  testID,
}: MoveTargetProps) {
  const theme = useKitTheme();
  const style = moveTargetStyle(theme, { canTake });

  return (
    <View testID={testID} style={style.card}>
      <NativePressable
        testID={testID ? `${testID}-take` : undefined}
        accessibilityRole={canTake ? "button" : "header"}
        accessibilityLabel={[title, pill, trailing].filter(Boolean).join(", ")}
        disabled={!canTake}
        onPress={onTake}
        style={style.heading}
      >
        {crestName ? (
          <Crest uri={crestUri} headers={crestHeaders} name={crestName} size="md" />
        ) : null}
        <View style={style.title}>
          <Text variant="heading" numberOfLines={2}>
            {title}
          </Text>
        </View>
        {pill ? <StatusPill label={pill} /> : null}
        {canTake ? (
          <View style={style.take}>
            <Text variant="label">{trailing}</Text>
          </View>
        ) : (
          <Text variant="caption">{trailing}</Text>
        )}
      </NativePressable>
      <View style={style.photos}>{children}</View>
    </View>
  );
}

/** The place for a jersey that does not exist yet. */
export function NewPileTarget({
  label,
  canTake,
  onTake,
  testID,
}: {
  label: string;
  canTake: boolean;
  onTake: () => void;
  testID?: string;
}) {
  const theme = useKitTheme();
  const style = moveTargetStyle(theme, { canTake });

  return (
    <NativePressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !canTake }}
      disabled={!canTake}
      onPress={onTake}
      style={style.empty}
    >
      <Text variant="label" color={style.emptyColor}>
        {label}
      </Text>
    </NativePressable>
  );
}
