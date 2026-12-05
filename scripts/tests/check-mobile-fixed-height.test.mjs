import "./offline-github.mjs";
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  currentBaseline,
  findFixedHeights,
  findFixedHeightViolations,
} from "../check-mobile-fixed-height.mjs";

const row = "apps/mobile/src/inbox/fake-row-style.ts";

test("a fixed height in a style object is found with its line", () => {
  const source = "export const row = {\n  height: theme.size.rowTall,\n};\n";
  assert.deepEqual(findFixedHeights(row, source), [2]);
});

test("minHeight, maxHeight and lineHeight are not fixed heights", () => {
  const source =
    "const a = { minHeight: 44, maxHeight: 200, lineHeight: 20, height: 10 };\n" +
    "const b = { 'height': 4 };\n";
  assert.deepEqual(findFixedHeights(row, source), [1, 2]);
});

test("a shadow offset is not a layout height", () => {
  const source = "const s = { shadowOffset: { width: 0, height: 4 } };\n";
  assert.deepEqual(findFixedHeights(row, source), []);
});

test("a new fixed height fails, with the file and line", () => {
  const sources = new Map([[row, "const a = {\n  height: 56,\n};\n"]]);
  const found = findFixedHeightViolations(sources, {});
  assert.equal(found.length, 1);
  assert.match(found[0], /^apps\/mobile\/src\/inbox\/fake-row-style\.ts:2: fixed height/);
});

test("a listed file passes up to its count and fails above it", () => {
  const one = new Map([[row, "const a = { height: 1 };\n"]]);
  const two = new Map([[row, "const a = { height: 1 };\nconst b = { height: 2 };\n"]]);
  assert.deepEqual(findFixedHeightViolations(one, { [row]: 1 }), []);
  assert.equal(findFixedHeightViolations(two, { [row]: 1 }).length, 1);
});

test("the baseline cannot stay higher than the code, so it only shrinks", () => {
  const none = new Map([[row, "const a = { minHeight: 1 };\n"]]);
  assert.equal(findFixedHeightViolations(none, { [row]: 1 }).length, 1);
  assert.equal(findFixedHeightViolations(new Map(), { [row]: 1 }).length, 1);
});

test("test files and files outside the app are not scanned", () => {
  const sources = new Map([
    ["apps/mobile/src/inbox/fake.test.ts", "const a = { height: 1 };\n"],
    ["apps/web/src/fake.ts", "const a = { height: 1 };\n"],
  ]);
  assert.deepEqual(findFixedHeightViolations(sources, {}), []);
  assert.deepEqual(currentBaseline(sources), {});
});

test("a baseline above the base branch's fails, one at or below passes", () => {
  const one = new Map([[row, "const a = { height: 1 };\n"]]);
  assert.equal(findFixedHeightViolations(one, { [row]: 1 }, {}).length, 1);
  assert.deepEqual(findFixedHeightViolations(one, { [row]: 1 }, { [row]: 2 }), []);
});
