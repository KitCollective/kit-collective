import "./offline-github.mjs";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  statSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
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
  // Resolved, so a path is compared where it lies and not through a linked temp folder (macOS).
  const root = realpathSync.native(mkdtempSync(join(tmpdir(), "private-home-")));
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

/** Runs the same-lines conflict one after the other: `one` lands, `two` is told why. */
function conflictInTwo() {
  const { root, bare, seed } = bareRepo();
  const one = join(root, "one");
  const two = join(root, "two");
  assert.equal(cli(homeEnv(bare, one), "fetch").code, 0);
  assert.equal(cli(homeEnv(bare, two), "fetch").code, 0);
  writeFileSync(join(one, "notes", "a.md"), "one\nTWO BY ONE\nthree\n");
  writeFileSync(join(two, "notes", "a.md"), "one\nTWO BY TWO\nthree\n");
  assert.equal(cli(homeEnv(bare, one), "commit", "-m", "one", "notes/a.md").code, 0);
  const lost = cli(homeEnv(bare, two), "commit", "-m", "two", "notes/a.md");
  assert.equal(lost.code, 1);
  assert.match(lost.err, /conflict/);
  return { root, bare, seed, one, two };
}

const MARKERS = /^(<<<<<<<|>>>>>>>) /m;

test("after a conflict the next fetch says the folder is conflicted, and a commit never pushes conflict markers", () => {
  const { bare, two } = conflictInTwo();
  const env = homeEnv(bare, two);
  for (let round = 0; round < 2; round++) {
    const fetched = cli(env, "fetch");
    assert.equal(fetched.code, 1, fetched.out);
    assert.doesNotMatch(fetched.out, /up to date/);
    assert.match(fetched.err, /^conflicted: .*notes\/a\.md/);
  }
  const committed = cli(env, "commit", "-m", "two again", "notes/a.md");
  assert.equal(committed.code, 1, committed.out);
  assert.match(committed.err, /^conflicted: .*notes\/a\.md/);
  assert.doesNotMatch(remoteFile(bare, "notes/a.md"), MARKERS);
  assert.match(remoteFile(bare, "notes/a.md"), /TWO BY ONE/);
  writeFileSync(join(two, "notes", "b.md"), "other\n");
  const other = cli(env, "commit", "-m", "other", "notes/b.md");
  assert.equal(other.code, 1, other.out);
  assert.match(other.err, /^conflicted: .*notes\/a\.md/);
  assert.equal(remoteFile(bare, "notes/b.md").trim(), "first");
});

test("a conflict resolved in the file lands with the next commit", () => {
  const { bare, two } = conflictInTwo();
  const env = homeEnv(bare, two);
  assert.equal(cli(env, "fetch").code, 1);
  assert.match(readFileSync(join(two, "notes", "a.md"), "utf8"), /TWO BY TWO/);
  writeFileSync(join(two, "notes", "a.md"), "one\nTWO BY BOTH\nthree\n");
  const committed = cli(env, "commit", "-m", "both", "notes/a.md");
  assert.equal(committed.code, 0, committed.err);
  assert.equal(remoteFile(bare, "notes/a.md"), "one\nTWO BY BOTH\nthree\n");
  const fetched = cli(env, "fetch");
  assert.equal(fetched.code, 0, fetched.err);
  assert.match(fetched.out, /up to date/);
});

/** Puts the folder in a state git left half done; each must be refused, never read as success. */
const UNFINISHED = {
  "a rebase in progress": (dir, seed) => {
    writeFileSync(join(seed, "notes", "a.md"), "one\nSEED\nthree\n");
    git(seed, "commit", "-q", "-am", "seed side");
    git(seed, "push", "-q", "origin", "HEAD:main");
    writeFileSync(join(dir, "notes", "a.md"), "one\nLOCAL\nthree\n");
    git(dir, "commit", "-q", "-am", "local side");
    git(dir, "fetch", "-q");
    spawnSync("git", ["rebase", "origin/main"], { cwd: dir, env: { ...process.env, ...IDENTITY } });
    assert.ok(
      existsSync(join(dir, ".git", "rebase-merge")) ||
        existsSync(join(dir, ".git", "rebase-apply")),
    );
  },
  "a merge in progress": (dir, seed) => {
    writeFileSync(join(seed, "notes", "a.md"), "one\nSEED\nthree\n");
    git(seed, "commit", "-q", "-am", "seed side");
    git(seed, "push", "-q", "origin", "HEAD:main");
    writeFileSync(join(dir, "notes", "a.md"), "one\nLOCAL\nthree\n");
    git(dir, "commit", "-q", "-am", "local side");
    git(dir, "fetch", "-q");
    spawnSync("git", ["merge", "origin/main"], { cwd: dir, env: { ...process.env, ...IDENTITY } });
    assert.ok(existsSync(join(dir, ".git", "MERGE_HEAD")));
  },
  "a detached HEAD": (dir) => git(dir, "checkout", "-q", "--detach"),
  "another branch checked out": (dir) => git(dir, "checkout", "-q", "-b", "side"),
  "a stale index lock": (dir) => writeFileSync(join(dir, ".git", "index.lock"), ""),
  // The four below keep HEAD on main, so the refusal can only come from the state's own entry.
  "rebase-merge and HEAD back on main": (dir, seed) => {
    conflictingSides(dir, seed);
    run(dir, "rebase", "--merge", "origin/main");
    git(dir, "symbolic-ref", "HEAD", "refs/heads/main");
    assertOnlyState(dir, "rebase-merge");
  },
  "rebase-apply from a stopped git am": (dir, seed) => {
    conflictingSides(dir, seed);
    writeFileSync(join(dir, "seed.patch"), git(seed, "format-patch", "-1", "--stdout") + "\n");
    run(dir, "am", "seed.patch");
    assertOnlyState(dir, "rebase-apply");
  },
  CHERRY_PICK_HEAD: (dir, seed) => {
    conflictingSides(dir, seed);
    run(dir, "cherry-pick", "origin/main");
    assertOnlyState(dir, "CHERRY_PICK_HEAD");
  },
  REVERT_HEAD: (dir) => {
    writeFileSync(join(dir, "notes", "a.md"), "one\nFIRST\nthree\n");
    git(dir, "commit", "-q", "-am", "first");
    writeFileSync(join(dir, "notes", "a.md"), "one\nSECOND\nthree\n");
    git(dir, "commit", "-q", "-am", "second");
    run(dir, "revert", "--no-edit", "HEAD~1");
    assertOnlyState(dir, "REVERT_HEAD");
  },
};

/** Origin and the folder each commit a different second line of notes/a.md; the folder has fetched. */
function conflictingSides(dir, seed) {
  writeFileSync(join(seed, "notes", "a.md"), "one\nSEED\nthree\n");
  git(seed, "commit", "-q", "-am", "seed side");
  git(seed, "push", "-q", "origin", "HEAD:main");
  writeFileSync(join(dir, "notes", "a.md"), "one\nLOCAL\nthree\n");
  git(dir, "commit", "-q", "-am", "local side");
  git(dir, "fetch", "-q");
}

/** Runs a git command that is expected to stop half done, so its exit is not checked. */
function run(dir, ...args) {
  spawnSync("git", args, { cwd: dir, env: { ...process.env, ...IDENTITY } });
}

/** `entry` is in the folder's .git, HEAD is on main, and no other half-done state is there. */
function assertOnlyState(dir, entry) {
  const states = ["rebase-merge", "rebase-apply", "MERGE_HEAD", "CHERRY_PICK_HEAD", "REVERT_HEAD"];
  assert.deepEqual(
    states.filter((name) => existsSync(join(dir, ".git", name))),
    [entry],
  );
  assert.equal(git(dir, "symbolic-ref", "HEAD"), "refs/heads/main");
  assert.ok(!existsSync(join(dir, ".git", "index.lock")));
}

for (const [state, enter] of Object.entries(UNFINISHED)) {
  test(`a folder with ${state} is refused by fetch, read, write and commit`, () => {
    const { root, bare, seed } = bareRepo();
    const dir = join(root, "home");
    const env = homeEnv(bare, dir);
    assert.equal(cli(env, "fetch").code, 0);
    enter(dir, seed);
    const pushed = git(root, "--git-dir", bare, "rev-parse", "main");
    const source = join(root, "t.md");
    writeFileSync(source, "t\n");
    writeFileSync(join(dir, "notes", "b.md"), "edited\n");
    for (const args of [
      ["fetch"],
      ["read", "notes/b.md"],
      ["write", "notes/t.md", "--from", source, "-m", "t"],
      ["commit", "-m", "b", "notes/b.md"],
    ]) {
      const result = cli(env, ...args);
      assert.equal(result.code, 1, `${args[0]}: ${result.out}`);
      assert.doesNotMatch(result.out, /up to date|pushed/);
      assert.match(result.err, /^unfinished: /, `${args[0]}: ${result.err}`);
    }
    assert.equal(git(root, "--git-dir", bare, "rev-parse", "main"), pushed);
  });
}

test("a lock left behind by a session that stopped is taken over", () => {
  const { root, bare } = bareRepo();
  const dir = join(root, "home");
  assert.equal(cli(homeEnv(bare, dir), "fetch").code, 0);
  const lock = join(dir, ".git", "private-home.lock");
  writeFileSync(lock, "99999\n");
  const old = new Date(Date.now() - 10 * 60_000);
  utimesSync(lock, old, old);
  const source = join(root, "t.md");
  writeFileSync(source, "t\n");
  const env = { ...homeEnv(bare, dir), KC_PRIVATE_LOCK_WAIT_MS: "300" };
  const result = cli(env, "write", "notes/t.md", "--from", source, "-m", "t");
  assert.equal(result.code, 0, result.err);
  assert.equal(remoteFile(bare, "notes/t.md").trim(), "t");
});

test("an uncommitted edit to another file survives fetch and commit while origin moves on", () => {
  const { root, bare, seed } = bareRepo();
  const dir = join(root, "home");
  const env = homeEnv(bare, dir);
  assert.equal(cli(env, "fetch").code, 0);
  writeFileSync(join(dir, "notes", "b.md"), "draft\n");
  const advance = (name) => {
    writeFileSync(join(seed, "notes", name), `${name}\n`);
    git(seed, "add", ".");
    git(seed, "commit", "-q", "-m", name);
    git(seed, "push", "-q", "origin", "HEAD:main");
  };
  advance("c.md");
  const fetched = cli(env, "fetch");
  assert.equal(fetched.code, 0, fetched.err);
  assert.equal(readFileSync(join(dir, "notes", "c.md"), "utf8").trim(), "c.md");
  advance("d.md");
  writeFileSync(join(dir, "notes", "a.md"), "edited\n");
  const committed = cli(env, "commit", "-m", "edit a", "notes/a.md");
  assert.equal(committed.code, 0, committed.err);
  assert.equal(remoteFile(bare, "notes/a.md").trim(), "edited");
  assert.equal(remoteFile(bare, "notes/d.md").trim(), "d.md");
  assert.equal(readFileSync(join(dir, "notes", "b.md"), "utf8").replace(/\r/g, ""), "draft\n");
  assert.equal(remoteFile(bare, "notes/b.md").trim(), "first");
});

/** Every spelling of `name` in `parent` that the file system opens as the same entry. */
function spellingsOfSameEntry(parent, name) {
  const id = (path) => {
    const stat = statSync(path, { bigint: true });
    return `${stat.dev}:${stat.ino}`;
  };
  const target = id(join(parent, name));
  const toggled = [...name].map((c) => (c === c.toLowerCase() ? c.toUpperCase() : c.toLowerCase()));
  const candidates = new Set([name, toggled.join(""), name.toUpperCase(), `${name}.`, `${name} `]);
  for (let i = 0; i < name.length; i++) {
    candidates.add(name.slice(0, i) + toggled[i] + name.slice(i + 1));
  }
  return [...candidates].filter((spelling) => {
    try {
      return id(join(parent, spelling)) === target;
    } catch {
      return false;
    }
  });
}

test("read and write refuse the folder's own git directory, in every spelling the file system takes", () => {
  const { root, bare } = bareRepo();
  const dir = join(root, "home");
  const env = homeEnv(bare, dir);
  assert.equal(cli(env, "fetch").code, 0);
  const spellings = spellingsOfSameEntry(dir, ".git");
  assert.ok(spellings.includes(".git"));
  const source = join(root, "t.md");
  writeFileSync(source, "t\n");
  for (const spelling of spellings) {
    const read = cli(env, "read", `${spelling}/config`);
    assert.equal(read.code, 2, `${spelling}: ${read.out}`);
    assert.match(read.err, /outside/);
    const written = cli(env, "write", `${spelling}/hooks/note`, "--from", source, "-m", "x");
    assert.equal(written.code, 2, `${spelling}: ${written.out}`);
    assert.ok(!existsSync(join(dir, ".git", "hooks", "note")));
    const nested = cli(env, "read", `notes/../${spelling}/config`);
    assert.equal(nested.code, 2, `${spelling}: ${nested.out}`);
  }
});

test("a remote that cannot be reached is reported as unreachable, not as a conflict", () => {
  const { root, bare } = bareRepo();
  const dir = join(root, "home");
  assert.equal(cli(homeEnv(bare, dir), "fetch").code, 0);
  writeFileSync(join(dir, "notes", "a.md"), "offline\n");
  const env = { ...homeEnv(join(root, "missing.git"), dir) };
  const result = cli(env, "commit", "-m", "offline", "notes/a.md");
  assert.equal(result.code, 1);
  assert.match(result.err, /^unreachable: /);
  assert.doesNotMatch(result.err, /conflict/);
  assert.equal(git(dir, "status", "--porcelain", "--", "notes/a.md"), "M notes/a.md");
  assert.equal(git(dir, "log", "-1", "--format=%s"), "seed");
  const fetched = cli(env, "fetch");
  assert.equal(fetched.code, 1);
  assert.match(fetched.err, /^unreachable: /);
});

test("a commit that lands while another uncommitted file meets the same lines on origin says conflicted", () => {
  const { root, bare, seed } = bareRepo();
  const dir = join(root, "home");
  const env = homeEnv(bare, dir);
  assert.equal(cli(env, "fetch").code, 0);
  writeFileSync(join(seed, "notes", "b.md"), "first by seed\n");
  git(seed, "commit", "-q", "-am", "seed b");
  git(seed, "push", "-q", "origin", "HEAD:main");
  writeFileSync(join(dir, "notes", "b.md"), "first by home\n");
  writeFileSync(join(dir, "notes", "a.md"), "edited\n");
  const result = cli(env, "commit", "-m", "edit a", "notes/a.md");
  assert.equal(result.code, 1, result.out);
  assert.match(result.err, /^conflicted: .*notes\/b\.md/);
  assert.match(result.err, /pushed notes\/a\.md/);
  assert.equal(remoteFile(bare, "notes/a.md").trim(), "edited");
  assert.equal(remoteFile(bare, "notes/b.md").trim(), "first by seed");
  assert.equal(cli(env, "fetch").code, 1);
});
