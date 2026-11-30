import { View } from "react-native";
import { factsRowStyle } from "@/jersey-detail/facts-row-style";
import { useKitTheme } from "@/kit-theme";
import { Text } from "@/ui";
import type { ForeignFact } from "./foreign-jersey-view-model";

/** The free columns of the own jersey page, read only. */
export function ForeignJerseyFacts({ facts }: { facts: readonly ForeignFact[] }) {
  const style = factsRowStyle(useKitTheme());

  return (
    <View style={style.row}>
      {facts.map((fact) => (
        <View
          key={fact.key}
          testID={`jersey-detail-fact-${fact.key}`}
          accessible
          accessibilityLabel={fact.accessibilityLabel ?? `${fact.caption}, ${fact.value}`}
          style={style.column}
        >
          <View style={style.value}>
            <Text variant={fact.print ? "numberXl" : "heading"}>{fact.value}</Text>
          </View>
          <Text variant="caption" color="contentSecondary">
            {fact.caption}
          </Text>
        </View>
      ))}
    </View>
  );
}
