#!/usr/bin/env node
/**
 * Ratchet: every seed package stays in the workspace and in Turbo's test graph, so no seed suite
 * can drop out of CI without a red check. Needs an installed workspace.
 */
import { execFileSync } from "node:child_process";

const required = ["@kit/seed-mcp", "@kit/seed-apify", "@kit/seed-fkapi", "@kit/seed-shared"];
const run = (args) =>
  execFileSync("pnpm", args, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });

const names = new Set(
  JSON.parse(run(["list", "-r", "--depth", "-1", "--json"])).map((pkg) => pkg.name),
);
const taskIds = new Set(
  JSON.parse(run(["exec", "turbo", "run", "test", "--dry-run=json"])).tasks.map(
    (task) => task.taskId,
  ),
);
const missing = required.filter((name) => !names.has(name));
const untested = required.filter((name) => !taskIds.has(`${name}#test`));
if (missing.length > 0 || untested.length > 0) {
  if (missing.length > 0) {
    console.error("Workspace missing seed packages:", missing.join(", "));
  }
  if (untested.length > 0) {
    console.error("turbo test graph missing:", untested.map((n) => `${n}#test`).join(", "));
  }
  process.exit(1);
}
console.log("Seed workspace + turbo test graph OK:", required.join(", "));
