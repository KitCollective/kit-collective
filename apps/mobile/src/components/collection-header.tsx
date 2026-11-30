import { useWindowDimensions, View } from "react-native";
import { collectionHeaderStyle } from "@/collection/collection-header-style";
import { COLLECTION_LAYOUTS, type CollectionLayout } from "@/collection/collection-view-prefs";
import { useKitTheme } from "@/kit-theme";
import { copy } from "@/locales";
import { IconButton, ScreenHeader, SegmentedControl } from "@/ui";
import { isLargeText } from "@/ui/large-text";

type CollectionHeaderProps = {
  /** Raised beside the title. */
  count?: number;
  /** Capture. Left out on the empty rail, where the two buttons below start it. */
  onAddPress?: () => void;
  /** Grid or rail; the switch shows only where there is a collection to show both ways. */
  layout?: CollectionLayout;
  onLayoutChange?: (layout: CollectionLayout) => void;
};

export function CollectionHeader({
  count,
  onAddPress,
  layout = "grid",
  onLayoutChange,
}: CollectionHeaderProps) {
  const { fontScale } = useWindowDimensions();
  const style = collectionHeaderStyle(useKitTheme(), { largeText: isLargeText(fontScale) });
  const action = onAddPress
    ? {
        icon: "add" as const,
        label: copy.collection.header.add,
        testID: "collection-add",
        onPress: onAddPress,
      }
    : undefined;
  const layoutOptions = COLLECTION_LAYOUTS.map((value) => ({
    value,
    label: copy.collection.layouts[value],
    testID: `collection-layout-${value}`,
  }));
  const title = (
    <ScreenHeader
      title={copy.collection.header.title}
      count={count}
      accessibilityLabel={
        count ? copy.collection.header.titleWithCount(count) : copy.collection.header.title
      }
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
          label={copy.collection.header.layoutSwitch}
          options={layoutOptions}
          value={layout}
          onChange={onLayoutChange}
        />
        {action ? <IconButton variant="filled" {...action} /> : null}
      </View>
    </View>
  );
}
