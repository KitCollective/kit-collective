import { describe, expect, it } from "vitest";
import { splitByWeight } from "./helpers/shard-sequencer.js";

describe("splitByWeight", () => {
  const paths = [
    "tests/identity.test.ts",
    "tests/collection.test.ts",
    "tests/e2e-test-data.test.ts",
    "tests/new-file.test.ts",
    "tests/another.test.ts",
  ];

  it.each([1, 2, 3, 8])("runs every file exactly once across %i shards", (count) => {
    const shards = splitByWeight(paths, count);

    expect(shards).toHaveLength(count);
    expect(shards.flat().sort()).toEqual([...paths].sort());
  });

  it("puts the two slowest files on different shards", () => {
    const [first = []] = splitByWeight(paths, 2);

    expect(first.includes("tests/identity.test.ts")).not.toBe(
      first.includes("tests/collection.test.ts"),
    );
  });
});
