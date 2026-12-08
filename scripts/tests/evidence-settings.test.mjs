/**
 * harness-v2/43: where the private issue of the evidence comes from. One module names the
 * settings and their order: the flag, then the shell (E2E_* before EVIDENCE_*), then the env file.
 * An empty value counts as absent at every step.
 */
import "./offline-github.mjs";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, describe, test } from "node:test";
import {
  envFilePath,
  PRIVATE_SETTINGS,
  readEnvFile,
  resolvePrivateTarget,
} from "../lib/evidence-settings.mjs";

const dirs = [];
after(() => {
  for (const dir of dirs) {
    rmSync(dir, { recursive: true, force: true });
  }
});
const scratch = () => {
  const dir = mkdtempSync(join(tmpdir(), "evidence-settings-"));
  dirs.push(dir);
  return dir;
};

describe("the private issue settings", () => {
  test("the names are E2E_PRIVATE_* first and EVIDENCE_PRIVATE_* second", () => {
    assert.deepEqual(PRIVATE_SETTINGS, {
      repo: ["E2E_PRIVATE_REPO", "EVIDENCE_PRIVATE_REPO"],
      issue: ["E2E_PRIVATE_ISSUE", "EVIDENCE_PRIVATE_ISSUE"],
    });
  });

  const cases = [
    [
      "only E2E_* is set",
      { env: { E2E_PRIVATE_REPO: "o/e2e", E2E_PRIVATE_ISSUE: "1" } },
      "o/e2e",
      "1",
    ],
    [
      "only EVIDENCE_* is set",
      { env: { EVIDENCE_PRIVATE_REPO: "o/ev", EVIDENCE_PRIVATE_ISSUE: "2" } },
      "o/ev",
      "2",
    ],
    [
      "both are set: E2E_* wins",
      {
        env: {
          E2E_PRIVATE_REPO: "o/e2e",
          E2E_PRIVATE_ISSUE: "1",
          EVIDENCE_PRIVATE_REPO: "o/ev",
          EVIDENCE_PRIVATE_ISSUE: "2",
        },
      },
      "o/e2e",
      "1",
    ],
    [
      "a flag wins over the shell and the file",
      {
        flags: { repo: "o/flag", issue: "3" },
        env: { E2E_PRIVATE_REPO: "o/e2e", E2E_PRIVATE_ISSUE: "1" },
        fileEnv: { E2E_PRIVATE_REPO: "o/file", E2E_PRIVATE_ISSUE: "4" },
      },
      "o/flag",
      "3",
    ],
    [
      "an empty flag counts as absent",
      {
        flags: { repo: "", issue: "" },
        env: { E2E_PRIVATE_REPO: "o/e2e", E2E_PRIVATE_ISSUE: "1" },
      },
      "o/e2e",
      "1",
    ],
    [
      "a flag of only spaces counts as absent",
      {
        flags: { repo: "  ", issue: " " },
        env: { EVIDENCE_PRIVATE_REPO: "o/ev", EVIDENCE_PRIVATE_ISSUE: "2" },
      },
      "o/ev",
      "2",
    ],
    [
      "values only in the env file are used",
      { fileEnv: { E2E_PRIVATE_REPO: "o/file", E2E_PRIVATE_ISSUE: "4" } },
      "o/file",
      "4",
    ],
    [
      "values only in the env file under the EVIDENCE_* names are used",
      { fileEnv: { EVIDENCE_PRIVATE_REPO: "o/filev", EVIDENCE_PRIVATE_ISSUE: "5" } },
      "o/filev",
      "5",
    ],
    [
      "the shell wins over the env file, even under the second name",
      {
        env: { EVIDENCE_PRIVATE_REPO: "o/ev", EVIDENCE_PRIVATE_ISSUE: "2" },
        fileEnv: { E2E_PRIVATE_REPO: "o/file", E2E_PRIVATE_ISSUE: "4" },
      },
      "o/ev",
      "2",
    ],
    [
      "an empty shell value falls through to the env file",
      {
        env: { E2E_PRIVATE_REPO: "", E2E_PRIVATE_ISSUE: "" },
        fileEnv: { E2E_PRIVATE_REPO: "o/file", E2E_PRIVATE_ISSUE: "4" },
      },
      "o/file",
      "4",
    ],
    [
      "the repo and the issue are chosen separately",
      { flags: { repo: "o/flag" }, env: { E2E_PRIVATE_ISSUE: "1" } },
      "o/flag",
      "1",
    ],
  ];
  for (const [title, given, repo, issue] of cases) {
    test(title, () => {
      assert.deepEqual(resolvePrivateTarget(given), { repo, issue });
    });
  }

  test("neither is set: both are absent", () => {
    assert.deepEqual(resolvePrivateTarget({ flags: { repo: "", issue: "" }, env: {} }), {
      repo: undefined,
      issue: undefined,
    });
    assert.deepEqual(resolvePrivateTarget({}), { repo: undefined, issue: undefined });
  });
});

describe("the env file", () => {
  test("is read as KEY=value lines; a missing file is empty", () => {
    const dir = scratch();
    const path = join(dir, ".env");
    writeFileSync(path, '# note\nE2E_PRIVATE_REPO=o/file\nE2E_PRIVATE_ISSUE="4"\n');
    assert.equal(readEnvFile(path).E2E_PRIVATE_REPO, "o/file");
    assert.equal(readEnvFile(path).E2E_PRIVATE_ISSUE, "4");
    assert.deepEqual(readEnvFile(join(dir, "none.env")), {});
    assert.deepEqual(readEnvFile(undefined), {});
  });

  test("E2E_ENV_FILE names it; without that it is the .env of the main checkout", () => {
    assert.equal(envFilePath({ E2E_ENV_FILE: "/x/y.env" }), "/x/y.env");
    const found = envFilePath({});
    assert.match(found, /[\\/]\.env$/);
  });
});
