import "./offline-github.mjs";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { boundaryViolations } from "../check-import-boundaries.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "../..");
const SCRIPT = join(ROOT, "scripts/check-import-boundaries.mjs");

/** A throwaway repository holding the given files. */
function repo(t, files) {
  const root = mkdtempSync(join(tmpdir(), "kit-boundary-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  }
  return root;
}

const forbidden = {
  "a named import": ["apps/api/src/a.ts", 'import { parse } from "@kit/ingest";\n'],
  "a type import": ["apps/api/src/b.ts", 'import type { Facts } from "@kit/ingest";\n'],
  "a subpath": ["apps/admin/src/c.tsx", "import x from '@kit/ingest/dist/registry.js';\n"],
  "a re-export": ["packages/domain/src/d.ts", 'export * from "@kit/ingest";\n'],
  "a dynamic import": ["apps/api/src/e.ts", 'const m = await import("@kit/ingest");\n'],
  "a side-effect import": ["apps/api/src/f.ts", 'import "@kit/ingest";\n'],
  "a require": ["apps/web/g.cjs", 'const m = require("@kit/ingest");\n'],
  "an import over several lines": [
    "apps/api/src/h.ts",
    'import {\n  one,\n  two,\n} from "@kit/ingest";\n',
  ],
  "a relative path": [
    "packages/ingest-core/src/i.ts",
    'import { parse } from "../../ingest/src/fka-url.js";\n',
  ],
  "a relative path from a test": [
    "apps/api/tests/j.test.ts",
    'import { parse } from "../../../packages/ingest/dist/index.js";\n',
  ],
  "a package dependency": [
    "apps/api/package.json",
    JSON.stringify({ name: "@kit/api", dependencies: { "@kit/ingest": "workspace:*" } }),
  ],
  "a package dev dependency": [
    "packages/ingest-core/package.json",
    JSON.stringify({ name: "@kit/ingest-core", devDependencies: { "@kit/ingest": "workspace:*" } }),
  ],
  "the API image": ["Dockerfile", "COPY packages/ingest/package.json packages/ingest/\n"],
};

for (const [what, [path, text]] of Object.entries(forbidden)) {
  test(`public code may not reach the source-specific part: ${what}`, (t) => {
    const violations = boundaryViolations(repo(t, { [path]: text }));
    assert.equal(violations.length, 1, violations.join("\n"));
    assert.ok(violations[0].startsWith(`${path}:`), violations[0]);
  });
}

test("the shared part, and the source side using it, pass", (t) => {
  const root = repo(t, {
    "apps/api/src/a.ts": 'import { createIngestJob } from "@kit/ingest-core";\n',
    "apps/api/package.json": JSON.stringify({
      dependencies: { "@kit/ingest-core": "workspace:*" },
    }),
    "packages/ingest-core/src/b.ts": 'import { one } from "./db.js";\n',
    "packages/ingest/src/c.ts": 'import { two } from "@kit/ingest-core";\n',
    "packages/ingest/tests/d.test.ts": 'import { three } from "../src/registry.js";\n',
    "packages/ingest/package.json": JSON.stringify({ name: "@kit/ingest" }),
    "seed/apify/src/e.ts": 'import { four } from "@kit/ingest";\n',
    Dockerfile: "COPY packages/ingest-core/package.json packages/ingest-core/\n",
  });
  assert.deepEqual(boundaryViolations(root), []);
});

test("the check fails on a violation and names the file", (t) => {
  const root = repo(t, { "apps/api/src/a.ts": 'import { parse } from "@kit/ingest";\n' });
  const run = spawnSync(process.execPath, [SCRIPT, root], { encoding: "utf8" });
  assert.equal(run.status, 1, run.stdout);
  assert.match(run.stderr, /apps\/api\/src\/a\.ts: .*@kit\/ingest/);
});

test("this repository holds the boundary", () => {
  const run = spawnSync(process.execPath, [SCRIPT], { encoding: "utf8" });
  assert.equal(run.status, 0, run.stderr);
});
