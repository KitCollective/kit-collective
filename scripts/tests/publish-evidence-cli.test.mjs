/** harness-v2/43: the command line of scripts/publish-evidence.mjs, run as a process. */
import "./offline-github.mjs";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { encodePng } from "../e2e/png.mjs";
import { STAMP_FILE } from "../lib/publish-evidence.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const CLI = join(ROOT, "scripts", "publish-evidence.mjs");
const HEAD = "1234567890abcdef1234567890abcdef12345678";

const dirs = [];
after(() => {
  for (const dir of dirs) {
    rmSync(dir, { recursive: true, force: true });
  }
});
const scratch = () => {
  const dir = mkdtempSync(join(tmpdir(), "evidence-cli-"));
  dirs.push(dir);
  return dir;
};
const cli = (...args) => spawnSync(process.execPath, [CLI, ...args], { encoding: "utf8" });
const png = () => encodePng({ width: 8, height: 8, data: Buffer.alloc(8 * 8 * 4, 255) });

test("without arguments it prints the usage and exits 2", () => {
  const result = cli();
  assert.equal(result.status, 2);
  assert.match(result.stderr, /usage: node scripts\/publish-evidence\.mjs/);
});

test("an option it does not know is a usage error", () => {
  assert.equal(cli("--nonsense").status, 2);
});

test("--stamp writes this checkout's HEAD into the folder", () => {
  const dir = scratch();
  const result = cli("--stamp", dir);
  assert.equal(result.status, 0, result.stderr);
  const head = execFileSync("git", ["rev-parse", "HEAD"], { cwd: ROOT, encoding: "utf8" }).trim();
  assert.equal(readFileSync(join(dir, STAMP_FILE), "utf8").trim(), head);
});

test("--from reads only the device run's kc__ files; a folder with none is a usage error", () => {
  const dir = scratch();
  writeFileSync(join(dir, "notes.png"), png());
  const result = cli(
    "--ticket",
    "t/1",
    "--pr",
    "1",
    "--head",
    HEAD,
    "--surface",
    "web",
    "--from",
    dir,
  );
  assert.equal(result.status, 2);
  assert.match(result.stderr, /at least one/);
});

test("with a gh that is not signed in it names the fix and exits 3, posting nothing", () => {
  const dir = scratch();
  writeFileSync(join(dir, "kc__flow__01-screen.png"), png());
  writeFileSync(join(dir, STAMP_FILE), `${HEAD}\n`);
  const result = cli(
    "--ticket",
    "t/1",
    "--pr",
    "1",
    "--head",
    HEAD,
    "--surface",
    "web",
    "--from",
    dir,
  );
  assert.equal(result.status, 3, result.stderr);
  assert.match(result.stderr, /gh/);
});

function stampedFolder() {
  const dir = scratch();
  writeFileSync(join(dir, "kc__flow__01-screen.png"), png());
  writeFileSync(join(dir, STAMP_FILE), `${HEAD}\n`);
  return dir;
}
const base = (dir, ...more) => [
  ...["--ticket", "t/1", "--pr", "1", "--head", HEAD, "--from", dir],
  ...more,
];

test("--real-data sends even website evidence to the private route, which then needs its issue", () => {
  const dir = stampedFolder();
  const result = cli(...base(dir, "--surface", "web", "--real-data"));
  assert.equal(result.status, 2);
  assert.match(result.stderr, /private issue/);
});

test("no --surface is an unknown surface, and an unknown surface is private", () => {
  const result = cli(...base(stampedFolder()));
  assert.equal(result.status, 2);
  assert.match(result.stderr, /private issue/);
});

/** A shell with none of the private-issue settings, and no env file unless one is given. */
const PRIVATE_NAMES = [
  "E2E_PRIVATE_REPO",
  "E2E_PRIVATE_ISSUE",
  "EVIDENCE_PRIVATE_REPO",
  "EVIDENCE_PRIVATE_ISSUE",
  "E2E_ENV_FILE",
];
const cleanEnv = (extra = {}) => {
  const env = { ...process.env };
  for (const name of PRIVATE_NAMES) {
    delete env[name];
  }
  return { ...env, E2E_ENV_FILE: join(scratch(), "no.env"), ...extra };
};
const cliWith = (env, ...args) =>
  spawnSync(process.execPath, [CLI, ...args], { encoding: "utf8", env });
const PUBLIC_REPO = JSON.parse(readFileSync(join(ROOT, "factory.config.json"), "utf8")).github
  .ownerRepo;
const envFile = (text) => {
  const path = join(scratch(), ".env");
  writeFileSync(path, text);
  return path;
};

describe("the private issue reaches the command from wherever it is set", () => {
  const app = () => base(stampedFolder(), "--surface", "app");
  // Past usage, gh is not signed in (the offline guard): exit 3.
  const PAST_USAGE = 3;

  test("both flags, nothing in the shell", () => {
    const result = cliWith(cleanEnv(), ...app(), "--private-repo", "o/p", "--private-issue", "5");
    assert.equal(result.status, PAST_USAGE, result.stderr);
  });

  test("only E2E_PRIVATE_* in the shell", () => {
    const result = cliWith(cleanEnv({ E2E_PRIVATE_REPO: "o/p", E2E_PRIVATE_ISSUE: "5" }), ...app());
    assert.equal(result.status, PAST_USAGE, result.stderr);
  });

  test("only EVIDENCE_PRIVATE_* in the shell", () => {
    const result = cliWith(
      cleanEnv({ EVIDENCE_PRIVATE_REPO: "o/p", EVIDENCE_PRIVATE_ISSUE: "5" }),
      ...app(),
    );
    assert.equal(result.status, PAST_USAGE, result.stderr);
  });

  test("empty flags, as a caller that expands an unset variable passes them, fall back to the shell", () => {
    const result = cliWith(
      cleanEnv({ E2E_PRIVATE_REPO: "o/p", E2E_PRIVATE_ISSUE: "5" }),
      ...app(),
      "--private-repo",
      "",
      "--private-issue",
      "",
    );
    assert.equal(result.status, PAST_USAGE, result.stderr);
  });

  test("values only in the env file", () => {
    const file = envFile(["E2E_PRIVATE_REPO=o/p", "E2E_PRIVATE_ISSUE=5", ""].join("\n"));
    const result = cliWith(cleanEnv({ E2E_ENV_FILE: file }), ...app());
    assert.equal(result.status, PAST_USAGE, result.stderr);
  });

  test("a flag wins over the shell; an empty flag lets the shell win", () => {
    const env = cleanEnv({ E2E_PRIVATE_REPO: PUBLIC_REPO, E2E_PRIVATE_ISSUE: "5" });
    const flagged = cliWith(env, ...app(), "--private-repo", "o/p");
    assert.equal(flagged.status, PAST_USAGE, flagged.stderr);
    const empty = cliWith(env, ...app(), "--private-repo", "");
    assert.equal(empty.status, 4, empty.stderr);
    assert.match(empty.stderr, /is the public repository/);
  });

  test("the shell wins over the env file", () => {
    const file = envFile([`E2E_PRIVATE_REPO=${PUBLIC_REPO}`, "E2E_PRIVATE_ISSUE=5", ""].join("\n"));
    const env = cleanEnv({ E2E_ENV_FILE: file, E2E_PRIVATE_REPO: "o/p" });
    assert.equal(cliWith(env, ...app()).status, PAST_USAGE);
    const fileOnly = cliWith(cleanEnv({ E2E_ENV_FILE: file }), ...app());
    assert.equal(fileOnly.status, 4, fileOnly.stderr);
  });

  test("with nothing set it exits 2 and says how to set it", () => {
    const result = cliWith(cleanEnv(), ...app());
    assert.equal(result.status, 2);
    for (const how of [
      "--private-repo",
      "--private-issue",
      "E2E_PRIVATE_REPO",
      "E2E_PRIVATE_ISSUE",
    ]) {
      assert.ok(result.stderr.includes(how), `${how} is not named: ${result.stderr}`);
    }
    assert.match(result.stderr, /\.env|E2E_ENV_FILE/);
  });
});
