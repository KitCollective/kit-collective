import { relative } from "node:path";
import { BaseSequencer, type TestSpecification } from "vitest/node";

/**
 * Seconds per slow file, from CI run 46178852014. A stale or missing entry only unbalances the
 * runners: every file still lands in exactly one shard.
 */
const SECONDS: Record<string, number> = {
  "tests/identity.test.ts": 83,
  "tests/collection.test.ts": 77,
  "tests/e2e-test-data.test.ts": 44,
  "tests/e2e-test-data-http.test.ts": 36,
  "tests/vision-catalog-mapper.test.ts": 26,
  "tests/conversations.test.ts": 21,
  "tests/wishlist-match.test.ts": 21,
  "tests/vision-fixed-collector.test.ts": 18,
};
const OTHER_SECONDS = 3;

/** Heaviest file first onto the lightest shard, so the runners finish together. */
export function splitByWeight(paths: readonly string[], count: number): string[][] {
  const shards = Array.from({ length: count }, () => {
    const mine: string[] = [];
    return { seconds: 0, paths: mine };
  });
  const weight = (path: string) => SECONDS[path] ?? OTHER_SECONDS;
  const ordered = [...paths].sort((a, b) => weight(b) - weight(a) || a.localeCompare(b));
  for (const path of ordered) {
    const lightest = shards.reduce((best, shard) => (shard.seconds < best.seconds ? shard : best));
    lightest.seconds += weight(path);
    lightest.paths.push(path);
  }
  return shards.map((shard) => shard.paths);
}

export class ShardSequencer extends BaseSequencer {
  override async shard(files: TestSpecification[]): Promise<TestSpecification[]> {
    const { root, shard } = this.ctx.config;
    if (!shard) {
      return files;
    }
    const pathOf = (file: TestSpecification) => relative(root, file.moduleId).replaceAll("\\", "/");
    const mine = new Set(splitByWeight(files.map(pathOf), shard.count)[shard.index - 1]);
    return files.filter((file) => mine.has(pathOf(file)));
  }
}
