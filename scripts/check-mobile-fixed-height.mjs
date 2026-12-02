#!/usr/bin/env node
/**
 * Ratchet (Trøjerummet 7 → Large text, rule 2): height is a minimum, never a fixed value.
 * A style object in the Expo app that sets `height` (not `minHeight`, `maxHeight` or `lineHeight`)
 * fails unless the file is listed in the baseline with at least that many.
 *
 * It cannot tell a box that holds text from one that holds only an icon, a picture or a hairline:
 * that depends on what the component renders inside. So it does not guess. Every fixed height that
 * stood in the app when the rule was decided is counted per file in the baseline (most are icon
 * boxes, avatars, crests, photos, rails and switches; a few are image sizes or theme tokens that
 * only look like styles). The baseline is not a verdict that each one is right: a few in the capture
 * flow (tab and header rows) may hold text and are follow-up work. A new fixed height fails the
 * check; the author uses `minHeight`. The baseline may only shrink.
 *
 * Usage:
 *   node scripts/check-mobile-fixed-height.mjs           check (CI)
 *   node scripts/check-mobile-fixed-height.mjs --write   rewrite the baseline to what the code has
 */
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import ts from "typescript";

export const baselineFile = "scripts/mobile-fixed-height-baseline.json";
const mobileRoot = "apps/mobile";

function isScanned(relPath) {
  if (!/^apps\/mobile\/(app|src)\//.test(relPath)) return false;
  return /\.(ts|tsx)$/.test(relPath) && !/\.(test|spec)\.(ts|tsx)$/.test(relPath);
}

/** The line numbers of every `height:` a style object sets. */
export function findFixedHeights(relPath, source) {
  const file = ts.createSourceFile(
    relPath,
    source,
    ts.ScriptTarget.Latest,
    true,
    relPath.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );
  const lines = [];
  const visit = (node) => {
    if (ts.isPropertyAssignment(node) || ts.isShorthandPropertyAssignment(node)) {
      const name = node.name;
      const text = ts.isIdentifier(name) || ts.isStringLiteral(name) ? name.text : null;
      // A shadow's offset is {width, height} in points, not a layout height.
      const inShadowOffset =
        ts.isObjectLiteralExpression(node.parent) &&
        ts.isPropertyAssignment(node.parent.parent) &&
        node.parent.parent.name.getText() === "shadowOffset";
      if (text === "height" && !inShadowOffset) {
        lines.push(file.getLineAndCharacterOfPosition(node.getStart()).line + 1);
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(file);
  return lines;
}

/**
 * @param {Map<string, string>} fileSources path to source
 * @param {Record<string, number>} baseline fixed heights still allowed per file
 * @param {Record<string, number> | null} previous the baseline on the base branch, if known
 */
export function findFixedHeightViolations(fileSources, baseline, previous = null) {
  const violations = [];
  for (const [rel, allowed] of Object.entries(baseline)) {
    if (previous && allowed > (previous[rel] ?? 0)) {
      violations.push(
        `${baselineFile}: ${rel} gained fixed heights — the baseline may only shrink`,
      );
    }
  }
  for (const [rel, source] of [...fileSources].sort()) {
    if (!isScanned(rel)) continue;
    const lines = findFixedHeights(rel, source);
    const allowed = baseline[rel] ?? 0;
    if (lines.length > allowed) {
      violations.push(
        `${rel}:${lines[allowed]}: fixed height (${lines.length} found, ${allowed} allowed) — use minHeight so text can grow with Dynamic Type (docs/design-system.md → Large text, rule 2)`,
      );
    } else if (lines.length < allowed) {
      violations.push(
        `${baselineFile}: ${rel} allows ${allowed} but has ${lines.length} — lower it (run with --write)`,
      );
    }
  }
  for (const rel of Object.keys(baseline)) {
    if (!fileSources.has(rel)) {
      violations.push(`${baselineFile}: ${rel} is gone — remove it (run with --write)`);
    }
  }
  return violations;
}

export function currentBaseline(fileSources) {
  const counts = {};
  for (const [rel, source] of [...fileSources].sort()) {
    if (!isScanned(rel)) continue;
    const found = findFixedHeights(rel, source).length;
    if (found > 0) counts[rel] = found;
  }
  return counts;
}

function loadFileSources(dir = mobileRoot, sources = new Map()) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name.startsWith(".")) continue;
    const path = join(dir, entry.name);
    if (entry.isDirectory()) loadFileSources(path, sources);
    else if (isScanned(path)) sources.set(path, readFileSync(path, "utf8"));
  }
  return sources;
}

/** The baseline where this branch left the base branch; null before the file existed. */
function baseBranchBaseline() {
  const baseRef = process.env.BASE_REF ?? "origin/development";
  const git = (args) => execFileSync("git", args, { encoding: "utf8", stdio: "pipe" }).trim();
  try {
    return JSON.parse(git(["show", `${git(["merge-base", baseRef, "HEAD"])}:${baselineFile}`]));
  } catch {
    return null;
  }
}

function main(argv) {
  const sources = loadFileSources();
  if (argv[0] === "--write") {
    writeFileSync(baselineFile, `${JSON.stringify(currentBaseline(sources), null, 2)}\n`);
    return;
  }
  const baseline = JSON.parse(readFileSync(baselineFile, "utf8"));
  const violations = findFixedHeightViolations(sources, baseline, baseBranchBaseline());
  if (violations.length > 0) {
    console.error("Mobile fixed-height ratchet failed:\n");
    for (const violation of violations) console.error(`  - ${violation}`);
    process.exit(1);
  }
  console.log("Mobile fixed-height check passed.");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2));
}
