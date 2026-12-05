/**
 * Which stacks of a grouping job fed in batches can be read now. A stack is read once, as soon as
 * no later call can add a photo to it: every stack but the one the last call ended on (the next
 * call is shown that one again), and that one too once the job has no photos left to sort.
 * The Collector's earlier shirts (`priorGroups`) are not read here: their photos are not on the
 * server. Pure.
 */
import { MAX_PHOTOS_PER_GROUP } from "./grouping-vision-prompt.js";
import type { GroupingChunkGroup } from "./vision-grouping-chunks.js";
import { type GroupingFeedState, photoIdOfGroupingKey } from "./vision-grouping-feed.js";

/** A stack is known by its first photo: a stack only grows, so that never changes. */
export function stackIdOf(group: { photoIds: string[] }): string | undefined {
  return group.photoIds[0];
}

export function stacksToRead(state: GroupingFeedState, keys: string[]): GroupingChunkGroup[] {
  const { feed } = state;
  const prior = new Set(feed.priorGroups.flatMap((group) => group.photoIds));
  const started = new Set(feed.reads.map((read) => read.stackId));
  const done = feed.finished && feed.consumed >= keys.length;
  const lastShown = done ? null : photoIdOfGroupingKey(keys[feed.consumed - 1] ?? "");
  return state.groups.filter((group) => {
    const stackId = stackIdOf(group);
    if (!stackId || started.has(stackId) || group.photoIds.some((id) => prior.has(id))) {
      return false;
    }
    const mayGrow =
      lastShown !== null &&
      group.photoIds.includes(lastShown) &&
      group.photoIds.length < MAX_PHOTOS_PER_GROUP;
    return !mayGrow;
  });
}
