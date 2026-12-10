#!/usr/bin/env node
/**
 * Says whether a ticket file may start: its Status is `ready` and every ticket in `Blocked by`
 * is `merged` (docs/agents/issue-tracker.md). A fix round (--fix) also accepts `in-progress`
 * and `built`. A ticket with `Stack-parent: <effort>/<NN>` is a layer of a stack (harness-v2/46): its
 * parent need only be `built` with green required checks, and the stack rules in scripts/stack.mjs
 * apply. Exit 0 when it may start, 1 with the reasons when not.
 * Usage: node scripts/ticket-startable.mjs <ticket file> [--fix]
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import {
  loadLimits,
  parentGreenFor,
  parseTicketRef,
  realIo,
  repositoriesOf,
  stackStartProblems,
} from "./stack.mjs";

const MERGED = new Set(["merged", "landed", "done"]);

/** @returns {string | undefined} */
export function field(text, name) {
  const match = text.match(new RegExp(`^${name}:\\s*(.+)$`, "m"));
  return match?.[1].trim();
}

/** Blocked-by entries as { effort, number }; effort undefined means the same effort. */
export function parseBlockedBy(value) {
  if (!value || /^none\b/i.test(value)) {
    return [];
  }
  return value
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const match = part.match(/^(?:([\w.-]+)\/)?#?(\d+)$/);
      return match
        ? { effort: match[1], number: match[2].padStart(2, "0"), raw: part }
        : { raw: part };
    });
}

/** Finds `<NN>-*.md` in an issues folder. */
function findTicket(issuesDir, number) {
  if (!existsSync(issuesDir)) {
    return undefined;
  }
  const name = readdirSync(issuesDir).find((n) => n.startsWith(`${number}-`) && n.endsWith(".md"));
  return name ? join(issuesDir, name) : undefined;
}

/** What the stack rules read from this checkout: its limits, repositories, tickets and CI. */
function checkoutStack() {
  const io = realIo(join(dirname(fileURLToPath(import.meta.url)), ".."));
  return {
    limits: loadLimits(io),
    repositories: repositoriesOf(io),
    findTicket: findStackTicket,
    parentGreen: parentGreenFor(io),
  };
}

/** The ticket `ref` (<effort>/<NN>) among the efforts that lie beside `from`'s own. */
function findStackTicket(from, ref) {
  const { effort, number } = parseTicketRef(ref);
  const path = findTicket(join(dirname(dirname(dirname(from))), effort, "issues"), number);
  return path ? { path, text: readFileSync(path, "utf8") } : null;
}

/**
 * @param {string} ticketPath
 * @param {{ fix?: boolean, stack?: Parameters<typeof stackStartProblems>[2] }} [options]
 *   `stack` replaces what the stack rules read from this checkout (tests).
 * @returns {string[]} reasons it may not start; empty when it may
 */
export function startProblems(ticketPath, { fix = false, stack } = {}) {
  if (!existsSync(ticketPath)) {
    return [`${ticketPath} does not exist`];
  }
  const text = readFileSync(ticketPath, "utf8");
  const problems = [];
  const status = field(text, "Status")?.split(/\s/)[0];
  const allowed = fix ? ["ready", "in-progress", "built"] : ["ready"];
  if (!status || !allowed.includes(status)) {
    problems.push(`Status is ${status ?? "missing"}, needs ${allowed.join(" or ")}`);
  }
  const issuesDir = dirname(ticketPath);
  const effortsRoot = dirname(dirname(issuesDir));
  const parentRef = field(text, "Stack-parent");
  const parent = parentRef ? parseTicketRef(parentRef) : null;
  for (const blocker of parseBlockedBy(field(text, "Blocked by"))) {
    // The stack parent is built, not merged: the stack rules below judge it instead.
    const effort = blocker.effort ?? basename(dirname(issuesDir));
    if (parent && blocker.number === parent.number && effort === parent.effort) {
      continue;
    }
    if (!blocker.number) {
      problems.push(`Blocked by "${blocker.raw}" names no ticket`);
      continue;
    }
    const dir = blocker.effort ? join(effortsRoot, blocker.effort, "issues") : issuesDir;
    const path = findTicket(dir, blocker.number);
    if (!path) {
      problems.push(`blocker ${blocker.raw} not found`);
      continue;
    }
    const blockerStatus = field(readFileSync(path, "utf8"), "Status")?.split(/\s/)[0];
    if (!MERGED.has(blockerStatus ?? "")) {
      problems.push(
        `blocker ${blocker.raw} (${basename(path)}) is ${blockerStatus ?? "without status"}, needs merged`,
      );
    }
  }
  if (parentRef) {
    problems.push(...stackStartProblems(ticketPath, text, stack ?? checkoutStack()));
  }
  return problems;
}

function main(argv) {
  const [ticketPath] = argv.filter((arg) => !arg.startsWith("--"));
  if (!ticketPath) {
    console.error("Usage: node scripts/ticket-startable.mjs <ticket file> [--fix]");
    process.exit(2);
  }
  const problems = startProblems(ticketPath, { fix: argv.includes("--fix") });
  if (problems.length > 0) {
    for (const problem of problems) {
      console.error(`not startable: ${problem}`);
    }
    process.exit(1);
  }
  console.log(`startable: ${ticketPath}`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  main(process.argv.slice(2));
}
