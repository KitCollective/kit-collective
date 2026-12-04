#!/usr/bin/env node
/**
 * Ratchet (KIT-42): fail CI when the Expo bottom navigation drifts from the locked
 * native-tabs design (docs/design-system.md → Tab bar, revision 2026-12-03). The bar
 * is `NativeTabs` (iOS 26 Liquid Glass) with five icon-only tabs in a fixed order,
 * Samling (Skjoldet) in the center, each tab's Danish name kept as a hidden label,
 * our own template icons, and capture living as the Samling header action — never a tab.
 */
import { readFileSync } from "node:fs";

const tabLayoutPath = "apps/mobile/app/(tabs)/_layout.tsx";
const collectionHeaderPath = "apps/mobile/src/components/collection-header.tsx";
const navigationLocalePath = "apps/mobile/src/locales/da/navigation.ts";
const collectionLocalePath = "apps/mobile/src/locales/da/collection.ts";

const EXPECTED_TAB_ORDER = ["search", "inbox", "collection", "wishlist", "profile"];
/** Danish label per tab. The layout reads it by key; the locale file holds the words. */
const EXPECTED_LABELS = {
  collection: "Samling",
  inbox: "Indbakke",
  search: "Søg",
  wishlist: "Ønsker",
  profile: "Profil",
};

/** Ordered list of NativeTabs.Trigger route names as declared in the layout. */
export function tabTriggerNames(source) {
  return [...source.matchAll(/<NativeTabs\.Trigger\s+name="([^"]+)"/g)].map((match) => match[1]);
}

/** The source of one tab's NativeTabs.Trigger element; empty when it is not declared. */
function triggerBlock(source, name) {
  const pattern = new RegExp(
    `<NativeTabs\\.Trigger\\s+name="${name}"[\\s\\S]*?</NativeTabs\\.Trigger>`,
  );
  return pattern.exec(source)?.[0] ?? "";
}

export function checkMobileTabBar(overrides = {}) {
  const violations = [];

  const layoutSource = overrides.layoutSource ?? readFileSync(tabLayoutPath, "utf8");
  const headerSource = overrides.headerSource ?? readFileSync(collectionHeaderPath, "utf8");
  const navigationLocaleSource =
    overrides.navigationLocaleSource ?? readFileSync(navigationLocalePath, "utf8");
  const collectionLocaleSource =
    overrides.collectionLocaleSource ?? readFileSync(collectionLocalePath, "utf8");

  if (!layoutSource.includes("NativeTabs")) {
    violations.push(
      `${tabLayoutPath}: must render NativeTabs (native system Liquid Glass tab bar)`,
    );
  }

  if (layoutSource.includes("FloatingTabBar")) {
    violations.push(
      `${tabLayoutPath}: custom FloatingTabBar was replaced by NativeTabs — do not reintroduce it`,
    );
  }

  const names = tabTriggerNames(layoutSource);
  if (names.join(",") !== EXPECTED_TAB_ORDER.join(",")) {
    violations.push(
      `${tabLayoutPath}: expected five tabs in order ${EXPECTED_TAB_ORDER.join(", ")} (found: ${names.join(", ") || "none"})`,
    );
  }

  if (names[2] !== "collection") {
    violations.push(`${tabLayoutPath}: Samling (collection) must be the center tab`);
  }

  const tabsBlock = /\btabs:\s*\{([^{}]*)\}/.exec(navigationLocaleSource)?.[1] ?? "";
  for (const [name, label] of Object.entries(EXPECTED_LABELS)) {
    const block = triggerBlock(layoutSource, name);
    const used = new RegExp(`>\\s*\\{copy\\.navigation\\.tabs\\.${name}\\}\\s*<`);
    if (!used.test(block)) {
      violations.push(
        `${tabLayoutPath}: tab "${name}" must be labelled {copy.navigation.tabs.${name}}`,
      );
    }
    // Icons only: the label stays (VoiceOver, large-content viewer) but is hidden.
    if (!/<NativeTabs\.Trigger\.Label\s+hidden[\s>]/.test(block)) {
      violations.push(
        `${tabLayoutPath}: tab "${name}" label must be hidden with the Label \`hidden\` prop`,
      );
    }
    const icon = new RegExp(
      `<NativeTabs\\.Trigger\\.Icon\\s+renderingMode="template"\\s+src=\\{tabBarIcons\\.${name}\\}`,
    );
    if (!icon.test(block)) {
      violations.push(
        `${tabLayoutPath}: tab "${name}" must use its template icon {tabBarIcons.${name}}`,
      );
    }
    if (!tabsBlock.includes(`${name}: "${label}",`)) {
      violations.push(`${navigationLocalePath}: missing Danish tab label "${label}"`);
    }
  }

  if (names.includes("add") || names.includes("capture")) {
    violations.push(
      `${tabLayoutPath}: capture must not be a tab — it is the Samling header action`,
    );
  }

  if (
    !headerSource.includes("label: copy.collection.header.add") ||
    !headerSource.includes('icon: "add"') ||
    !/\bheader:\s*\{[^{}]*\badd: "Tilføj trøje",/.test(collectionLocaleSource)
  ) {
    violations.push(
      `${collectionHeaderPath}: capture must be the Samling header button named "Tilføj trøje" with the add icon`,
    );
  }

  return violations;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const violations = checkMobileTabBar();

  if (violations.length > 0) {
    console.error("Mobile tab bar ratchet failed:\n");
    for (const v of violations) console.error(`  - ${v}`);
    process.exit(1);
  }

  console.log("Mobile tab bar check passed.");
}
