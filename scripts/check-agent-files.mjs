#!/usr/bin/env node
/**
 * Holds the skill and specialist formats (docs/agents/skill-format.md, specialist-format.md) and
 * writing rules W11 and W12. Only files already in the new format are checked: a skill whose
 * SKILL.md has a `Kind:` line, and a specialist file with a `## Profile` heading.
 * Usage: node scripts/check-agent-files.mjs
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export const SKILL_MAX_LINES = 80;
export const SPECIALIST_MAX_LINES = 120;

const HEADER = ["Kind:", "Starts:", "Reads:", "You own:"];
const SECTIONS_BY_KIND = {
  Procedure: ["## Steps", "## Done when", "## Needs a yes", "## Reply", "## Tests"],
  Setup: ["## Steps", "## Done when", "## Reply", "## Tests"],
  Principle: [],
};
const SPECIALIST_SECTIONS = [
  "## Profile",
  "## Phases",
  "## Skills",
  "## Rules",
  "## Hand-over",
  "## Never",
  "## Never changes itself",
];
const FRONTMATTER_KEYS = ["name:", "description:", "model:", "tools:"];

const lines = (text) => text.replace(/\r\n/g, "\n").replace(/\n$/, "").split("\n");
const hasLine = (all, start) => all.some((line) => line.startsWith(start));
const hasHeading = (all, heading) => all.some((line) => line.trim() === heading);

/** Problems shared by every checked file. */
function common(text) {
  const problems = [];
  if (text.includes("\u2014")) {
    problems.push("contains an em dash (W12)");
  }
  return problems;
}

/** @returns {string[] | null} null when the file is not in the new format */
export function checkSkill(text) {
  const all = lines(text);
  const kindLine = all.find((line) => line.startsWith("Kind:"));
  if (!kindLine) {
    return null;
  }
  const problems = common(text);
  if (all.length > SKILL_MAX_LINES) {
    problems.push(`has ${all.length} lines, at most ${SKILL_MAX_LINES} (W11)`);
  }
  for (const start of HEADER) {
    if (!hasLine(all, start)) {
      problems.push(`lacks the header line "${start}"`);
    }
  }
  const kind = kindLine.slice("Kind:".length).trim();
  const sections = SECTIONS_BY_KIND[kind];
  if (!sections) {
    problems.push(`has Kind "${kind}", expected Procedure, Setup or Principle`);
    return problems;
  }
  for (const heading of sections) {
    if (!hasHeading(all, heading)) {
      problems.push(`lacks "${heading}"`);
    }
  }
  if (all.some((line) => line.startsWith("disable-model-invocation: true")) === false) {
    const description = all.find((line) => line.startsWith("description:")) ?? "";
    if (!/Use when /.test(description) || !/Not for /.test(description)) {
      problems.push('a model-started description needs "Use when" and "Not for" (W5)');
    }
  }
  return problems;
}

/** @returns {string[] | null} null when the file is not in the new format */
export function checkSpecialist(text) {
  const all = lines(text);
  if (!hasHeading(all, "## Profile")) {
    return null;
  }
  const problems = common(text);
  if (all.length > SPECIALIST_MAX_LINES) {
    problems.push(`has ${all.length} lines, at most ${SPECIALIST_MAX_LINES} (W11)`);
  }
  for (const key of FRONTMATTER_KEYS) {
    if (!hasLine(all, key)) {
      problems.push(`lacks the frontmatter key "${key}"`);
    }
  }
  for (const heading of SPECIALIST_SECTIONS) {
    if (!hasHeading(all, heading)) {
      problems.push(`lacks "${heading}"`);
    }
  }
  return problems;
}

/** @returns {{ file: string, problems: string[] }[]} */
export function checkRepo(root) {
  const results = [];
  const skillsDir = join(root, ".agents/skills");
  for (const name of readdirSync(skillsDir).sort()) {
    const file = join(skillsDir, name, "SKILL.md");
    if (existsSync(file)) {
      const problems = checkSkill(readFileSync(file, "utf8"));
      if (problems) {
        results.push({ file: `.agents/skills/${name}/SKILL.md`, problems });
      }
    }
  }
  const agentsDir = join(root, ".agents/specialists");
  for (const name of readdirSync(agentsDir)
    .filter((n) => n.endsWith(".md"))
    .sort()) {
    const problems = checkSpecialist(readFileSync(join(agentsDir, name), "utf8"));
    if (problems) {
      results.push({ file: `.agents/specialists/${name}`, problems });
    }
  }
  return results;
}

function main() {
  const root = join(dirname(fileURLToPath(import.meta.url)), "..");
  const results = checkRepo(root);
  const failing = results.filter((r) => r.problems.length > 0);
  for (const { file, problems } of failing) {
    for (const problem of problems) {
      console.error(`${file}: ${problem}`);
    }
  }
  if (failing.length > 0) {
    process.exit(1);
  }
  console.log(`check-agent-files: ${results.length} files in the new format, all hold.`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  main();
}
