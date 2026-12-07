/**
 * harness-v2/43: the Mac device run publishes through scripts/publish-evidence.mjs and writes
 * nothing to the evidence bucket. run-evidence.sh needs a simulator, so its wiring is read as
 * text; the publish step lives in publish-run.sh, which these tests run with bash the way the
 * device run does, with the settings in the shell or in the env file.
 */
import "./offline-github.mjs";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { encodePng } from "../e2e/png.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const SCRIPT_PATH = join(ROOT, "apps", "mobile", ".maestro", "run-evidence.sh");
const PUBLISH_PATH = join(ROOT, "apps", "mobile", ".maestro", "publish-run.sh");
const script = readFileSync(SCRIPT_PATH, "utf8").replace(/\r\n/g, "\n");
const withoutComments = (text) =>
  text
    .replace(/\r\n/g, "\n")
    .split("\n")
    .filter((line) => !line.trim().startsWith("#"))
    .join("\n");
const code = withoutComments(script);
const publishCode = withoutComments(readFileSync(PUBLISH_PATH, "utf8"));

test("the device run writes nothing to the evidence bucket", () => {
  for (const bucket of [
    "upload-run",
    "review-run",
    "R2_",
    "E2E_R2_BUCKET",
    "E2E_EVIDENCE_BASE_URL",
  ]) {
    assert.ok(!code.includes(bucket), `${bucket} is still used by run-evidence.sh`);
  }
});

test("the device run hands its output to publish-run.sh with the ticket, the pull request and the head", () => {
  assert.match(code, /publish-run\.sh" "\$here\/out" "\$ticket" "\$pr_number" "\$sha"/);
});

test("no shell script spells the private issue settings: the publish command reads them", () => {
  for (const [name, text] of [
    ["run-evidence.sh", code],
    ["publish-run.sh", publishCode],
  ]) {
    assert.ok(!/E2E_PRIVATE|EVIDENCE_PRIVATE|--private-/.test(text), `${name} spells a setting`);
    assert.ok(!/--env-file/.test(text), `${name} loads an env file itself`);
  }
});

describe("publish-run.sh, run with bash as the device run runs it", () => {
  const noBash = spawnSync("bash", ["-v"]).error ? "needs bash" : false;
  const head = execFileSync("git", ["rev-parse", "HEAD"], { cwd: ROOT, encoding: "utf8" }).trim();
  const publicRepo = JSON.parse(readFileSync(join(ROOT, "factory.config.json"), "utf8")).github
    .ownerRepo;
  const envText = (...lines) => `${lines.join("\n")}\n`;
  const dirs = [];
  after(() => {
    for (const dir of dirs) {
      rmSync(dir, { recursive: true, force: true });
    }
  });
  const scratch = () => {
    const dir = mkdtempSync(join(tmpdir(), "publish-run-"));
    dirs.push(dir);
    return dir;
  };
  /** Runs the script on a folder with one screenshot; `settings` is the env file, `shell` the shell. */
  const publish = ({ settings, shell = {} }) => {
    const out = scratch();
    writeFileSync(
      join(out, "kc__flow__01-screen.png"),
      encodePng({ width: 8, height: 8, data: Buffer.alloc(8 * 8 * 4, 255) }),
    );
    const env = { ...process.env, E2E_ENV_FILE: join(scratch(), "no.env"), ...shell };
    for (const name of [
      "E2E_PRIVATE_REPO",
      "E2E_PRIVATE_ISSUE",
      "EVIDENCE_PRIVATE_REPO",
      "EVIDENCE_PRIVATE_ISSUE",
    ]) {
      if (!(name in shell)) {
        delete env[name];
      }
    }
    if (settings) {
      const file = join(scratch(), ".env");
      writeFileSync(file, settings);
      env.E2E_ENV_FILE = file;
    }
    return spawnSync("bash", [PUBLISH_PATH, out, "harness-v2/43", "725", head], {
      encoding: "utf8",
      env,
    });
  };
  // Past usage: the gh of a test is not signed in, so the command ends at its tools check.
  const PAST_USAGE = 3;

  test("values only in the env file reach the command", { skip: noBash }, () => {
    const result = publish({ settings: envText("E2E_PRIVATE_REPO=o/p", "E2E_PRIVATE_ISSUE=5") });
    assert.equal(result.status, PAST_USAGE, result.stderr);
  });

  test("EVIDENCE_PRIVATE_* in the shell alone reach the command", { skip: noBash }, () => {
    const result = publish({
      shell: { EVIDENCE_PRIVATE_REPO: "o/p", EVIDENCE_PRIVATE_ISSUE: "5" },
    });
    assert.equal(result.status, PAST_USAGE, result.stderr);
  });

  test("the shell's E2E_PRIVATE_* win over the env file, and the value that arrives is the shell's", {
    skip: noBash,
  }, () => {
    const settings = envText(`E2E_PRIVATE_REPO=${publicRepo}`, "E2E_PRIVATE_ISSUE=5");
    const shell = { E2E_PRIVATE_REPO: "o/p" };
    assert.equal(publish({ settings, shell }).status, PAST_USAGE);
    const fileOnly = publish({ settings });
    assert.equal(fileOnly.status, 4, fileOnly.stderr);
  });

  test("with nothing set it exits 2 and names how to set it", { skip: noBash }, () => {
    const result = publish({});
    assert.equal(result.status, 2);
    assert.match(result.stderr, /E2E_PRIVATE_REPO/);
  });
});

test("the device run is valid bash", {
  skip: spawnSync("bash", ["-v"]).error ? "needs bash" : false,
}, () => {
  const result = spawnSync("bash", ["-n", SCRIPT_PATH], { encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
});
