/** harness-v2/43: the command line of scripts/publish-evidence.mjs, run as a process. */
import "./offline-github.mjs";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, test } from "node:test";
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

test("the private issue is given as options or as environment, and either gets past usage", () => {
  const options = cli(
    ...base(stampedFolder(), "--surface", "app", "--private-repo", "o/p", "--private-issue", "5"),
  );
  assert.equal(options.status, 3, options.stderr);
  const fromEnv = spawnSync(process.execPath, [CLI, ...base(stampedFolder(), "--surface", "app")], {
    encoding: "utf8",
    env: { ...process.env, EVIDENCE_PRIVATE_REPO: "o/p", EVIDENCE_PRIVATE_ISSUE: "5" },
  });
  assert.equal(fromEnv.status, 3, fromEnv.stderr);
});
