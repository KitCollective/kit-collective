import { Pressable as NativePressable, View } from "react-native";
import { useMarks } from "@/catalog/use-mark";
import { useKitTheme } from "@/kit-theme";
import { Crest, Text } from "@/ui";
import { pressStyle } from "@/ui/pressable-style";
import { factsRowStyle } from "./facts-row-style";
import type { FactView } from "./jersey-detail-view-model";

export type FactsRowProps = {
  /** Up to four. */
  facts: readonly FactView[];
  disabled?: boolean;
  /** Called for a fact that can be changed. */
  onPress: (key: "size" | "condition" | "badge") => void;
};

/** Large value, caption, no box. A missing fact is an underlined action. */
export function FactsRow({ facts, disabled = false, onPress }: FactsRowProps) {
  const theme = useKitTheme();
  const style = factsRowStyle(theme);
  const marks = useMarks();

  return (
    <View style={style.row}>
      {facts.map((fact) => {
        const testID = `jersey-detail-fact-${fact.key}`;
        const { key } = fact;

        if (key === "league") {
          // A league without a stored mark answers 404 and the crest keeps its letter.
          const mark = marks(fact.markPath ?? null);
          return (
            <View
              key={key}
              testID={testID}
              accessible
              accessibilityLabel={fact.accessibilityLabel}
              style={[style.column, style.markColumn]}
            >
              <Crest uri={mark.uri} headers={mark.headers} name={fact.value} size="xl" />
              <Text variant="caption" color="contentSecondary">
                {fact.caption}
              </Text>
            </View>
          );
        }

        return (
          <NativePressable
            key={key}
            testID={testID}
            accessibilityRole="button"
            accessibilityLabel={fact.accessibilityLabel}
            accessibilityHint={fact.accessibilityHint}
            accessibilityState={{ disabled }}
            disabled={disabled}
            onPress={() => onPress(key)}
            style={({ pressed }) => [style.column, pressStyle(theme, { pressed })]}
          >
            <View style={style.value}>
              {fact.kind === "add" ? (
                <View style={style.action}>
                  <Text variant="label">{fact.value}</Text>
                </View>
              ) : (
                <Text variant={fact.kind === "print" ? "numberXl" : "heading"}>{fact.value}</Text>
              )}
            </View>
            <Text variant="caption" color="contentSecondary">
              {fact.caption}
            </Text>
          </NativePressable>
        );
      })}
    </View>
  );
}
