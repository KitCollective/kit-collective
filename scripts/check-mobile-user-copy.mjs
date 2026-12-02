#!/usr/bin/env node
/**
 * Ratchet (docs/adr/0072): user-facing text of the Expo app lives in apps/mobile/src/locales.
 * A string a collector can read, written anywhere else under apps/mobile/app or src, fails.
 * Text that was there before the rule is listed per file in the baseline, which may only shrink.
 *
 * Usage:
 *   node scripts/check-mobile-user-copy.mjs                    check (CI)
 *   node scripts/check-mobile-user-copy.mjs --list [prefix..]  print every literal found
 *   node scripts/check-mobile-user-copy.mjs --prune            drop baseline entries that are gone
 */
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import ts from "typescript";

export const baselineFile = "scripts/mobile-copy-baseline.json";
const mobileRoot = "apps/mobile";
/** The locale folder holds the text. `testing` holds test evidence helpers, not screens. */
const exemptPrefixes = ["apps/mobile/src/locales/", "apps/mobile/src/testing/"];

/** Attributes and property names whose value a collector reads or hears. */
const uiName =
  /^(accessibility(Label|Hint)|title|label|placeholder|message|body|headline|subtitle|helper|caption|sentence|text|header|headerTitle)$|[a-z](Label|Title|Message|Hint|Text|Body|Placeholder|Helper|Caption)$/;
/** Names whose value is never text on screen. */
const technicalName =
  /^(testID|nativeID|key|name|iconName|style|accessibilityRole|mode|variant|type|kind|code|Authorization)$|TestID$/;
/** Capitalised strings that are protocol or platform words. */
const technicalWords = new Set([
  "Accept",
  "Authorization",
  "Backspace",
  "Bearer",
  "Content-Type",
  "Enter",
  "Escape",
  "System",
]);
const sql =
  /^\s*(SELECT|INSERT|UPDATE|DELETE|CREATE|ALTER|DROP|PRAGMA|BEGIN|COMMIT|ROLLBACK)\b[\s\S]*\s/;
const danishWords = new Set(
  (
    "af alle andet annuller bagside besked beskeder billede billeder bud din dine dit du efter " +
    "eller forkert forside fortsæt fra gem gemme gemt hente igen ikke ingen kamp kan klub kode " +
    "kunne luk med ny nyt og rediger samler samlere samling skal slet som spiller tilbage til " +
    "uden ved vi"
  ).split(" "),
);

function isDanish(text) {
  if (/[æøåÆØÅ]/.test(text)) return true;
  return (text.toLowerCase().match(/\p{L}+/gu) ?? []).some((word) => danishWords.has(word));
}

/** Identifiers, keys, paths, urls, mime types and the like: one token with no prose in it. */
function isToken(text) {
  if (/\s/.test(text) || /[æøåÆØÅ]/.test(text)) return false;
  if (/^[a-z][a-z0-9]*$/.test(text)) return !danishWords.has(text);
  if (/^[A-Z0-9_]+$/.test(text))
    return /[_0-9]/.test(text) || /^(GET|POST|PUT|PATCH|DELETE)$/.test(text);
  return /[_./\\:@#=?&-]|[a-z][A-Z]|[A-Za-z]\d/.test(text) && !/[.!?…]$/.test(text);
}

function literalText(node) {
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return node.text;
  if (ts.isTemplateExpression(node)) {
    return node.head.text + node.templateSpans.map((span) => `{}${span.literal.text}`).join("");
  }
  if (ts.isJsxText(node)) return node.text.replace(/\s+/g, " ").trim();
  return null;
}

/** Strings the language itself needs: module paths, types, keys and comparisons. */
function isStructural(node) {
  const parent = node.parent;
  if (
    ts.isImportDeclaration(parent) ||
    ts.isExportDeclaration(parent) ||
    ts.isExternalModuleReference(parent) ||
    ts.isModuleDeclaration(parent) ||
    ts.isLiteralTypeNode(parent) ||
    ts.isCaseClause(parent)
  ) {
    return true;
  }
  if ((ts.isPropertyAssignment(parent) || ts.isPropertySignature(parent)) && parent.name === node) {
    return true;
  }
  if (ts.isElementAccessExpression(parent) && parent.argumentExpression === node) return true;
  if (ts.isBinaryExpression(parent)) {
    const operator = parent.operatorToken.kind;
    return (
      operator === ts.SyntaxKind.EqualsEqualsEqualsToken ||
      operator === ts.SyntaxKind.ExclamationEqualsEqualsToken ||
      operator === ts.SyntaxKind.InKeyword
    );
  }
  return false;
}

/** What the value of this string is used as, looking out through ternaries and fallbacks. */
function positionOf(node) {
  let current = node;
  while (current.parent) {
    const parent = current.parent;
    if (ts.isJsxAttribute(parent)) return nameKind(parent.name.getText());
    if (ts.isPropertyAssignment(parent)) return nameKind(parent.name.getText());
    const passesValue =
      ts.isJsxExpression(parent) ||
      ts.isParenthesizedExpression(parent) ||
      ts.isAsExpression(parent) ||
      (ts.isConditionalExpression(parent) && parent.condition !== current) ||
      ts.isBinaryExpression(parent) ||
      ts.isTemplateSpan(parent) ||
      ts.isTemplateExpression(parent);
    if (!passesValue) break;
    current = parent;
  }
  return "other";
}

function nameKind(name) {
  if (technicalName.test(name)) return "technical";
  return uiName.test(name) ? "ui" : "other";
}

/** Developer output: logs and English error messages. */
function isDeveloperText(node) {
  const parent = node.parent;
  if (ts.isNewExpression(parent)) return /Error$/.test(parent.expression.getText());
  if (ts.isCallExpression(parent)) return /^console\./.test(parent.expression.getText());
  return false;
}

function isUserText(node, text) {
  const words = text.replaceAll("{}", " ").trim();
  if (!/\p{L}/u.test(words)) return false;
  if (ts.isJsxText(node)) return true;
  if (isStructural(node) || sql.test(words) || technicalWords.has(words)) return false;

  const position = positionOf(node);
  if (position === "technical") return false;
  if (isToken(text.replaceAll("{}", ""))) return false;
  if (isDanish(words)) return true;
  if (isDeveloperText(node)) return false;
  if (position === "ui") return true;
  return /^\p{Lu}\p{Ll}+($|[\s,.!?…:])/u.test(words);
}

/** @returns {{ line: number, text: string }[]} */
export function findUserLiterals(relPath, source) {
  const file = ts.createSourceFile(
    relPath,
    source,
    ts.ScriptTarget.Latest,
    true,
    relPath.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );
  const found = [];
  const visit = (node) => {
    const text = literalText(node);
    if (text && isUserText(node, text)) {
      const { line } = file.getLineAndCharacterOfPosition(node.getStart());
      found.push({ line: line + 1, text });
    }
    ts.forEachChild(node, visit);
  };
  visit(file);
  return found;
}

function isScanned(relPath) {
  if (!/^apps\/mobile\/(app|src)\//.test(relPath)) return false;
  if (!/\.(ts|tsx)$/.test(relPath) || /\.(test|spec)\.(ts|tsx)$/.test(relPath)) return false;
  return !exemptPrefixes.some((prefix) => relPath.startsWith(prefix));
}

function countOf(list) {
  const counts = new Map();
  for (const item of list) counts.set(item, (counts.get(item) ?? 0) + 1);
  return counts;
}

/**
 * @param {Map<string, string>} fileSources
 * @param {Record<string, string[]>} baseline literals still allowed per file
 * @param {Record<string, string[]> | null} previous the baseline on the base branch, if known
 */
export function findUserCopyViolations(fileSources, baseline, previous = null) {
  const violations = [];
  const found = new Map();

  for (const [rel, source] of fileSources) {
    if (!isScanned(rel)) continue;
    const literals = findUserLiterals(rel, source);
    if (literals.length > 0) found.set(rel, literals);
  }

  for (const [rel, source] of fileSources) {
    if (!isScanned(rel)) continue;
    const labels = source.match(/\b[A-Z][A-Z_]*_LABELS_DA\b/);
    if (labels) {
      violations.push(
        `${rel}: ${labels[0]} is Danish only — read the name from copy.labels (src/locales)`,
      );
    }
  }

  for (const [rel, literals] of found) {
    const allowed = countOf(baseline[rel] ?? []);
    for (const { line, text } of literals) {
      const left = allowed.get(text) ?? 0;
      if (left === 0) {
        violations.push(`${rel}:${line}: user-facing text "${text}" — move it to src/locales`);
      } else {
        allowed.set(text, left - 1);
      }
    }
  }

  for (const [rel, texts] of Object.entries(baseline)) {
    const present = countOf((found.get(rel) ?? []).map((literal) => literal.text));
    for (const [text, allowed] of countOf(texts)) {
      if ((present.get(text) ?? 0) < allowed) {
        violations.push(
          `${rel}: "${text}" is no longer there — run node scripts/check-mobile-user-copy.mjs --prune`,
        );
      }
    }
  }

  if (previous) {
    for (const [rel, texts] of Object.entries(baseline)) {
      const before = countOf(previous[rel] ?? []);
      for (const [text, allowed] of countOf(texts)) {
        if (allowed > (before.get(text) ?? 0)) {
          violations.push(
            `${baselineFile}: ${rel} gained "${text}" — the baseline may only shrink`,
          );
        }
      }
    }
  }

  return violations;
}

/** The baseline limited to what is still in the code: it can lose entries, never gain them. */
export function pruneBaseline(fileSources, baseline) {
  const pruned = {};
  for (const rel of Object.keys(baseline).sort()) {
    const source = fileSources.get(rel);
    if (source === undefined || !isScanned(rel)) continue;
    const present = countOf(findUserLiterals(rel, source).map((literal) => literal.text));
    const kept = baseline[rel].filter((text) => {
      const left = present.get(text) ?? 0;
      present.set(text, left - 1);
      return left > 0;
    });
    if (kept.length > 0) pruned[rel] = kept;
  }
  return pruned;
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
  let mergeBase;
  try {
    mergeBase = git(["merge-base", baseRef, "HEAD"]);
  } catch {
    if (process.env.BASE_REF !== undefined) {
      throw new Error(`check-mobile-user-copy: BASE_REF ${baseRef} cannot be resolved.`);
    }
    return null;
  }
  try {
    return JSON.parse(git(["show", `${mergeBase}:${baselineFile}`]));
  } catch {
    return null;
  }
}

function writeBaseline(baseline) {
  writeFileSync(baselineFile, `${JSON.stringify(baseline, null, 2)}\n`);
}

function main(argv) {
  const sources = loadFileSources();

  if (argv[0] === "--list") {
    const prefixes = argv.slice(1);
    for (const [rel, source] of [...sources].sort()) {
      if (prefixes.length > 0 && !prefixes.some((prefix) => rel.startsWith(prefix))) continue;
      for (const { line, text } of findUserLiterals(rel, source)) {
        console.log(`${rel}:${line}: ${JSON.stringify(text)}`);
      }
    }
    return;
  }

  const baseline = existsSync(baselineFile) ? JSON.parse(readFileSync(baselineFile, "utf8")) : {};

  if (argv[0] === "--prune") {
    writeBaseline(pruneBaseline(sources, baseline));
    return;
  }

  const violations = findUserCopyViolations(sources, baseline, baseBranchBaseline());
  if (violations.length > 0) {
    console.error("Mobile user-copy ratchet failed:\n");
    for (const violation of violations) console.error(`  - ${violation}`);
    process.exit(1);
  }
  console.log("Mobile user-copy check passed.");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2));
}
