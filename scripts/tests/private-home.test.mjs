import "./offline-github.mjs";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { dirname, isAbsolute, join, relative, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { resolvePrivateHome } from "../private-home.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const SCRIPT = join(ROOT, "scripts", "private-home.mjs");
const IDENTITY = {
  GIT_AUTHOR_NAME: "test",
  GIT_AUTHOR_EMAIL: "test@example.invalid",
  GIT_COMMITTER_NAME: "test",
  GIT_COMMITTER_EMAIL: "test@example.invalid",
};

function git(cwd, ...args) {
  const result = spawnSync("git", args, {
    cwd,
    encoding: "utf8",
    env: { ...process.env, ...IDENTITY },
  });
  assert.equal(result.status, 0, `git ${args.join(" ")}: ${result.stderr}`);
  return result.stdout.trim();
}

/** A bare repository on `main` with one commit holding `notes/a.md` and `notes/b.md`. */
function bareRepo() {
  const root = mkdtempSync(join(tmpdir(), "private-home-"));
  const bare = join(root, "remote.git");
  git(root, "init", "-q", "--bare", "-b", "main", bare);
  const seed = join(root, "seed");
  git(root, "clone", "-q", bare, seed);
  mkdirSync(join(seed, "notes"));
  writeFileSync(join(seed, "notes", "a.md"), "one\ntwo\nthree\n");
  writeFileSync(join(seed, "notes", "b.md"), "first\n");
  git(seed, "add", ".");
  git(seed, "commit", "-q", "-m", "seed");
  git(seed, "push", "-q", "origin", "HEAD:main");
  return { root, bare, seed };
}

function homeEnv(bare, dir) {
  return { ...process.env, ...IDENTITY, KC_PRIVATE_REMOTE: bare, KC_PRIVATE_DIR: dir };
}

function cli(env, ...args) {
  const result = spawnSync(process.execPath, [SCRIPT, ...args], { encoding: "utf8", env });
  return { code: result.status, out: result.stdout, err: result.stderr };
}

function cliAsync(env, ...args) {
  return new Promise((done) => {
    const child = spawn(process.execPath, [SCRIPT, ...args], { env });
    let out = "";
    let err = "";
    child.stdout.on("data", (chunk) => (out += chunk));
    child.stderr.on("data", (chunk) => (err += chunk));
    child.on("close", (code) => done({ code, out, err }));
  });
}

function remoteFile(bare, path) {
  return spawnSync("git", ["--git-dir", bare, "show", `main:${path}`], { encoding: "utf8" }).stdout;
}

function inside(child, parent) {
  const rel = relative(resolve(parent), resolve(child));
  return rel === "" || (!rel.startsWith("..") && !isAbsolute(rel));
}

test("the settings name the private repository and a folder outside the checkout and every worktree", () => {
  const config = JSON.parse(readFileSync(join(ROOT, "factory.config.json"), "utf8"));
  const home = resolvePrivateHome(config, {});
  assert.equal(home.repo, "KitCollective/kit-collective-private");
  assert.equal(home.remote, "https://github.com/KitCollective/kit-collective-private.git");
  assert.equal(home.branch, "main");
  assert.equal(home.dir, join(homedir(), "kit-collective-private"));
  const worktrees = git(ROOT, "worktree", "list", "--porcelain")
    .split("\n")
    .filter((line) => line.startsWith("worktree "))
    .map((line) => line.slice("worktree ".length));
  assert.ok(worktrees.length > 0);
  for (const tree of [ROOT, ...worktrees]) {
    assert.ok(!inside(home.dir, tree), `${home.dir} lies inside ${tree}`);
    assert.ok(!inside(tree, home.dir), `${tree} lies inside ${home.dir}`);
  }
});

test("the environment may point the script at another repository and folder", () => {
  const config = JSON.parse(readFileSync(join(ROOT, "factory.config.json"), "utf8"));
  const home = resolvePrivateHome(config, {
    KC_PRIVATE_REMOTE: "/x/remote.git",
    KC_PRIVATE_DIR: "/y/home",
  });
  assert.equal(home.remote, "/x/remote.git");
  assert.equal(home.dir, resolve("/y/home"));
});

test("fetch clones a missing folder and says where it is", () => {
  const { root, bare } = bareRepo();
  const dir = join(root, "home");
  const result = cli(homeEnv(bare, dir), "fetch");
  assert.equal(result.code, 0, result.err);
  assert.ok(existsSync(join(dir, "notes", "a.md")));
  assert.match(result.out, new RegExp(`${dir.replace(/[\\]/g, "\\\\")}`));
});

test("fetch brings an existing folder up to date", () => {
  const { root, bare, seed } = bareRepo();
  const dir = join(root, "home");
  assert.equal(cli(homeEnv(bare, dir), "fetch").code, 0);
  writeFileSync(join(seed, "notes", "c.md"), "later\n");
  git(seed, "add", ".");
  git(seed, "commit", "-q", "-m", "later");
  git(seed, "push", "-q", "origin", "HEAD:main");
  const result = cli(homeEnv(bare, dir), "fetch");
  assert.equal(result.code, 0, result.err);
  assert.equal(readFileSync(join(dir, "notes", "c.md"), "utf8").trim(), "later");
});

test("read prints a file as it is on the remote", () => {
  const { root, bare, seed } = bareRepo();
  const dir = join(root, "home");
  assert.equal(cli(homeEnv(bare, dir), "fetch").code, 0);
  writeFileSync(join(seed, "notes", "b.md"), "changed\n");
  git(seed, "commit", "-q", "-am", "change");
  git(seed, "push", "-q", "origin", "HEAD:main");
  const result = cli(homeEnv(bare, dir), "read", "notes/b.md");
  assert.equal(result.code, 0, result.err);
  assert.equal(result.out.trim(), "changed");
});

test("read refuses a path outside the folder", () => {
  const { root, bare } = bareRepo();
  const result = cli(homeEnv(bare, join(root, "home")), "read", "../seed/notes/a.md");
  assert.equal(result.code, 2);
  assert.match(result.err, /outside/);
});

test("write commits and pushes a file", () => {
  const { root, bare } = bareRepo();
  const source = join(root, "text.md");
  writeFileSync(source, "new text\n");
  const result = cli(
    homeEnv(bare, join(root, "home")),
    "write",
    "notes/new.md",
    "--from",
    source,
    "-m",
    "add new",
  );
  assert.equal(result.code, 0, result.err);
  assert.equal(remoteFile(bare, "notes/new.md").trim(), "new text");
  assert.equal(git(root, "--git-dir", bare, "log", "-1", "--format=%s", "main"), "add new");
});

test("commit pushes files edited in the folder", () => {
  const { root, bare } = bareRepo();
  const dir = join(root, "home");
  assert.equal(cli(homeEnv(bare, dir), "fetch").code, 0);
  writeFileSync(join(dir, "notes", "a.md"), "edited\n");
  const result = cli(homeEnv(bare, dir), "commit", "-m", "edit a", "notes/a.md");
  assert.equal(result.code, 0, result.err);
  assert.equal(remoteFile(bare, "notes/a.md").trim(), "edited");
});

test("two sessions on two machines writing different files at the same time both land", async () => {
  const { root, bare } = bareRepo();
  const one = join(root, "one");
  const two = join(root, "two");
  assert.equal(cli(homeEnv(bare, one), "fetch").code, 0);
  assert.equal(cli(homeEnv(bare, two), "fetch").code, 0);
  writeFileSync(join(one, "notes", "a.md"), "from one\n");
  writeFileSync(join(two, "notes", "b.md"), "from two\n");
  const results = await Promise.all([
    cliAsync(homeEnv(bare, one), "commit", "-m", "one", "notes/a.md"),
    cliAsync(homeEnv(bare, two), "commit", "-m", "two", "notes/b.md"),
  ]);
  assert.deepEqual(
    results.map((r) => r.code),
    [0, 0],
    results.map((r) => r.err).join("\n"),
  );
  assert.equal(remoteFile(bare, "notes/a.md").trim(), "from one");
  assert.equal(remoteFile(bare, "notes/b.md").trim(), "from two");
});

test("two sessions sharing one folder writing at the same time both land", async () => {
  const { root, bare } = bareRepo();
  const dir = join(root, "home");
  assert.equal(cli(homeEnv(bare, dir), "fetch").code, 0);
  const sources = ["x", "y", "z"].map((name) => {
    const file = join(root, `${name}.md`);
    writeFileSync(file, `${name}\n`);
    return file;
  });
  const results = await Promise.all(
    sources.map((file, i) =>
      cliAsync(homeEnv(bare, dir), "write", `notes/w${i}.md`, "--from", file, "-m", `w${i}`),
    ),
  );
  assert.deepEqual(
    results.map((r) => r.code),
    [0, 0, 0],
    results.map((r) => r.err).join("\n"),
  );
  for (const [i, name] of ["x", "y", "z"].entries()) {
    assert.equal(remoteFile(bare, `notes/w${i}.md`).trim(), name);
  }
});

test("two sessions changing the same lines: one lands, the other is told why and keeps its change", async () => {
  const { root, bare } = bareRepo();
  const one = join(root, "one");
  const two = join(root, "two");
  assert.equal(cli(homeEnv(bare, one), "fetch").code, 0);
  assert.equal(cli(homeEnv(bare, two), "fetch").code, 0);
  writeFileSync(join(one, "notes", "a.md"), "one\nTWO BY ONE\nthree\n");
  writeFileSync(join(two, "notes", "a.md"), "one\nTWO BY TWO\nthree\n");
  const results = await Promise.all([
    cliAsync(homeEnv(bare, one), "commit", "-m", "one", "notes/a.md"),
    cliAsync(homeEnv(bare, two), "commit", "-m", "two", "notes/a.md"),
  ]);
  const codes = results.map((r) => r.code).sort();
  assert.deepEqual(codes, [0, 1], results.map((r) => r.err).join("\n"));
  const loser =
    results[0].code === 1 ? { result: results[0], dir: one } : { result: results[1], dir: two };
  assert.match(loser.result.err, /conflict/);
  assert.match(loser.result.err, /notes\/a\.md/);
  const landed = remoteFile(bare, "notes/a.md");
  assert.ok(/TWO BY (ONE|TWO)/.test(landed));
  const kept = readFileSync(join(loser.dir, "notes", "a.md"), "utf8");
  assert.ok(/TWO BY (ONE|TWO)/.test(kept));
  assert.notEqual(kept.replace(/\r/g, ""), landed.replace(/\r/g, ""));
  assert.equal(git(loser.dir, "status", "--porcelain", "--", "notes/a.md"), "M notes/a.md");
  assert.equal(git(loser.dir, "log", "-1", "--format=%s"), "seed");
});

test("a folder held by another session past the wait is reported as busy", () => {
  const { root, bare } = bareRepo();
  const dir = join(root, "home");
  assert.equal(cli(homeEnv(bare, dir), "fetch").code, 0);
  writeFileSync(join(dir, ".git", "private-home.lock"), `${process.pid}\n`);
  const source = join(root, "t.md");
  writeFileSync(source, "t\n");
  const env = { ...homeEnv(bare, dir), KC_PRIVATE_LOCK_WAIT_MS: "300" };
  const result = cli(env, "write", "notes/t.md", "--from", source, "-m", "t");
  assert.equal(result.code, 1);
  assert.match(result.err, /busy/);
  assert.equal(remoteFile(bare, "notes/t.md"), "");
});
