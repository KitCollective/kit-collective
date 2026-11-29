import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { checkMobileProfileSettingsHub } from "../check-mobile-profile-settings-hub.mjs";

const settingsPath = "apps/mobile/app/(tabs)/profile/indstillinger.tsx";

test("checkMobileProfileSettingsHub passes on locked Indstillinger hub", () => {
  const violations = checkMobileProfileSettingsHub();
  assert.deepEqual(violations, []);
});

test("checkMobileProfileSettingsHub fails when a section is removed", () => {
  const settingsSource = readFileSync(settingsPath, "utf8");
  const mutated = settingsSource.replace("<SectionHeading title={SETTINGS_COPY.privacy} />", "");
  const violations = checkMobileProfileSettingsHub({ settingsSource: mutated });
  assert.ok(violations.some((v) => v.includes('missing section "privacy"')));

  const extra = checkMobileProfileSettingsHub({
    settingsSource: `${settingsSource}\n<SectionHeading title={SETTINGS_COPY.extra} />`,
  });
  assert.ok(extra.some((v) => v.includes("exactly 4 sections (found 5)")));
});

test("checkMobileProfileSettingsHub fails when a prefs drill uses factory jargon", () => {
  const notificationsPath = "apps/mobile/app/(tabs)/profile/notifications.tsx";
  const source = readFileSync(notificationsPath, "utf8");
  const mutated = `${source}\n// shell placeholder`;
  const violations = checkMobileProfileSettingsHub({ [`prefs:${notificationsPath}`]: mutated });
  assert.ok(violations.some((v) => v.includes("factory jargon")));
});

test("checkMobileProfileSettingsHub fails when a removed row or page comes back", () => {
  const settingsSource = readFileSync(settingsPath, "utf8");
  const violations = checkMobileProfileSettingsHub({
    settingsSource: `${settingsSource}\n<ListRow title="Skift adgangskode" />\n"/(tabs)/profile/sprog"`,
  });
  assert.ok(violations.some((v) => v.includes("a removed row is back")));
  assert.ok(violations.some((v) => v.includes('removed page "sprog"')));
});
