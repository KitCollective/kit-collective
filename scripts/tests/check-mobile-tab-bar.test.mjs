import "./offline-github.mjs";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { checkMobileTabBar, tabTriggerNames } from "../check-mobile-tab-bar.mjs";

const tabLayoutPath = "apps/mobile/app/(tabs)/_layout.tsx";

test("native tab layout declares five triggers in the locked order", () => {
  const source = readFileSync(tabLayoutPath, "utf8");
  assert.deepEqual(tabTriggerNames(source), [
    "search",
    "inbox",
    "collection",
    "wishlist",
    "profile",
  ]);
});

const PROFILE_TRIGGER = /<NativeTabs\.Trigger\s+name="profile"[\s\S]*?<\/NativeTabs\.Trigger>/;

test("trigger name count drops when a trigger is removed", () => {
  const source = readFileSync(tabLayoutPath, "utf8");
  const mutated = source.replace(PROFILE_TRIGGER, "");
  assert.deepEqual(tabTriggerNames(mutated), ["search", "inbox", "collection", "wishlist"]);
});

test("checkMobileTabBar fails when the tab order is broken", () => {
  const source = readFileSync(tabLayoutPath, "utf8");
  const mutated = source.replace(PROFILE_TRIGGER, "");
  const violations = checkMobileTabBar({ layoutSource: mutated });
  assert.ok(violations.some((violation) => violation.includes("expected five tabs in order")));
});

test("checkMobileTabBar fails when capture is reintroduced as a tab", () => {
  const source = readFileSync(tabLayoutPath, "utf8");
  const mutated = source.replace(
    /<NativeTabs\.Trigger(\s+)name="collection"/,
    '<NativeTabs.Trigger name="add"></NativeTabs.Trigger>$&',
  );
  const violations = checkMobileTabBar({ layoutSource: mutated });
  assert.ok(violations.some((violation) => violation.includes("capture must not be a tab")));
});

test("checkMobileTabBar passes on the real sources", () => {
  assert.deepEqual(checkMobileTabBar(), []);
});

test("checkMobileTabBar fails when a tab stops reading its own label key", () => {
  const source = readFileSync(tabLayoutPath, "utf8");
  const mutated = source.replace("copy.navigation.tabs.search", "copy.navigation.tabs.profile");
  const violations = checkMobileTabBar({ layoutSource: mutated });
  assert.ok(violations.some((violation) => violation.includes('tab "search" must be labelled')));
});

test("checkMobileTabBar fails when the Danish tab label changes", () => {
  const source = readFileSync("apps/mobile/src/locales/da/navigation.ts", "utf8");
  const mutated = source.replace('"Søg"', '"Find"');
  const violations = checkMobileTabBar({ navigationLocaleSource: mutated });
  assert.ok(violations.some((violation) => violation.includes('missing Danish tab label "Søg"')));
});

test("checkMobileTabBar fails when the capture button is renamed", () => {
  const source = readFileSync("apps/mobile/src/locales/da/collection.ts", "utf8");
  const mutated = source.replace('"Tilføj trøje"', '"Ny trøje"');
  const violations = checkMobileTabBar({ collectionLocaleSource: mutated });
  assert.ok(violations.some((violation) => violation.includes("Samling header button")));
});

test("checkMobileTabBar fails when Samling leaves the center", () => {
  const source = readFileSync(tabLayoutPath, "utf8");
  const search = /<NativeTabs\.Trigger\s+name="search"[\s\S]*?<\/NativeTabs\.Trigger>/.exec(
    source,
  )[0];
  const collection = /<NativeTabs\.Trigger\s+name="collection"[\s\S]*?<\/NativeTabs\.Trigger>/.exec(
    source,
  )[0];
  const mutated = source
    .replace(search, "@@SEARCH@@")
    .replace(collection, search)
    .replace("@@SEARCH@@", collection);
  const violations = checkMobileTabBar({ layoutSource: mutated });
  assert.ok(
    violations.some((violation) =>
      violation.includes("Samling (collection) must be the center tab"),
    ),
  );
});

test("checkMobileTabBar fails when a tab label is shown", () => {
  const source = readFileSync(tabLayoutPath, "utf8");
  const mutated = source.replace(/<NativeTabs\.Trigger\.Label hidden/, "<NativeTabs.Trigger.Label");
  const violations = checkMobileTabBar({ layoutSource: mutated });
  assert.ok(violations.some((violation) => violation.includes("label must be hidden")));
});

test("checkMobileTabBar fails when a label is hidden with an empty string", () => {
  const source = readFileSync(tabLayoutPath, "utf8");
  const mutated = source.replace(
    /<NativeTabs\.Trigger\.Label hidden>\s*\{copy\.navigation\.tabs\.inbox\}/,
    '<NativeTabs.Trigger.Label hidden>{""}',
  );
  const violations = checkMobileTabBar({ layoutSource: mutated });
  assert.ok(violations.some((violation) => violation.includes('tab "inbox" must be labelled')));
});

test("checkMobileTabBar fails when a tab drops its own template icon", () => {
  const source = readFileSync(tabLayoutPath, "utf8");
  const mutated = source.replace("tabBarIcons.wishlist", "tabBarIcons.profile");
  const violations = checkMobileTabBar({ layoutSource: mutated });
  assert.ok(
    violations.some((violation) => violation.includes('tab "wishlist" must use its template icon')),
  );
});
