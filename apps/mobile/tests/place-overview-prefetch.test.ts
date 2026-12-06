import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// Source-text on purpose: the prefetch imports the API clients, which load react-native,
// and module mocking is banned, so there is no behaviour seam to call it through.
function read(path: string): string {
  return readFileSync(join(__dirname, "..", path), "utf8");
}

describe("place overview prefetch", () => {
  it("warms Samling from the jerseys alone, without the removed shortcuts", () => {
    const prefetch = read("src/navigation/place-overview-prefetch.ts");

    expect(prefetch).toContain("fetchCollectionJerseys(accessToken, null)");
    expect(prefetch).not.toMatch(/shortcuts/i);
    expect(read("src/navigation/place-overview-cache.ts")).not.toMatch(/shortcut/i);
  });
});
