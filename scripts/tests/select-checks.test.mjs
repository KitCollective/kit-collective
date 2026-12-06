import "./offline-github.mjs";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { matchesGlob } from "../lib/pr-write-scope.mjs";
import { uncoveredPaths } from "../lib/verify.mjs";
import { selectChecks } from "../select-checks.mjs";

const { checks } = JSON.parse(readFileSync("factory.config.json", "utf8"));
const select = (...files) => selectChecks(files, checks);
const packagesOf = (selection) =>
  selection.packages
    .split(" ")
    .filter(Boolean)
    .map((f) => f.replace("--filter=", ""))
    .concat(selection.api ? ["@kit/api"] : [])
    .sort();

test("every tracked file is named by a suite, a global path or an ignored path", () => {
  const files = execFileSync("git", ["ls-files", "-z"], { encoding: "utf8" })
    .split("\0")
    .filter(Boolean);
  assert.deepEqual(
    uncoveredPaths(files, checks.suites, checks.globalPaths, checks.ignoredPaths),
    [],
    "add the path to a suite in factory.config.json, or to ignoredPaths if nothing tests it",
  );
});

test("a file nothing names selects every suite", () => {
  const all = selectChecks(null, checks);
  assert.deepEqual(select("brand-new-dir/file.ts"), all);
});

test("root build config selects every package's tests", () => {
  const everything = packagesOf(selectChecks(null, checks));
  for (const file of [
    "tsconfig.base.json",
    "pnpm-workspace.yaml",
    ".nvmrc",
    "pnpm-lock.yaml",
    "factory.config.json",
    ".github/workflows/ci.yml",
  ]) {
    assert.deepEqual(packagesOf(select(file)), everything, file);
  }
});

test("a change selects the packages that depend on it and no others", () => {
  assert.deepEqual(packagesOf(select("apps/admin/src/App.tsx")), ["@kit/admin"]);
  assert.deepEqual(packagesOf(select("apps/mobile/src/api/vision.ts")), ["@kit/mobile"]);
  assert.deepEqual(packagesOf(select("apps/api/src/main.ts")), ["@kit/api"]);
  assert.deepEqual(packagesOf(select("packages/ingest-core/src/jobs.ts")), [
    "@kit/api",
    "@kit/ingest",
    "@kit/ingest-core",
  ]);
  assert.deepEqual(packagesOf(select("seed/shared/src/index.ts")), [
    "@kit/seed-apify",
    "@kit/seed-fkapi",
    "@kit/seed-mcp",
    "@kit/seed-shared",
  ]);
  assert.deepEqual(packagesOf(select("packages/db/migrations/0001_x.sql")), [
    "@kit/api",
    "@kit/db",
    "@kit/ingest",
    "@kit/ingest-core",
    "@kit/seed-apify",
    "@kit/seed-mcp",
  ]);
});

test("files tests read outside their own package select that package", () => {
  assert.ok(
    packagesOf(select("apps/api/src/wishlist/wishlist.service.ts")).includes("@kit/mobile"),
  );
  assert.ok(packagesOf(select(".env.example")).includes("@kit/seed-mcp"));
  assert.ok(packagesOf(select("seed/coolify/wire-mcp.sh")).includes("@kit/seed-mcp"));
  assert.ok(packagesOf(select("seed/coolify/wire-fk-listing.sh")).includes("@kit/seed-fkapi"));
});

test("documents run no package tests", () => {
  const docs = select("docs/design-system.md", "README.md", ".scratch/x/spec.md");
  assert.deepEqual(docs.suites, ["review-gate"]);
  assert.equal(docs.packages, "");
  assert.equal(docs.api || docs.image || docs.typecheck || docs.factory, false);
});

test("each package suite names every workspace package it depends on", () => {
  const roots = ["apps", "packages", "seed"];
  const manifests = new Map();
  for (const root of roots) {
    for (const dir of readdirSync(root)) {
      const path = join(root, dir, "package.json");
      if (existsSync(path)) {
        const json = JSON.parse(readFileSync(path, "utf8"));
        manifests.set(json.name, { dir: join(root, dir), json });
      }
    }
  }
  const closure = (name, seen = new Set()) => {
    const { json } = manifests.get(name);
    for (const [dep, version] of Object.entries({
      ...json.dependencies,
      ...json.devDependencies,
    })) {
      if (String(version).startsWith("workspace:") && !seen.has(dep)) {
        seen.add(dep);
        closure(dep, seen);
      }
    }
    return seen;
  };
  for (const [name, { dir, json }] of manifests) {
    if (!json.scripts?.test) {
      continue;
    }
    const suite = checks.suites.find((s) => s.package === name);
    assert.ok(suite, `no suite for ${name} in factory.config.json`);
    for (const dep of [name, ...closure(name)]) {
      const probe = `${manifests.get(dep).dir}/src/probe.ts`;
      assert.ok(
        suite.paths.some((glob) => matchesGlob(probe, glob)),
        `suite ${suite.id} does not name ${dep} (${dir} depends on it)`,
      );
    }
  }
});
