import { View } from "react-native";
import { collectionHeaderStyle } from "@/collection/collection-header-style";
import { useKitTheme } from "@/kit-theme";
import { copy } from "@/locales";
import { ScreenHeader, Text } from "@/ui";

type CollectionHeaderProps = {
  /** Capture. Left out on the empty rail, where the button below starts it. */
  onAddPress?: () => void;
  /** "N trøjer · N hold · ældste fra YYYY" (`collectionSummary`); left out while empty. */
  summary?: string | null;
};

/**
 * "Samling" and the capture button only, then the summary line (docs/design-system.md,
 * Revision 2026-12-03 · Samling 2.1, A). The view switch is the tool row's.
 */
export function CollectionHeader({ onAddPress, summary }: CollectionHeaderProps) {
  const style = collectionHeaderStyle(useKitTheme());
  const header = (
    <ScreenHeader
      title={copy.collection.header.title}
      action={
        onAddPress
          ? {
              icon: "add",
              label: copy.collection.header.add,
              testID: "collection-add",
              onPress: onAddPress,
            }
          : undefined
      }
    />
  );

  if (!summary) {
    return header;
  }

  return (
    <View>
      {header}
      <View style={style.summary}>
        <Text testID="collection-summary" variant="caption" color="contentSecondary">
          {summary}
        </Text>
      </View>
    </View>
  );
}
