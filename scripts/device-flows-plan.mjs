#!/usr/bin/env node
/**
 * Which regression Device flows a change needs.
 *
 * Usage: node scripts/device-flows-plan.mjs --base <ref> [--github-output <file>]
 * Prints the flow names. An app source file selects the flows of the screens that import it
 * (lib/mobile-screens.mjs). Anything the app is built from that cannot be traced to a screen
 * selects every flow. The nightly run is the safety net: every flow but the weekly ones, and on
 * Sundays all of them.
 *
 * Also: --nightly prints the flows of a weekday night; --shards "<names>" prints, as JSON, one
 * space-separated list per runner (no names means every flow).
 */
import { appendFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { assertRef, changedFiles } from "./lib/git-files.mjs";
import { importers, routesUsing } from "./lib/mobile-screens.mjs";
import { matchesGlob } from "./lib/pr-write-scope.mjs";

const FLOW_DIR = "apps/mobile/.maestro/regression";

/** What the app, its API and the flows are built from. Nothing outside needs a Device flow. */
export const APP_PATHS = [
  "apps/mobile/**",
  "apps/api/**",
  "packages/**",
  "pnpm-lock.yaml",
  "pnpm-workspace.yaml",
  "package.json",
  ".github/workflows/device-flows.yml",
];

/** Under APP_PATHS but in no build: unit tests and per-issue flows. */
export const NOT_IN_THE_APP = [
  "apps/mobile/tests/**",
  "apps/api/tests/**",
  "packages/*/tests/**",
  "apps/mobile/.maestro/slices/**",
  "**.test.ts",
  "**.test.tsx",
  "**.md",
];

const ADD_JERSEY = [
  "add-jersey",
  "add-jersey-low-confidence",
  "add-jersey-vision-failure",
  "add-jersey-vision-off",
];

/**
 * Variants of add-jersey that differ in the identity block only. Their states are covered by
 * apps/mobile/tests/confirm-identity-block.test.ts, so a weekday night leaves them out; a change to
 * the capture screens or Vision still selects them.
 */
export const WEEKLY_ONLY = ADD_JERSEY.slice(1);

/** Seconds a flow takes on the hosted Simulator (nightly runs, November 2026). */
const FLOW_SECONDS = {
  "add-jersey": 220,
  "add-jersey-low-confidence": 170,
  "add-jersey-vision-failure": 280,
  "add-jersey-vision-off": 130,
  collection: 90,
  "first-session": 80,
  inbox: 180,
  "search-bid": 140,
  "search-club": 120,
  "wishlist-paywall": 75,
};
const MAX_RUNNERS = 3;
/** A runner costs several minutes before its first flow: fewer flows than this share one. */
const SECONDS_PER_RUNNER = 240;

/**
 * Flow lists for the runners, longest flow first onto the lightest runner. A flow without a
 * measured time still lands in exactly one list.
 * @param {string[]} flows
 * @returns {string[][]}
 */
export function shardFlows(flows) {
  const seconds = (flow) => FLOW_SECONDS[flow] ?? 150;
  const total = flows.reduce((sum, flow) => sum + seconds(flow), 0);
  const count = Math.max(
    1,
    Math.min(MAX_RUNNERS, flows.length, Math.floor(total / SECONDS_PER_RUNNER)),
  );
  const shards = Array.from({ length: count }, () => ({ seconds: 0, flows: [] }));
  for (const flow of [...flows].sort((a, b) => seconds(b) - seconds(a) || a.localeCompare(b))) {
    const lightest = shards.reduce((best, shard) => (shard.seconds < best.seconds ? shard : best));
    lightest.seconds += seconds(flow);
    lightest.flows.push(flow);
  }
  return shards.map((shard) => shard.flows);
}

/**
 * Routes under apps/mobile/app and the flows that show them; first match wins. `null` is every
 * flow (the shell every screen sits in). An empty list is a screen no regression flow shows.
 */
export const ROUTE_FLOWS = [
  { routes: ["_layout.tsx", "index.tsx", "(tabs)/_layout.tsx"], flows: null },
  { routes: ["(capture)/**"], flows: ADD_JERSEY },
  { routes: ["(first-session)/**"], flows: ["first-session"] },
  { routes: ["(tabs)/collection/**"], flows: ["collection"] },
  { routes: ["(tabs)/inbox/**"], flows: ["inbox", "search-bid"] },
  { routes: ["(tabs)/search/**"], flows: ["search-bid", "search-club"] },
  { routes: ["(tabs)/wishlist/**"], flows: ["wishlist-paywall"] },
  { routes: ["(tabs)/profile/**", "wish.tsx", "+not-found.tsx", "+native-intent.tsx"], flows: [] },
];

/** API areas whose screens are known; any other API source selects every flow. */
export const API_FLOWS = [
  { paths: ["apps/api/src/vision/**"], flows: [...ADD_JERSEY, "first-session"] },
  { paths: ["apps/api/src/wishlist/**"], flows: ["wishlist-paywall"] },
  { paths: ["apps/api/src/billing/**"], flows: [...ADD_JERSEY, "wishlist-paywall"] },
  { paths: ["apps/api/src/admin/**"], flows: [] },
];

/** What changes the pixels: the paths a before/after pass is worth taking for. */
export const UI_PATHS = [
  "apps/mobile/app/**",
  "apps/mobile/src/**",
  "apps/mobile/assets/**",
  "packages/domain/**",
];

const matches = (file, globs) => globs.some((glob) => matchesGlob(file, glob));

/** Whether a change set can change what a Device flow sees. */
export function touchesApp(changed) {
  return changed.some((file) => matches(file, APP_PATHS) && !matches(file, NOT_IN_THE_APP));
}

/** Whether a change set can change what a screen looks like. */
export function touchesUi(changed) {
  return changed.some((file) => matches(file, UI_PATHS) && !matches(file, NOT_IN_THE_APP));
}

/** The flows one changed file needs, or null for all of them. */
function flowsOfFile(file, allFlows, graph) {
  const own = allFlows.find((flow) => file === `${FLOW_DIR}/${flow}.yaml`);
  if (own) {
    return [own];
  }
  const api = API_FLOWS.find((entry) => matches(file, entry.paths));
  if (api) {
    return api.flows;
  }
  const routes = routesUsing(graph, file);
  if (!routes) {
    return null;
  }
  const found = [];
  for (const route of routes) {
    const name = route.slice("apps/mobile/app/".length);
    const entry = ROUTE_FLOWS.find((candidate) => matches(name, candidate.routes));
    if (!entry?.flows) {
      return null;
    }
    found.push(...entry.flows);
  }
  return found;
}

/**
 * @param {string[]} changed
 * @param {string[]} allFlows names of the regression flows
 * @param {Map<string, string[]>} graph the app's import graph
 * @returns {string[]} the flows to run, in `allFlows` order
 */
export function flowsFor(changed, allFlows, graph) {
  const wanted = new Set();
  for (const file of changed) {
    if (!matches(file, APP_PATHS) || matches(file, NOT_IN_THE_APP)) {
      continue;
    }
    const flows = flowsOfFile(file, allFlows, graph);
    if (!flows) {
      return allFlows;
    }
    for (const flow of flows) {
      wanted.add(flow);
    }
  }
  return allFlows.filter((flow) => wanted.has(flow));
}

export function regressionFlows(root) {
  return readdirSync(join(root, FLOW_DIR))
    .filter((name) => name.endsWith(".yaml"))
    .map((name) => name.slice(0, -".yaml".length))
    .sort();
}

function main(argv) {
  const root = join(dirname(fileURLToPath(import.meta.url)), "..");
  const value = (flag) => (argv.includes(flag) ? argv[argv.indexOf(flag) + 1] : undefined);
  if (argv.includes("--nightly")) {
    console.log(
      regressionFlows(root)
        .filter((flow) => !WEEKLY_ONLY.includes(flow))
        .join(" "),
    );
    return;
  }
  if (argv.includes("--shards")) {
    const named = (value("--shards") ?? "").split(" ").filter(Boolean);
    const flows = named.length > 0 ? named : regressionFlows(root);
    console.log(JSON.stringify(shardFlows(flows).map((list) => list.join(" "))));
    return;
  }
  const base = value("--base");
  if (!base) {
    throw new Error("pass --base <ref>");
  }
  const changed = changedFiles(`${assertRef(base)}...HEAD`, { cwd: root });
  const flows = flowsFor(changed, regressionFlows(root), importers(root));
  const output = value("--github-output");
  if (output) {
    appendFileSync(
      output,
      `flows=${flows.join(" ")}\nchanged=${touchesApp(changed)}\nui=${touchesUi(changed)}\n`,
    );
  }
  console.log(flows.length > 0 ? flows.join(" ") : "no Device flow is needed");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    main(process.argv.slice(2));
  } catch (error) {
    process.stderr.write(`device-flows-plan: ${error.message}\n`);
    process.exit(2);
  }
}
