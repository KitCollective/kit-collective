import { describe, expect, test } from "vitest";
import { writeScopesOverlap } from "../../src/start-rule/write-scope.js";

describe("writeScopesOverlap", () => {
  test.each([
    ["a recursive glob and a file glob inside it", "a/**", "a/b/*.ts"],
    ["a file and a recursive glob above it", "apps/sam/src/x.ts", "apps/sam/src/**"],
    ["the same file", "apps/sam/src/x.ts", "apps/sam/src/x.ts"],
    ["a star segment and a literal it matches", "apps/*/src/x.ts", "apps/sam/src/x.ts"],
    ["a leading recursive glob", "**/config.ts", "apps/sam/src/config.ts"],
    ["two wildcard segments it cannot rule out", "apps/sam/*.ts", "apps/sam/x*"],
    ["a bare folder and a file under it", "apps/sam", "apps/sam/src/x.ts"],
    ["a brace segment it does not expand", "apps/{sam,api}/x.ts", "apps/sam/x.ts"],
  ])("%s overlap", (_name, a, b) => {
    expect(writeScopesOverlap([a], [b])).toBe(true);
    expect(writeScopesOverlap([b], [a])).toBe(true);
  });

  test.each([
    ["sibling apps", "apps/api/**", "apps/sam/**"],
    ["two different files", "apps/sam/src/x.ts", "apps/sam/src/y.ts"],
    ["two names where one starts and ends the other", "docs/a", "docs/aa"],
    ["a star segment that cannot match the literal", "apps/sam/*.ts", "apps/sam/x.md"],
    ["paths of different depth without a recursive glob", "apps/sam/*", "apps/sam/src/x.ts"],
  ])("%s do not overlap", (_name, a, b) => {
    expect(writeScopesOverlap([a], [b])).toBe(false);
    expect(writeScopesOverlap([b], [a])).toBe(false);
  });

  test("overlaps when any entry of one scope overlaps any entry of the other", () => {
    expect(writeScopesOverlap(["apps/api/**", "docs/x.md"], ["apps/mobile/**", "docs/**"])).toBe(
      true,
    );
  });

  test.each([
    ["a tests folder under apps", "apps/sam/tests/**"],
    ["a test file glob under packages", "packages/kit/src/*.test.ts"],
    ["a tsx test file", "packages/kit/src/foo.test.tsx"],
    ["an mts test file", "apps/sam/src/x.test.mts"],
  ])("ignores %s: companion test paths never count", (_name, companion) => {
    expect(writeScopesOverlap([companion], ["**"])).toBe(false);
    expect(writeScopesOverlap(["**"], [companion])).toBe(false);
    expect(writeScopesOverlap([companion], [companion])).toBe(false);
  });

  test.each([
    ["a tests folder outside apps and packages", "scripts/tests/**", "scripts/tests/x.test.mjs"],
    ["a tests glob rooted at **, against tests under scripts", "**/tests/**", "scripts/tests/**"],
    [
      "a .test. file that is not code",
      "apps/api/fixtures/*.test.json",
      "apps/api/fixtures/*.test.json",
    ],
    ["a path that ends in a tests segment", "apps/sam/tests", "apps/sam/tests"],
  ])("still counts %s", (_name, a, b) => {
    expect(writeScopesOverlap([a], [b])).toBe(true);
    expect(writeScopesOverlap([b], [a])).toBe(true);
  });
});
