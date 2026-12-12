#!/usr/bin/env node
/**
 * Shared keys (ENG-65, WORKFLOW.md "Keys"). The vault graph and the code graph are joined on
 * `ENG-NN` and `ADR-NNNN`, so a pull request into development names its ticket, every ADR it names
 * exists, and no two ADRs share a number.
 *
 * Usage:
 *   node scripts/check-keys.mjs
 *       docs/adr; with PR_NUMBER in the environment also that pull request: PR_TITLE, PR_BODY,
 *       PR_AUTHOR, PR_AUTHOR_TYPE, PR_BASE_REF and ADR_BASE (the ref it is compared with).
 *   node scripts/check-keys.mjs comment <number> [--dry-run]
 *       writes the result as one comment on the pull request, read through the API only.
 *
 * KEY_CHECK_MODE: `soft` (default) only warns; `required` exits 1. Exit 2 means it could not judge.
 */
import { execFileSync } from "node:child_process";
import { appendFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { visibleText } from "./lib/enqueue-decision.mjs";
import { lsTree } from "./lib/git-files.mjs";

const ADR_DIR = "docs/adr";
export const MARKER = "<!-- kc-keys -->";
/** Pull requests opened before the check are not touched. */
export const LAST_EXEMPT_PR = 782;
/** Bot accounts the factory's own agents open pull requests with. They carry tickets. */
const AGENT_APPS = new Set(["t3-kc[bot]"]);

const TITLE = /^(?:ENG-\d+(?: · [^:]+)?|NO-TICKET): \S/;
const ADR_FILE = /^(\d{4})-[A-Za-z0-9._-]+\.md$/;
const ADR_REFERENCE = /\bADR-(\d+)\b/gi;

/** A file name comes from the pull request: nothing in it may become markdown or a command. */
const safe = (name) => name.replace(/[^A-Za-z0-9._-]/g, "?").slice(0, 100);
const numbersOf = (files) => files.flatMap((name) => ADR_FILE.exec(name)?.[1] ?? []);
const pad = (number) => String(number).padStart(4, "0");

/** Every number on one file, and every file named so that it has a number. */
function treeProblems(files) {
  const problems = [];
  const byNumber = new Map();
  for (const name of [...files].sort()) {
    if (!name.endsWith(".md") || name === "README.md") continue;
    const number = ADR_FILE.exec(name)?.[1];
    if (!number) {
      problems.push(`${ADR_DIR}/${safe(name)} is not named NNNN-slug.md`);
      continue;
    }
    byNumber.set(number, [...(byNumber.get(number) ?? []), safe(name)]);
  }
  for (const [number, names] of byNumber) {
    if (names.length > 1) {
      problems.push(`ADR-${number} is used by ${names.length} files: ${names.join(", ")}`);
    }
  }
  return problems;
}

/** A number the base does not have is the next one after its highest, in order. */
function nextFreeProblems(files, baseFiles) {
  const taken = new Set(numbersOf(baseFiles));
  const highest = Math.max(0, ...[...taken].map(Number));
  const added = [...new Set(numbersOf(files).filter((number) => !taken.has(number)))].sort();
  return added.flatMap((number, index) =>
    Number(number) === highest + index + 1
      ? []
      : [`ADR-${number} is not the next free number (${pad(highest + index + 1)})`],
  );
}

function referenceProblems(text, files) {
  const exists = new Set(numbersOf(files));
  const named = new Set([...text.matchAll(ADR_REFERENCE)].map((match) => match[1]));
  return [...named]
    .filter((number) => !exists.has(number))
    .map((number) => `ADR-${number} names no file in ${ADR_DIR}`);
}

/** Why the title and reference rules do not apply to this pull request, or null. */
function exemption({ number, author, authorType }) {
  if (number <= LAST_EXEMPT_PR) return "old";
  const bot = authorType === "Bot" || String(author).endsWith("[bot]");
  return bot && !AGENT_APPS.has(author) ? "bot" : null;
}

/**
 * @param {{
 *   files: string[],
 *   baseFiles?: string[],
 *   pr?: { number: number, title: string, body: string, author: string, authorType: string,
 *          baseRef: string },
 * }} facts `files` and `baseFiles` are the names in docs/adr, after and before the change
 * @returns {{ problems: string[] }}
 */
export function check({ files, baseFiles, pr }) {
  const problems = treeProblems(files);
  // A promotion carries every ADR and title of the lane below it: only development is judged.
  if (pr?.baseRef !== "development") return { problems };
  if (baseFiles) problems.push(...nextFreeProblems(files, baseFiles));
  if (exemption(pr)) return { problems };
  if (!TITLE.test(pr.title)) {
    problems.push("The title does not start with `ENG-NN: ` or `NO-TICKET: `");
  }
  problems.push(...referenceProblems(`${pr.title}\n${visibleText(pr.body)}`, files));
  return { problems };
}

const adrNamesAt = (ref, root) =>
  lsTree(ref, { cwd: root })
    .filter((entry) => entry.path.startsWith(`${ADR_DIR}/`))
    .map((entry) => entry.path.slice(ADR_DIR.length + 1));

/** @returns {number} the exit code */
export function run({ root, env, log = console.log }) {
  const mode = env.KEY_CHECK_MODE || "soft";
  if (mode !== "soft" && mode !== "required") {
    log(`check-keys: KEY_CHECK_MODE is ${JSON.stringify(mode)}, not "soft" or "required"`);
    return 2;
  }
  const pr = env.PR_NUMBER
    ? {
        number: Number(env.PR_NUMBER),
        title: env.PR_TITLE ?? "",
        body: env.PR_BODY ?? "",
        author: env.PR_AUTHOR ?? "",
        authorType: env.PR_AUTHOR_TYPE ?? "",
        baseRef: env.PR_BASE_REF ?? "",
      }
    : undefined;
  let baseFiles;
  try {
    if (pr?.baseRef === "development") {
      baseFiles = adrNamesAt(env.ADR_BASE || "origin/development", root);
    }
  } catch (error) {
    log(`check-keys: cannot read the base: ${error.message.split("\n")[0]}`);
    return 2;
  }
  const { problems } = check({ files: readdirSync(join(root, ADR_DIR)), baseFiles, pr });
  if (problems.length === 0) {
    log("check-keys: passed");
  }
  const level = mode === "required" ? "error" : "warning";
  for (const problem of problems) {
    log(
      env.GITHUB_ACTIONS
        ? `::${level} title=Keys::${problem.replaceAll("%", "%25")}`
        : `check-keys: ${level}: ${problem}`,
    );
  }
  if (env.GITHUB_STEP_SUMMARY) {
    const list = problems.map((problem) => `- ${problem}`).join("\n") || "Passed.";
    appendFileSync(env.GITHUB_STEP_SUMMARY, `### Keys (${mode})\n\n${list}\n`);
  }
  return mode === "required" && problems.length > 0 ? 1 : 0;
}

const api = (args) =>
  execFileSync("gh", ["api", ...args], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });

/** Every item of a paginated list, one JSON document per line. */
const list = (gh, path, fields) =>
  gh(["--paginate", path, "--jq", `.[] | ${fields} | @json`])
    .split("\n")
    .filter((line) => line.trim())
    .map((line) => JSON.parse(line));

/** docs/adr as the pull request would leave it: the base's names with its changes applied. */
function adrNamesAfter(baseFiles, changes) {
  const names = new Set(baseFiles);
  const inDir = (path) => (path?.startsWith(`${ADR_DIR}/`) ? path.slice(ADR_DIR.length + 1) : null);
  for (const { filename, status, previous_filename: previous } of changes) {
    if (status === "renamed") names.delete(inDir(previous));
    if (status === "removed") names.delete(inDir(filename));
    else if (inDir(filename)) names.add(inDir(filename));
  }
  return [...names];
}

export function comment({ number, repo, gh = api, dryRun = false, log = console.log }) {
  const found = JSON.parse(gh([`repos/${repo}/pulls/${number}`]));
  const pr = {
    number: found.number,
    title: found.title,
    body: found.body ?? "",
    author: found.user.login,
    authorType: found.user.type,
    baseRef: found.base.ref,
  };
  if (exemption(pr) === "old" || pr.baseRef !== "development") {
    log("check-keys: not a pull request this check comments on");
    return;
  }
  const baseFiles = JSON.parse(
    gh([`repos/${repo}/contents/${ADR_DIR}?ref=${encodeURIComponent(pr.baseRef)}`]),
  ).map((entry) => entry.name);
  const changes = list(
    gh,
    `repos/${repo}/pulls/${number}/files`,
    "{filename, status, previous_filename}",
  );
  const { problems } = check({ files: adrNamesAfter(baseFiles, changes), baseFiles, pr });

  const mine = list(
    gh,
    `repos/${repo}/issues/${number}/comments`,
    "{id, login: .user.login, body}",
  ).find((c) => c.login === "github-actions[bot]" && c.body.startsWith(MARKER));
  if (problems.length === 0 && !mine) {
    log("check-keys: passed, nothing to say");
    return;
  }
  const body =
    problems.length === 0
      ? `${MARKER}\n**Key check:** passed, nothing left to change.`
      : [
          MARKER,
          "**Key check** found:",
          "",
          ...problems.map((problem) => `- ${problem}`),
          "",
          'The rule is under "Keys" in `WORKFLOW.md`. The `keys` job in CI says whether this blocks the merge.',
        ].join("\n");
  if (dryRun) {
    log(body);
    return;
  }
  if (mine?.body === body) return;
  const target = mine
    ? ["-X", "PATCH", `repos/${repo}/issues/comments/${mine.id}`]
    : [`repos/${repo}/issues/${number}/comments`];
  gh([...target, "-f", `body=${body}`]);
  log(`check-keys: comment ${mine ? "updated" : "written"}`);
}

function main(argv) {
  const root = join(dirname(fileURLToPath(import.meta.url)), "..");
  if (argv[0] !== "comment") {
    return run({ root, env: process.env });
  }
  const number = Number(argv[1]);
  if (!Number.isInteger(number) || number < 1) {
    throw new Error("usage: check-keys.mjs comment <pull request number> [--dry-run]");
  }
  const repo = process.env.GITHUB_REPOSITORY ?? "{owner}/{repo}";
  comment({ number, repo, dryRun: argv.includes("--dry-run") });
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    process.exitCode = main(process.argv.slice(2));
  } catch (error) {
    process.stderr.write(`check-keys: ${error.message}\n`);
    process.exitCode = 2;
  }
}
