import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  CI_WORKFLOW_PATH,
  GATED_JOBS,
  missingFactoryCiCoverage,
  PACKAGE_JSON_PATH,
  STATIC_RUN_NEEDLES,
} from "../check-factory-ci-tests.mjs";
import { discover } from "../run-ratchets.mjs";

const files = () => ({
  workflowSource: readFileSync(CI_WORKFLOW_PATH, "utf8"),
  packageSource: readFileSync(PACKAGE_JSON_PATH, "utf8"),
});

const mutate = (from, to) => {
  const current = files();
  assert.ok(current.workflowSource.includes(from), `${from} is in ${CI_WORKFLOW_PATH}`);
  return missingFactoryCiCoverage({
    ...current,
    workflowSource: current.workflowSource.replace(from, to),
  });
};

test("the repo's CI covers the ratchets and the factory tests", () => {
  assert.deepEqual(missingFactoryCiCoverage(files()), []);
});

test("the runner finds the ratchets and their tests by name", () => {
  const { checks, ratchetTests, factoryTests } = discover(process.cwd());
  assert.ok(checks.includes("scripts/check-import-boundaries.mjs"));
  assert.ok(checks.includes("scripts/check-factory-ci-tests.mjs"));
  assert.ok(ratchetTests.includes("scripts/tests/check-mobile-tab-bar.test.mjs"));
  assert.ok(ratchetTests.includes(".cursor/hooks/tests/block-pr-lane.test.mjs"));
  assert.ok(factoryTests.includes("scripts/tests/land-policy.test.mjs"));
  assert.ok(factoryTests.includes("scripts/tests/select-checks.test.mjs"));
});

test("coverage fails when the gate stops waiting for a job", () => {
  for (const job of GATED_JOBS) {
    const needs = `needs: [${GATED_JOBS.join(", ")}]`;
    const without = `needs: [${GATED_JOBS.filter((name) => name !== job).join(", ")}]`;
    assert.ok(mutate(needs, without).includes(`jobs.test needs ${job}`));
  }
});

test("coverage fails when the factory tests, the contract or Optio leave the static job", () => {
  assert.ok(
    mutate("run-ratchets.mjs --factory", "run-ratchets.mjs").includes(
      `static runs ${STATIC_RUN_NEEDLES[0]}`,
    ),
  );
  assert.ok(
    mutate("run: node scripts/tests/check-signal-up-create-contract.mjs", "run: true").includes(
      `static runs ${STATIC_RUN_NEEDLES[1]}`,
    ),
  );
  assert.ok(
    mutate("run: pnpm test:optio", "run: pnpm omitted:optio").includes(
      `static runs ${STATIC_RUN_NEEDLES[2]}`,
    ),
  );
});

test("coverage fails when a required step may fail quietly", () => {
  const missing = mutate(
    "run: pnpm test:optio",
    "continue-on-error: true\n        run: pnpm test:optio",
  );
  assert.ok(missing.includes(`continue-on-error: true on ${STATIC_RUN_NEEDLES[2]}`));
});

test("coverage fails when a trigger is dropped", () => {
  assert.ok(
    mutate(
      "pull_request:\n    branches: [development, staging, production]",
      "pull_request:\n    branches: [staging, production]",
    ).includes("pull_request into development"),
  );
  assert.ok(mutate("  merge_group:\n", "").includes("merge_group trigger"));
});

test("coverage fails when the merge queue would run only a selection", () => {
  assert.ok(
    mutate("select-checks.mjs --all", "select-checks.mjs --base HEAD").includes(
      "select runs everything outside a pull request",
    ),
  );
});
