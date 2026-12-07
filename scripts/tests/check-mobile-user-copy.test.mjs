import "./offline-github.mjs";
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  findUserCopyViolations,
  findUserLiterals,
  pruneBaseline,
} from "../check-mobile-user-copy.mjs";

const screen = "apps/mobile/src/search/screen.tsx";
const texts = (source, path = screen) => findUserLiterals(path, source).map((found) => found.text);

test("finds text in JSX, in text attributes and behind ternaries", () => {
  assert.deepEqual(texts("const a = <Text>Gem</Text>;"), ["Gem"]);
  assert.deepEqual(texts('const a = <IconButton accessibilityLabel="Close" />;'), ["Close"]);
  assert.deepEqual(texts('const a = <Button label={busy ? "saving now" : "save it"} />;'), [
    "saving now",
    "save it",
  ]);
  assert.deepEqual(texts('const row = { title: "coming soon" };'), ["coming soon"]);
});

test("finds Danish and sentence-like strings anywhere", () => {
  assert.deepEqual(texts('const a = "Kunne ikke hente samling";'), ["Kunne ikke hente samling"]);
  // biome-ignore lint/suspicious/noTemplateCurlyInString: the source under test holds a template.
  assert.deepEqual(texts("const a = (n) => `stand ${n}`;"), []);
  // biome-ignore lint/suspicious/noTemplateCurlyInString: the source under test holds a template.
  assert.deepEqual(texts("const a = (n) => `${n} af 10`;"), ["{} af 10"]);
  assert.deepEqual(texts('const a = ["Tilbage", "Coming soon"];'), ["Tilbage", "Coming soon"]);
  assert.deepEqual(texts('throw new Error("Kunne ikke gemme");'), ["Kunne ikke gemme"]);
});

test("leaves code strings alone", () => {
  const source = `
    import { View } from "react-native";
    type Kind = "Home" | "Away";
    const a = <View testID="stand-picker" accessibilityRole="button" name="chevron-back" />;
    const b = fetch("/v1/catalog", { method: "POST", headers: { Authorization: "Bearer x" } });
    const c = key === "Escape" ? "image/jpeg" : "capture_session";
    const d = "SELECT id FROM capture_session WHERE id = ?";
    throw new Error("Draft not found");
    console.log("Upload finished");
  `;
  assert.deepEqual(texts(source), []);
});

test("skips the locale folder and tests", () => {
  const sources = new Map([
    ["apps/mobile/src/locales/da/search.ts", 'export const search = { title: "Søg" };'],
    ["apps/mobile/src/search/screen.test.ts", 'const a = "Søg";'],
  ]);
  assert.deepEqual(findUserCopyViolations(sources, {}), []);
});

test("refuses new text, also next to baseline text", () => {
  const sources = new Map([[screen, 'const a = ["Søg", "Søg"];']]);
  assert.deepEqual(findUserCopyViolations(sources, { [screen]: ["Søg", "Søg"] }), []);
  const violations = findUserCopyViolations(sources, { [screen]: ["Søg"] });
  assert.equal(violations.length, 1);
  assert.match(violations[0], /screen\.tsx:1: user-facing text "Søg"/);
});

test("refuses a baseline entry whose text is gone, and prunes it", () => {
  const sources = new Map([[screen, 'const a = "Søg";']]);
  const baseline = { [screen]: ["Søg", "Gem"], "apps/mobile/src/gone.ts": ["Luk"] };
  const violations = findUserCopyViolations(sources, baseline);
  assert.equal(violations.length, 2);
  assert.match(violations[0], /--prune/);
  assert.deepEqual(pruneBaseline(sources, baseline), { [screen]: ["Søg"] });
});

test("pruning never adds an entry", () => {
  const sources = new Map([[screen, 'const a = ["Søg", "Gem"];']]);
  assert.deepEqual(pruneBaseline(sources, {}), {});
});

test("refuses a baseline that grew against the base branch", () => {
  const sources = new Map([[screen, 'const a = ["Søg", "Gem"];']]);
  const baseline = { [screen]: ["Søg", "Gem"] };
  const violations = findUserCopyViolations(sources, baseline, { [screen]: ["Søg"] });
  assert.deepEqual(violations, [
    `scripts/mobile-copy-baseline.json: ${screen} gained "Gem" — the baseline may only shrink`,
  ]);
});

test("refuses the Danish-only label maps of the domain package", () => {
  const files = new Map([
    [
      screen,
      'import { KIT_TYPE_LABELS_DA } from "@kit/domain";\nconst a = KIT_TYPE_LABELS_DA.home;',
    ],
  ]);
  const violations = findUserCopyViolations(files, {});
  assert.equal(violations.length, 1);
  assert.match(violations[0], /KIT_TYPE_LABELS_DA is Danish only/);
});
