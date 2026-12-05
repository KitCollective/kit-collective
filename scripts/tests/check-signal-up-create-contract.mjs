#!/usr/bin/env node
/**
 * KIT-88: leftovers must be filed for triage, never as work that can start.
 * Since ADR-0079 a leftover is a file under `.scratch/triage/issues/` with
 * `Status: triage`, never `ready` or `draft`. Independent oracle:
 * docs/agents/signal-up.md and ADR-0079 (earlier: ADR-0024).
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const CREATE_CONTRACT_PATHS = {
  signalUpSkill: ".cursor/skills/signal-up/SKILL.md",
  signalUpRules: ".cursor/skills/signal-up/references/rules.md",
  signalUpYaml: ".cursor/skills/signal-up/agents/openai.yaml",
  scopeRule: ".cursor/rules/scope-signal-up.mdc",
  askMe: ".cursor/skills/ask-me/SKILL.md",
  signalUpDocs: "docs/agents/signal-up.md",
  proposalDocs: "docs/agents/qualified-proposals.md",
  issueTracker: "docs/agents/issue-tracker.md",
  harnessDocs: ".cursor/skills/bootstrap-linear/scripts/generate-harness-docs.mjs",
  agentsMd: "AGENTS.md",
  contextMd: "CONTEXT.md",
  readme: "README.md",
  workflow: "WORKFLOW.md",
  orchestration: ".cursor/rules/orchestration.mdc",
  ciWorkflow: ".github/workflows/ci.yml",
};

export const TRIAGE_DIR = ".scratch/triage/issues";

/** Phrases that mean new leftovers are filed into Backlog / dispatch.state. */
export const BACKLOG_CREATE_PATTERNS = [
  [/new Linear Backlog issue/i, "creates a Linear Backlog issue"],
  [/new `Backlog` issue/, "creates a `Backlog` issue"],
  [/new `dispatch\.state` issue/, "creates a `dispatch.state` issue"],
  [/status `dispatch\.state`/, "create status is `dispatch.state`"],
  [/status `Backlog`/, "create status is `Backlog`"],
  [/Status = `dispatch\.state`/, "create Status = `dispatch.state`"],
  [/filed as a new `Backlog` issue/, "filed as a new `Backlog` issue"],
  [/filed as a new `\$\{dispatch\}` issue/, "generator files signal-up into dispatch.state"],
  [/new Linear issue, `Backlog`/, "AGENTS files into Backlog"],
  [/new Linear issue, `\$\{dispatch\}`/, "generator interpolates dispatch.state as create status"],
  [/New issue in the dispatch state/, "issue-tracker files into the dispatch state"],
  [/File out-of-scope work as a new Backlog issue/, "signal-up yaml files into Backlog"],
  [
    /(?:file[sd]?|create[sd]?)\b[^.\n]*\b(?:as|with) `?Status: (?:ready|draft)/i,
    "files a leftover as `ready` or `draft`",
  ],
  [/new [^.\n]*(?:file|ticket)[^.\n]*`Status: (?:ready|draft)`/i, "creates a startable leftover"],
];

/** Leftover-create files only — `/to-tickets` may still use dispatch.state. */
const LEFTOVER_CREATE_PATHS = new Set([
  CREATE_CONTRACT_PATHS.signalUpSkill,
  CREATE_CONTRACT_PATHS.signalUpRules,
  CREATE_CONTRACT_PATHS.signalUpYaml,
  CREATE_CONTRACT_PATHS.scopeRule,
  CREATE_CONTRACT_PATHS.askMe,
  CREATE_CONTRACT_PATHS.signalUpDocs,
  CREATE_CONTRACT_PATHS.proposalDocs,
  CREATE_CONTRACT_PATHS.harnessDocs,
  CREATE_CONTRACT_PATHS.agentsMd,
  CREATE_CONTRACT_PATHS.contextMd,
]);

const TRIAGE_CREATE_NEEDLES = [
  [CREATE_CONTRACT_PATHS.signalUpSkill, "Triage"],
  [CREATE_CONTRACT_PATHS.signalUpRules, "status `Triage`"],
  [CREATE_CONTRACT_PATHS.signalUpYaml, "Triage"],
  [CREATE_CONTRACT_PATHS.scopeRule, "Triage"],
  [CREATE_CONTRACT_PATHS.askMe, "Triage"],
  [CREATE_CONTRACT_PATHS.signalUpDocs, "Triage"],
  [CREATE_CONTRACT_PATHS.proposalDocs, "Triage"],
  [CREATE_CONTRACT_PATHS.issueTracker, "Triage"],
  [CREATE_CONTRACT_PATHS.harnessDocs, "**Triage**"],
  [CREATE_CONTRACT_PATHS.agentsMd, "**Triage**"],
];

/** Every live place that tells an agent how to file a leftover names the status. */
const STATUS_NEEDLE_PATHS = [
  CREATE_CONTRACT_PATHS.signalUpSkill,
  CREATE_CONTRACT_PATHS.signalUpRules,
  CREATE_CONTRACT_PATHS.signalUpYaml,
  CREATE_CONTRACT_PATHS.scopeRule,
  CREATE_CONTRACT_PATHS.askMe,
  CREATE_CONTRACT_PATHS.signalUpDocs,
  CREATE_CONTRACT_PATHS.proposalDocs,
  CREATE_CONTRACT_PATHS.issueTracker,
  CREATE_CONTRACT_PATHS.agentsMd,
];

/** Create contracts that must list `ready` and `draft` as forbidden, and require neither. */
const CREATE_CONTRACT_DOCS = [
  CREATE_CONTRACT_PATHS.signalUpDocs,
  CREATE_CONTRACT_PATHS.proposalDocs,
];

const SIGNAL_UP_ONLY_PATHS = [CREATE_CONTRACT_PATHS.scopeRule, CREATE_CONTRACT_PATHS.askMe];

/**
 * @param {Record<string, string>} files
 * @returns {string[]}
 */
export function leftoverCreateViolations(files) {
  const violations = [];

  for (const path of LEFTOVER_CREATE_PATHS) {
    const source = files[path];
    if (typeof source !== "string") {
      continue;
    }
    for (const [pattern, label] of BACKLOG_CREATE_PATTERNS) {
      if (pattern.test(source)) {
        violations.push(`${path}: ${label}`);
      }
    }
  }

  const issueTracker = files[CREATE_CONTRACT_PATHS.issueTracker];
  if (typeof issueTracker === "string") {
    const cell = issueTracker.match(/\|\s*`\/signal-up`\s*\|([^|]+)\|/);
    const target = cell ? cell[1] : issueTracker;
    if (!/Triage/.test(target)) {
      violations.push(
        `${CREATE_CONTRACT_PATHS.issueTracker}: /signal-up create contract missing Triage`,
      );
    }
    if (/dispatch state|in Backlog|into Backlog|Status: (?:ready|draft)/.test(target)) {
      violations.push(
        `${CREATE_CONTRACT_PATHS.issueTracker}: /signal-up files into Backlog/dispatch`,
      );
    }
  }

  for (const [path, needle] of TRIAGE_CREATE_NEEDLES) {
    const source = files[path];
    if (typeof source !== "string") {
      continue;
    }
    if (!source.includes(needle)) {
      violations.push(`${path}: missing create-status needle ${needle}`);
    }
  }

  for (const path of STATUS_NEEDLE_PATHS) {
    const source = files[path];
    if (typeof source === "string" && !/Status: triage/.test(source)) {
      violations.push(`${path}: missing leftover status \`Status: triage\``);
    }
  }

  for (const path of CREATE_CONTRACT_DOCS) {
    const source = files[path];
    if (typeof source !== "string") {
      continue;
    }
    const required = source.match(
      /\*\*Required\*\*([\s\S]*?)\*\*(?:Allowed optional|Forbidden)\*\*/,
    );
    const forbidden = source.match(/\*\*Forbidden\*\*([\s\S]*?)(?:\n## |$)/);
    if (!required || !/Status: triage/.test(required[1])) {
      violations.push(`${path}: create contract does not require \`Status: triage\``);
    }
    if (required && /Status: (?:ready|draft)/.test(required[1])) {
      violations.push(`${path}: create contract requires a startable status`);
    }
    if (!forbidden || !/Status: ready/.test(forbidden[1]) || !/Status: draft/.test(forbidden[1])) {
      violations.push(`${path}: create contract does not forbid \`ready\` and \`draft\``);
    }
  }

  for (const [path, source] of Object.entries(files)) {
    if (!path.startsWith(`${TRIAGE_DIR}/`)) {
      continue;
    }
    const status = source.match(/^Status:[ \t]*(.*)$/m)?.[1].trim();
    if (status !== "triage" && status !== "canceled") {
      violations.push(
        `${path}: a leftover must be \`triage\` or \`canceled\`, not ${status ?? "unset"}`,
      );
    }
  }

  for (const path of SIGNAL_UP_ONLY_PATHS) {
    const source = files[path];
    if (typeof source !== "string") {
      continue;
    }
    if (/`signal-up` \+ `needs-triage`/.test(source)) {
      violations.push(`${path}: pairs signal-up with needs-triage`);
    }
  }

  const readme = files[CREATE_CONTRACT_PATHS.readme];
  if (typeof readme === "string") {
    if (/Cursor Cloud Agents execute/.test(readme)) {
      violations.push("README.md: treats Cursor Cloud Agents as execute/dispatch");
    }
    if (!/Nothing dispatches by itself/.test(readme)) {
      violations.push("README.md: missing nothing-dispatches-by-itself");
    }
    if (!readme.includes("Status: triage")) {
      violations.push("README.md: missing leftover status");
    }
  }

  const workflow = files[CREATE_CONTRACT_PATHS.workflow];
  if (typeof workflow === "string") {
    if (!/Never start a ticket with `Status: triage` or `draft`/.test(workflow)) {
      violations.push("WORKFLOW.md: missing never-start-Triage");
    }
    if (!/Never set a `triage` or `draft` ticket to `ready`/.test(workflow)) {
      violations.push("WORKFLOW.md: missing never-promote leftovers");
    }
  }

  const orchestration = files[CREATE_CONTRACT_PATHS.orchestration];
  if (typeof orchestration === "string") {
    if (!/never claims Triage/i.test(orchestration)) {
      violations.push("orchestration.mdc: missing planner never claims Triage");
    }
    if (!/`signal-up`/.test(orchestration)) {
      violations.push("orchestration.mdc: missing signal-up");
    }
  }

  const ci = files[CREATE_CONTRACT_PATHS.ciWorkflow];
  if (typeof ci === "string") {
    if (!ci.includes("scripts/tests/check-signal-up-create-contract")) {
      violations.push("ci.yml: test job missing check-signal-up-create-contract");
    }
  }

  return violations;
}

/**
 * @param {string} root
 * @returns {Record<string, string>}
 */
export function readCreateContractFiles(root = ".") {
  /** @type {Record<string, string>} */
  const files = {};
  for (const path of Object.values(CREATE_CONTRACT_PATHS)) {
    files[path] = readFileSync(join(root, path), "utf8");
  }
  if (existsSync(join(root, TRIAGE_DIR))) {
    for (const name of readdirSync(join(root, TRIAGE_DIR))) {
      if (name.endsWith(".md")) {
        files[`${TRIAGE_DIR}/${name}`] = readFileSync(join(root, TRIAGE_DIR, name), "utf8");
      }
    }
  }
  return files;
}

function isCli() {
  const entry = process.argv[1];
  if (!entry) {
    return false;
  }
  return resolve(entry) === fileURLToPath(import.meta.url);
}

if (isCli()) {
  const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
  const violations = leftoverCreateViolations(readCreateContractFiles(root));
  if (violations.length > 0) {
    console.error(
      "check-signal-up-create-contract: leftovers must be filed for triage, never as startable work:",
    );
    for (const item of violations) {
      console.error(`  - ${item}`);
    }
    process.exit(1);
  }
}
