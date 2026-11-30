import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { checkMobileTabBar, tabTriggerNames } from "../check-mobile-tab-bar.mjs";

const tabLayoutPath = "apps/mobile/app/(tabs)/_layout.tsx";

test("native tab layout declares five triggers in the locked order", () => {
  const source = readFileSync(tabLayoutPath, "utf8");
  assert.deepEqual(tabTriggerNames(source), [
    "collection",
    "inbox",
    "search",
    "wishlist",
    "profile",
  ]);
});

const PROFILE_TRIGGER = /<NativeTabs\.Trigger\s+name="profile"[\s\S]*?<\/NativeTabs\.Trigger>/;

test("trigger name count drops when a trigger is removed", () => {
  const source = readFileSync(tabLayoutPath, "utf8");
  const mutated = source.replace(PROFILE_TRIGGER, "");
  assert.deepEqual(tabTriggerNames(mutated), ["collection", "inbox", "search", "wishlist"]);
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
    /<NativeTabs\.Trigger(\s+)name="search"/,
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
