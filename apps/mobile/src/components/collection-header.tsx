import { View } from "react-native";
import { collectionHeaderStyle } from "@/collection/collection-header-style";
import type { CollectionLayout } from "@/collection/collection-view-prefs";
import { useKitTheme } from "@/kit-theme";
import { IconButton, ScreenHeader, SegmentedControl } from "@/ui";

type CollectionHeaderProps = {
  /** Raised beside the title. */
  count?: number;
  /** Capture. Left out on the empty rail, where the two buttons below start it. */
  onAddPress?: () => void;
  /** Grid or rail; the switch shows only where there is a collection to show both ways. */
  layout?: CollectionLayout;
  onLayoutChange?: (layout: CollectionLayout) => void;
};

const LAYOUT_OPTIONS = [
  { value: "grid", label: "Gitter", testID: "collection-layout-grid" },
  { value: "rail", label: "Stativ", testID: "collection-layout-rail" },
] as const;

export function CollectionHeader({
  count,
  onAddPress,
  layout = "grid",
  onLayoutChange,
}: CollectionHeaderProps) {
  const style = collectionHeaderStyle(useKitTheme());
  const action = onAddPress
    ? { icon: "add" as const, label: "Tilføj trøje", testID: "collection-add", onPress: onAddPress }
    : undefined;
  const title = (
    <ScreenHeader
      title="Samling"
      count={count}
      accessibilityLabel={count ? `Samling, ${count} trøjer` : "Samling"}
      action={onLayoutChange ? undefined : action}
    />
  );

  if (!onLayoutChange) {
    return title;
  }

  // ScreenHeader takes one action, so the switch and capture sit beside it.
  return (
    <View style={style.row}>
      <View style={style.title}>{title}</View>
      <View style={style.controls}>
        <SegmentedControl
          label="Vis samlingen som"
          options={LAYOUT_OPTIONS}
          value={layout}
          onChange={onLayoutChange}
        />
        {action ? <IconButton variant="filled" {...action} /> : null}
      </View>
    </View>
  );
}
