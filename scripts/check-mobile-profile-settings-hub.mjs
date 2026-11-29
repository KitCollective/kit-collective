#!/usr/bin/env node
/**
 * Ratchet (KIT-125, moved to the one-list Indstillinger by Trøjerummet ticket 31): fail CI when
 * own-Profil settings drifts from docs/design-system.md (Revision 2026-11-28): one flat list in
 * four sections, no hub with leaves, no password, login history or Facebook row, removed pages
 * stay removed, and prefs screens carry no factory jargon.
 */
import { existsSync, readFileSync } from "node:fs";

const profileDir = "apps/mobile/app/(tabs)/profile";
const indstillingerPath = `${profileDir}/indstillinger.tsx`;

const REQUIRED_SECTIONS = ["account", "aboutYou", "app", "privacy"];

const REMOVED_PAGES = [
  "kontoindstillinger",
  "sprog",
  "moerk-tilstand",
  "push-notifikationer",
  "email-notifikationer",
  "skift-adgangskode",
];

const REMOVED_ROWS = [/adgangskode|password/i, /Login-historik|fetchAuthEvents/, /facebook/i];

const PREFS_SCREENS = [
  `${profileDir}/notifications.tsx`,
  `${profileDir}/privatlivsindstillinger.tsx`,
];

const FACTORY_JARGON = [
  /\bshell\b/i,
  /\bplaceholder\b/i,
  /\bstub\b/i,
  /\bgap slice\b/i,
  /\bmilestone\b/i,
  /\bprefs slice\b/i,
];

/**
 * @param {Record<string, string>} [overrides]
 * @returns {string[]}
 */
export function checkMobileProfileSettingsHub(overrides = {}) {
  const violations = [];

  const indstillinger = overrides.indstillingerSource ?? readFileSync(indstillingerPath, "utf8");

  const sectionCount = (indstillinger.match(/<SectionHeading\b/g) ?? []).length;
  if (sectionCount !== REQUIRED_SECTIONS.length) {
    violations.push(
      `${indstillingerPath}: Indstillinger must have exactly ${REQUIRED_SECTIONS.length} sections (found ${sectionCount})`,
    );
  }

  for (const section of REQUIRED_SECTIONS) {
    if (!indstillinger.includes(`<SectionHeading title={SETTINGS_COPY.${section}} />`)) {
      violations.push(`${indstillingerPath}: missing section "${section}"`);
    }
  }

  for (const pattern of REMOVED_ROWS) {
    if (pattern.test(indstillinger)) {
      violations.push(`${indstillingerPath}: a removed row is back (${pattern})`);
    }
  }

  for (const page of REMOVED_PAGES) {
    if (existsSync(`${profileDir}/${page}.tsx`) || indstillinger.includes(`/profile/${page}`)) {
      violations.push(`${indstillingerPath}: removed page "${page}" is back`);
    }
  }

  for (const screenPath of PREFS_SCREENS) {
    const source = overrides[`prefs:${screenPath}`] ?? readFileSync(screenPath, "utf8");
    for (const pattern of FACTORY_JARGON) {
      if (pattern.test(source)) {
        violations.push(`${screenPath}: prefs drill must not use factory jargon (${pattern})`);
      }
    }
  }

  return violations;
}

function main() {
  const violations = checkMobileProfileSettingsHub();
  if (violations.length === 0) {
    console.log("check-mobile-profile-settings-hub: ok");
    return;
  }

  console.error("check-mobile-profile-settings-hub: violations:");
  for (const violation of violations) {
    console.error(`  - ${violation}`);
  }
  process.exit(1);
}

if (import.meta.url === new URL(process.argv[1], "file:").href) {
  main();
}
