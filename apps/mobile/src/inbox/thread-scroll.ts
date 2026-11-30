import { type ThreadItem, threadItemIndex } from "./thread-view-model";

/** How far above the end still counts as reading the newest message. */
const NEAR_END = 80;

/** A thread opens on its newest message, unless it was opened on a message that is in it. */
export function opensAtNewest(items: ThreadItem[], focusMessageId: string | null): boolean {
  return threadItemIndex(items, focusMessageId) === null;
}

/** Whether new content should still pull the list down: not once the Collector has scrolled up. */
export function isNearEnd({
  contentOffset,
  layoutMeasurement,
  contentSize,
}: {
  contentOffset: { y: number };
  layoutMeasurement: { height: number };
  contentSize: { height: number };
}): boolean {
  return contentSize.height - (contentOffset.y + layoutMeasurement.height) <= NEAR_END;
}
