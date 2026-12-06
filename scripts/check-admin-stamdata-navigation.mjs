#!/usr/bin/env node
/**
 * Ratchet (KIT-39): fail CI when admin Master Data row navigation or drill routes
 * do not cover every entity type the list API can emit, or when Data table pages
 * drop the table header on loading/empty instead of replacing only the body.
 */
import { readdirSync, readFileSync } from "node:fs";

const violations = [];

const catalogSource = readFileSync("packages/api-contract/src/admin/catalog.ts", "utf8");
const masterDataSource = readFileSync("apps/admin/src/pages/MasterDataPage.tsx", "utf8");
// Admin's routes live in AdminRoutes.tsx since the Admin 2.0 shell (ticket 41).
const appSource = readFileSync("apps/admin/src/AdminRoutes.tsx", "utf8");

// Since ticket 47 a row opens through recordPath, one case per list type.
const openRowStart = masterDataSource.indexOf("function recordPath");
const openRowEnd = masterDataSource.indexOf("\n}\n", openRowStart);
if (openRowStart === -1 || openRowEnd === -1) {
  violations.push("apps/admin/src/pages/MasterDataPage.tsx: function recordPath not found");
} else {
  const openRowBody = masterDataSource.slice(openRowStart, openRowEnd);

  const entityTypesMatch = catalogSource.match(
    /ADMIN_CATALOG_LIST_ENTITY_TYPES\s*=\s*\[([\s\S]*?)\]\s*as const/,
  );
  if (!entityTypesMatch) {
    violations.push(
      "packages/api-contract/src/admin/catalog.ts: ADMIN_CATALOG_LIST_ENTITY_TYPES not found",
    );
  } else {
    const entityTypes = [...entityTypesMatch[1].matchAll(/"([^"]+)"/g)].map((match) => match[1]);

    for (const entityType of entityTypes) {
      const navigates = new RegExp(`case "${entityType}":\\s*return \`/stamdata/`).test(
        openRowBody,
      );
      if (!navigates) {
        violations.push(
          `apps/admin/src/pages/MasterDataPage.tsx: recordPath has no /stamdata/ page for "${entityType}"`,
        );
      }
    }
  }
}

const requiredRoutes = [
  { pattern: "/stamdata/clubs/:clubId", label: "club drill" },
  { pattern: "/stamdata/leagues/:leagueId", label: "league drill" },
  { pattern: "/stamdata/players/:playerId", label: "player drill" },
  { pattern: "/stamdata/seasons/:seasonId", label: "season drill" },
  { pattern: "/stamdata/kits/:kitId", label: "kit drill" },
  { pattern: "/stamdata/club-seasons/:clubId/:seasonId", label: "club-season drill" },
];

for (const route of requiredRoutes) {
  if (!appSource.includes(route.pattern)) {
    violations.push(
      `apps/admin/src/AdminRoutes.tsx: missing ${route.label} route (${route.pattern})`,
    );
  }
}

// Every Admin page and component, not a hand-picked list: the old User Data page is gone (ticket 53)
// and any hand-rolled table that remains keeps its header through loading and empty.
const dataTablePages = ["apps/admin/src/pages", "apps/admin/src/components"].flatMap((folder) =>
  readdirSync(folder)
    .filter((name) => name.endsWith(".tsx") && !name.includes(".test."))
    .map((name) => `${folder}/${name}`),
);

for (const pagePath of dataTablePages) {
  const pageSource = readFileSync(pagePath, "utf8");
  // A page on the shared DataTable component (ticket 47) gets the header and states from it.
  if (!pageSource.includes('className="data-table"')) {
    continue;
  }

  const dropsHeaderOnLoading = /\{loading\s*\?\s*\(\s*<div className="empty-state"/.test(
    pageSource,
  );
  if (dropsHeaderOnLoading) {
    violations.push(
      `${pagePath}: loading state replaces the whole Data table — keep <thead> and replace only <tbody>`,
    );
  }

  const dropsHeaderOnEmpty =
    /\)\s*:\s*!rows\s*\|\|\s*rows\.rows\.length\s*===\s*0\s*\?\s*\(\s*<div className="empty-state"/.test(
      pageSource,
    );
  if (dropsHeaderOnEmpty) {
    violations.push(
      `${pagePath}: empty state replaces the whole Data table — keep <thead> and replace only <tbody>`,
    );
  }

  if (!pageSource.includes("<thead>")) {
    violations.push(`${pagePath}: Data table page must render <thead>`);
  }

  if (pageSource.includes("loading") && !pageSource.includes("data-table-empty")) {
    violations.push(
      `${pagePath}: loading/empty states must use data-table-empty inside <tbody>, not a page-level empty-state`,
    );
  }
}

if (violations.length > 0) {
  console.error("Admin stamdata navigation ratchet failed:\n");
  for (const violation of violations) {
    console.error(`  - ${violation}`);
  }
  process.exit(1);
}

console.log("Admin stamdata navigation check passed.");
