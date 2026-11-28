#!/usr/bin/env node
/**
 * CI ratchet (KIT-75): the one required GitHub check, `test`, must wait for every job that runs
 * checks, and the `static` job must run the ratchet runner (which finds every ratchet and script
 * test by name), the signal-up create contract and the Optio plugin checks, none of them allowed
 * to fail quietly. Pi harness tests moved to github.com/KitCollective/kit-pi-harness (2026-09-01).
 */
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const CI_WORKFLOW_PATH = ".github/workflows/ci.yml";
export const PACKAGE_JSON_PATH = "package.json";

/** Jobs the required `test` gate aggregates; each must exist and be in its `needs`. */
export const GATED_JOBS = ["select", "static", "apps", "api", "image"];

/** What a `run` body of the `static` job must invoke, after `pnpm <script>` expansion. */
export const STATIC_RUN_NEEDLES = [
  "node scripts/run-ratchets.mjs --factory",
  "scripts/tests/check-signal-up-create-contract.mjs",
  "--filter @kit/bb-plugin-optio typecheck",
  "--filter @kit/bb-plugin-optio test",
];

/**
 * @param {string} workflowSource
 * @param {string} jobName
 * @returns {string}
 */
export function extractNamedJob(workflowSource, jobName) {
  const jobsMatch = workflowSource.match(/^jobs:\n([\s\S]*)$/m);
  if (!jobsMatch) {
    return "";
  }
  const jobsBody = jobsMatch[1];
  const jobHeader = `  ${jobName}:\n`;
  const start = jobsBody.indexOf(jobHeader);
  if (start === -1) {
    return "";
  }
  const after = jobsBody.slice(start + jobHeader.length);
  const nextJob = after.search(/\n {2}[A-Za-z0-9_-]+:/);
  return (nextJob === -1 ? after : after.slice(0, nextJob)).trimEnd();
}

/**
 * @param {string} packageSource
 * @returns {Record<string, string>}
 */
export function readScripts(packageSource) {
  try {
    const pkg = JSON.parse(packageSource);
    if (
      !pkg ||
      typeof pkg !== "object" ||
      typeof pkg.scripts !== "object" ||
      pkg.scripts === null
    ) {
      return {};
    }
    /** @type {Record<string, string>} */
    const scripts = {};
    for (const [name, body] of Object.entries(pkg.scripts)) {
      if (typeof body === "string") {
        scripts[name] = body;
      }
    }
    return scripts;
  } catch {
    return {};
  }
}

/**
 * Run bodies only — step titles must not satisfy factory needles.
 *
 * @param {string} step
 * @returns {string}
 */
export function stepRunSource(step) {
  const bodies = [];
  const lines = step.split("\n");
  let collectingBlock = false;
  /** @type {string[]} */
  let blockLines = [];

  const flushBlock = () => {
    if (collectingBlock) {
      bodies.push(blockLines.join("\n"));
      collectingBlock = false;
      blockLines = [];
    }
  };

  for (const line of lines) {
    const runMatch = line.match(/^\s*run:\s*(.*)$/);
    if (runMatch) {
      flushBlock();
      const rest = runMatch[1];
      if (rest === "|" || rest === ">" || rest === "|-" || rest === ">-") {
        collectingBlock = true;
        blockLines = [];
        continue;
      }
      bodies.push(rest);
      continue;
    }
    if (collectingBlock) {
      if (/^\s+(?:name|uses|env|if|continue-on-error|with|id|working-directory):/.test(line)) {
        flushBlock();
        continue;
      }
      if (line.trim() === "") {
        blockLines.push(line);
        continue;
      }
      if (/^\s+\S/.test(line)) {
        blockLines.push(line);
        continue;
      }
      flushBlock();
    }
  }
  flushBlock();
  return bodies.join("\n");
}

/**
 * @param {string} runSource
 * @param {Record<string, string>} scripts
 * @returns {string}
 */
export function expandPnpmScripts(runSource, scripts) {
  let expanded = runSource;
  for (const [name, body] of Object.entries(scripts)) {
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const pattern = new RegExp(`pnpm(?:\\s+run)?\\s+${escaped}\\b`);
    if (pattern.test(runSource)) {
      expanded += `\n${body}`;
    }
  }
  return expanded;
}

/**
 * @param {string} text
 * @returns {string[]}
 */
function splitSteps(text) {
  return text.split(/^\s+- (?:name|uses):/m);
}

/**
 * @param {string} workflowSource
 * @returns {boolean}
 */
export function pullsRequestIntoDevelopment(workflowSource) {
  const onMatch = workflowSource.match(/^on:\n([\s\S]*?)\njobs:/m);
  if (!onMatch) {
    return false;
  }
  const prMatch = onMatch[1].match(/pull_request:\n([\s\S]*?)(?=\n {2}[a-z]|\n*$)/);
  if (!prMatch) {
    return false;
  }
  return prMatch[1].includes("development");
}

/**
 * @param {{ workflowSource: string, packageSource: string }} files
 * @returns {string[]}
 */
export function missingFactoryCiCoverage({ workflowSource, packageSource }) {
  const missing = [];
  const gate = extractNamedJob(workflowSource, "test");
  if (!gate) {
    missing.push("jobs.test");
    return missing;
  }
  const gateNeeds = (gate.match(/^\s+needs:\s*\[([^\]]*)\]/m)?.[1] ?? "")
    .split(",")
    .map((name) => name.trim());
  for (const job of GATED_JOBS) {
    if (!extractNamedJob(workflowSource, job)) {
      missing.push(`jobs.${job}`);
    } else if (!gateNeeds.includes(job)) {
      missing.push(`jobs.test needs ${job}`);
    }
  }

  if (!pullsRequestIntoDevelopment(workflowSource)) {
    missing.push("pull_request into development");
  }
  if (!/^ {2}merge_group:/m.test(workflowSource)) {
    missing.push("merge_group trigger");
  }
  if (!extractNamedJob(workflowSource, "select").includes("select-checks.mjs --all")) {
    missing.push("select runs everything outside a pull request");
  }

  const scripts = readScripts(packageSource);
  const steps = splitSteps(extractNamedJob(workflowSource, "static"));
  for (const needle of STATIC_RUN_NEEDLES) {
    const matching = steps.filter((step) =>
      expandPnpmScripts(stepRunSource(step), scripts).includes(needle),
    );
    if (matching.length === 0) {
      missing.push(`static runs ${needle}`);
    } else if (matching.every((step) => /continue-on-error:\s*true/.test(step))) {
      missing.push(`continue-on-error: true on ${needle}`);
    }
  }
  return missing;
}

function isCli() {
  const entry = process.argv[1];
  if (!entry) {
    return false;
  }
  return resolve(entry) === fileURLToPath(import.meta.url);
}

if (isCli()) {
  const root = join(dirname(fileURLToPath(import.meta.url)), "..");
  const workflowSource = readFileSync(join(root, CI_WORKFLOW_PATH), "utf8");
  const packageSource = readFileSync(join(root, PACKAGE_JSON_PATH), "utf8");
  const missing = missingFactoryCiCoverage({ workflowSource, packageSource });
  if (missing.length > 0) {
    console.error("check-factory-ci-tests: required GitHub test job is missing coverage:");
    for (const item of missing) {
      console.error(`  - ${item}`);
    }
    process.exit(1);
  }
}
