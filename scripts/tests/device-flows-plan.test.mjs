import "./offline-github.mjs";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { test } from "node:test";
import {
  API_FLOWS,
  flowsFor,
  ROUTE_FLOWS,
  regressionFlows,
  shardFlows,
  touchesApp,
  touchesUi,
  WEEKLY_ONLY,
} from "../device-flows-plan.mjs";
import { importers, PRELOAD_ONLY } from "../lib/mobile-screens.mjs";

const all = regressionFlows(process.cwd());
const graph = importers(process.cwd());
const flows = (...files) => flowsFor(files, all, graph);

test("every flow a rule names exists", () => {
  for (const flow of [...ROUTE_FLOWS, ...API_FLOWS].flatMap((entry) => entry.flows ?? [])) {
    assert.ok(all.includes(flow), `${flow} is not in apps/mobile/.maestro/regression`);
  }
});

test("the preload module the walk stops at still exists", () => {
  assert.ok(existsSync(PRELOAD_ONLY));
});

test("a file runs the flows of the screens that import it", () => {
  assert.deepEqual(flows("apps/mobile/src/components/wishlist-screen.tsx"), ["wishlist-paywall"]);
  assert.deepEqual(flows("apps/mobile/src/components/conversation-view.tsx"), [
    "inbox",
    "search-bid",
  ]);
  assert.deepEqual(flows("apps/mobile/src/components/confirm-identity-block.tsx"), [
    "add-jersey",
    "add-jersey-low-confidence",
    "add-jersey-vision-failure",
    "add-jersey-vision-off",
  ]);
});

test("the tab shell, shared tokens and anything untraceable run every flow", () => {
  for (const file of [
    "apps/mobile/app/(tabs)/_layout.tsx",
    "apps/mobile/src/theme/tokens.ts",
    "apps/mobile/src/brand-new/unused.ts",
    "apps/api/src/main.ts",
    "packages/domain/src/index.ts",
    "pnpm-lock.yaml",
    "apps/mobile/.maestro/run-local.sh",
  ]) {
    assert.deepEqual(flows(file), all, file);
  }
});

test("a changed flow runs that flow", () => {
  assert.deepEqual(flows("apps/mobile/.maestro/regression/collection.yaml"), ["collection"]);
});

test("documents, unit tests and other apps need no flow", () => {
  const files = [
    "docs/design-system.md",
    "apps/admin/src/App.tsx",
    "apps/api/tests/health.test.ts",
    "apps/mobile/src/capture/photoPrepare.test.ts",
  ];
  assert.deepEqual(flows(...files), []);
  assert.equal(touchesApp(files), false);
  assert.equal(touchesApp(["apps/api/src/main.ts"]), true);
});

test("only a change to what is drawn is worth a before/after pass", () => {
  assert.equal(touchesUi(["apps/api/src/main.ts", "pnpm-lock.yaml"]), false);
  assert.equal(touchesUi(["apps/mobile/src/theme/tokens.ts"]), true);
});

test("shardFlows runs every flow exactly once, on at most three machines", () => {
  const nine = all;
  for (const flows of [nine, nine.slice(0, 1), nine.slice(0, 3), ["brand-new-flow"]]) {
    const shards = shardFlows(flows);

    assert.ok(shards.length >= 1 && shards.length <= 3);
    assert.ok(shards.every((shard) => shard.length > 0));
    assert.deepEqual(shards.flat().sort(), [...flows].sort());
  }
  assert.equal(shardFlows(nine).length, 3);
  assert.equal(shardFlows(["wishlist-paywall", "first-session"]).length, 1);
});

test("the weekly variants exist and add-jersey itself stays in the nightly", () => {
  const nine = all;

  assert.ok(WEEKLY_ONLY.every((flow) => nine.includes(flow)));
  assert.ok(!WEEKLY_ONLY.includes("add-jersey"));
});
