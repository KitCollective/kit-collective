import type { SideChip } from "@/collection/collection-view-model";
import { copy } from "@/locales";

/** The route of a side's page (Samling 2.1, C), opened from its side chip. */
export function sidePageHref(sideKey: string): `/(tabs)/collection/side/${string}` {
  return `/(tabs)/collection/side/${encodeURIComponent(sideKey)}`;
}

/** "FC København, 3 trøjer": a chip is read with its count. */
export function sideChipAccessibilityLabel(chip: SideChip): string {
  return copy.collection.sideChips.accessibilityLabel(chip.label, chip.count);
}
