import "./offline-github.mjs";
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
  const mutated = settingsSource.replace("<SectionHeading title={copy.settings.privacy} />", "");
  const violations = checkMobileProfileSettingsHub({ settingsSource: mutated });
  assert.ok(violations.some((v) => v.includes('missing section "privacy"')));

  const extra = checkMobileProfileSettingsHub({
    settingsSource: `${settingsSource}\n<SectionHeading title={copy.settings.extra} />`,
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

const localeDir = "apps/mobile/src/locales/da";

for (const file of ["settings.ts", "profile.ts"]) {
  const localePath = `${localeDir}/${file}`;
  const withText = (text) =>
    checkMobileProfileSettingsHub({
      [`locale:${localePath}`]: `${readFileSync(localePath, "utf8")}\nconst added = "${text}";`,
    });

  test(`checkMobileProfileSettingsHub fails when ${file} holds factory jargon`, () => {
    for (const word of ["shell", "placeholder", "stub", "gap slice", "milestone", "prefs slice"]) {
      const violations = withText(`Denne ${word} kommer snart`);
      assert.ok(
        violations.some((v) => v.startsWith(localePath) && v.includes("factory jargon")),
        word,
      );
    }
  });

  test(`checkMobileProfileSettingsHub fails when ${file} holds a removed row`, () => {
    for (const row of ["Skift adgangskode", "Password", "Login-historik", "Facebook"]) {
      const violations = withText(row);
      assert.ok(
        violations.some((v) => v.startsWith(localePath) && v.includes("a removed row is back")),
        row,
      );
    }
  });
}
