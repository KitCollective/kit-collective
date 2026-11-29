import { ScreenHeader } from "@/ui";

type CollectionHeaderProps = {
  /** Raised beside the title. */
  count?: number;
  /** Capture. Left out on the empty rail, where the two buttons below start it. */
  onAddPress?: () => void;
};

export function CollectionHeader({ count, onAddPress }: CollectionHeaderProps) {
  return (
    <ScreenHeader
      title="Samling"
      count={count}
      accessibilityLabel={count ? `Samling, ${count} trøjer` : "Samling"}
      action={
        onAddPress
          ? { icon: "add", label: "Tilføj trøje", testID: "collection-add", onPress: onAddPress }
          : undefined
      }
    />
  );
}
