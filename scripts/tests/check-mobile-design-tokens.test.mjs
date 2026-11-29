import assert from "node:assert/strict";
import { test } from "node:test";
import {
  checkComposedPixelReserveExports,
  extractExportedFunctionBodies,
  findComposedPixelReserveViolations,
  findRawStyleLines,
  findRawStyleViolations,
  isComposedPixelReserveExport,
} from "../check-mobile-design-tokens.mjs";

const component = "apps/mobile/src/components/fake.tsx";
const withOneOffence = "const styles = {\n  row: { paddingTop: 12 },\n};\n";

test("a raw number or font name in a style fails with file and line", () => {
  const found = findRawStyleViolations(new Map([[component, withOneOffence]]), {});
  assert.equal(found.length, 1);
  assert.match(found[0], /^apps\/mobile\/src\/components\/fake\.tsx:2: raw style value/);
  for (const line of [
    "margin: -4",
    "marginHorizontal: 8",
    "borderTopLeftRadius: 8",
    "fontSize: 20",
    "lineHeight: 24",
    "minHeight: 44",
    "maxWidth: 300",
    "gap: 2",
    "columnGap: 4",
    "width: 0.5",
    'fontFamily: "Archivo_700Bold"',
  ]) {
    assert.equal(findRawStyleLines(line).length, 1, line);
  }
});

test("tokens, zero, strings and comments pass", () => {
  for (const line of [
    "padding: theme.space.lg",
    "gap: 0",
    "width: '100%'",
    "fontFamily: role.fontFamily",
    "// padding: 12",
    "/* height: 40 */",
    "strokeWidth: 2",
    "flex: 1",
  ]) {
    assert.deepEqual(findRawStyleLines(line), [], line);
  }
});

test("theme modules and tests may hold values", () => {
  const sources = new Map([
    ["apps/mobile/src/kit-theme/theme.ts", withOneOffence],
    ["apps/mobile/src/theme/tokens.ts", withOneOffence],
    ["apps/mobile/src/components/fake.test.ts", withOneOffence],
  ]);
  assert.deepEqual(findRawStyleViolations(sources, {}), []);
});

test("the baseline allows today's offences and no more", () => {
  const sources = new Map([[component, withOneOffence]]);
  assert.deepEqual(findRawStyleViolations(sources, { [component]: 1 }), []);
  const grown = new Map([[component, `${withOneOffence}const more = { margin: 4 };\n`]]);
  assert.equal(findRawStyleViolations(grown, { [component]: 1 }).length, 2);
});

test("a fixed file must leave the baseline", () => {
  const clean = new Map([[component, "const styles = {};\n"]]);
  assert.match(findRawStyleViolations(clean, { [component]: 1 })[0], /remove it from/);
  const fewer = new Map([[component, withOneOffence]]);
  assert.match(findRawStyleViolations(fewer, { [component]: 3 })[0], /lower it in/);
});

test("raising or adding to the baseline fails against the base branch", () => {
  const sources = new Map([[component, withOneOffence]]);
  const raised = findRawStyleViolations(sources, { [component]: 1 }, {});
  assert.match(raised[0], /may only shrink/);
  assert.deepEqual(findRawStyleViolations(sources, { [component]: 1 }, { [component]: 2 }), []);
});

test("isComposedPixelReserveExport detects multi-token reserve helpers", () => {
  const body = `
    const insets = useSafeAreaInsets();
    return (
      space.insetLg * 2 +
      space.insetMd +
      space.insetLg +
      space.insetSm +
      insets.bottom +
      space.insetMd
    );
  `;
  assert.equal(isComposedPixelReserveExport(body), true);
});

test("isComposedPixelReserveExport ignores single-token padding", () => {
  const body = "return space.insetMd + insets.bottom;";
  assert.equal(isComposedPixelReserveExport(body), false);
});

test("extractExportedFunctionBodies finds exported functions", () => {
  const source = `
    export function useTabBarContentPadding(): number {
      return space.insetLg + space.insetMd + space.insetSm;
    }
  `;
  const functions = extractExportedFunctionBodies(source);
  assert.equal(functions.length, 1);
  assert.equal(functions[0].name, "useTabBarContentPadding");
});

test("checkComposedPixelReserveExports passes on current tree", () => {
  const violations = checkComposedPixelReserveExports();
  assert.deepEqual(violations, []);
});

test("findComposedPixelReserveViolations fails when a reserve helper is reused", () => {
  const fileSources = new Map([
    [
      "apps/mobile/src/components/fake.ts",
      `
        export function useTabBarContentPadding(): number {
          return space.insetLg + space.insetMd + space.insetLg + space.insetSm;
        }
      `,
    ],
    [
      "apps/mobile/app/(tabs)/search.tsx",
      `import { useTabBarContentPadding } from "@/components/fake";`,
    ],
    [
      "apps/mobile/app/(tabs)/profile.tsx",
      `import { useTabBarContentPadding } from "@/components/fake";`,
    ],
  ]);

  const violations = findComposedPixelReserveViolations(fileSources);
  assert.equal(violations.length, 1);
  assert.match(violations[0], /useTabBarContentPadding/);
});
