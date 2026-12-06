#!/usr/bin/env node
/**
 * The one way in to the private repository (repo-boundary/01). `factory.config.json` names it
 * under `private`; this script fetches it into its local folder, reads files from it, and writes,
 * commits and pushes files to it. Sessions that write at the same time both land: one folder is
 * held by a lock, and a push that loses a race is rebased and pushed again. A real conflict is
 * not resolved for you: the change stays uncommitted in the folder and the reason is printed; the
 * next fetch merges it with conflict markers, and every command says `conflicted` until a commit
 * of the edited file holds no markers. A folder git left half done is refused as `unfinished`
 * (the states are listed at `assertSettled`).
 *
 * Usage:
 *   node scripts/private-home.mjs where
 *   node scripts/private-home.mjs fetch
 *   node scripts/private-home.mjs read <path>
 *   node scripts/private-home.mjs write <path> [--from <file>] -m <message>   (stdin without --from)
 *   node scripts/private-home.mjs commit -m <message> <path>...
 *
 * Paths are relative to the private folder. `KC_PRIVATE_REMOTE` and `KC_PRIVATE_DIR` point the
 * script elsewhere (tests). Exit: 0 done, 1 not done (reason on stderr, labelled `busy`,
 * `unreachable`, `conflict`, `conflicted` or `unfinished`), 2 usage.
 */
import { spawnSync } from "node:child_process";
import {
  closeSync,
  existsSync,
  mkdirSync,
  openSync,
  readFileSync,
  realpathSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, isAbsolute, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const LOCK = "private-home.lock";
const STALE_LOCK_MS = 120_000;
const PUSH_ATTEMPTS = 5;
const MARKERS = /^(<<<<<<<|>>>>>>>)( |$)/m;

class Refusal extends Error {}

/** Where the private repository lives, from the factory settings and the environment. */
export function resolvePrivateHome(config, env) {
  const { repo, branch, folder } = config.private;
  const dir = env.KC_PRIVATE_DIR ?? folder.replace(/^~(?=$|[\\/])/, homedir());
  return {
    repo,
    branch,
    remote: env.KC_PRIVATE_REMOTE ?? `https://github.com/${repo}.git`,
    dir: resolve(dir),
  };
}

export function loadPrivateHome(env = process.env) {
  const root = join(dirname(fileURLToPath(import.meta.url)), "..");
  return resolvePrivateHome(
    JSON.parse(readFileSync(join(root, "factory.config.json"), "utf8")),
    env,
  );
}

function git(cwd, args, timeout) {
  const result = spawnSync("git", args, {
    cwd,
    encoding: "utf8",
    timeout,
    env: { ...process.env, GIT_TERMINAL_PROMPT: "0" },
  });
  if (result.error) return { ok: false, out: "", err: result.error.message };
  return { ok: result.status === 0, out: result.stdout.trim(), err: result.stderr.trim() };
}

function must(cwd, args, timeout) {
  const result = git(cwd, args, timeout);
  if (!result.ok) throw new Refusal(`git ${args[0]} failed: ${result.err || result.out}`);
  return result.out;
}

function sleep(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

/** Runs `work` while this process alone holds the folder. */
function withLock(home, work, waitMs = Number(process.env.KC_PRIVATE_LOCK_WAIT_MS ?? 60_000)) {
  const file = join(home.dir, ".git", LOCK);
  const until = Date.now() + waitMs;
  let fd;
  while (fd === undefined) {
    try {
      fd = openSync(file, "wx");
    } catch (error) {
      if (error.code !== "EEXIST") throw error;
      let age = 0;
      try {
        age = Date.now() - statSync(file).mtimeMs;
      } catch {
        continue;
      }
      if (age > STALE_LOCK_MS) {
        rmSync(file, { force: true });
        continue;
      }
      if (Date.now() > until) {
        throw new Refusal(
          `busy: another session holds ${file}; try again, or remove it if no session is writing`,
        );
      }
      sleep(50 + Math.random() * 100);
    }
  }
  writeFileSync(fd, `${process.pid}\n`);
  closeSync(fd);
  try {
    return work();
  } finally {
    rmSync(file, { force: true });
  }
}

function clone(home, timeout) {
  if (existsSync(join(home.dir, ".git"))) return;
  mkdirSync(dirname(home.dir), { recursive: true });
  must(dirname(home.dir), ["clone", "-q", "--branch", home.branch, home.remote, home.dir], timeout);
}

/**
 * Clones the folder when missing, else rebases it onto the remote branch. Returns the head.
 * `lockWaitMs` bounds the wait for another session's lock (the session start hook keeps it short).
 */
export function sync(home, timeout, lockWaitMs) {
  if (existsSync(join(home.dir, ".git"))) {
    withLock(
      home,
      () => {
        assertSettled(home);
        fetchRemote(home, timeout);
        if (!rebaseOnRemote(home, timeout).ok) {
          throw new Refusal(
            `conflicted: the commits in ${home.dir} that are not on origin/${home.branch} do not rebase onto it; merge them by hand`,
          );
        }
        const left = unmergedPaths(home, timeout);
        if (left.length > 0) throw new Refusal(conflicted(home, left));
      },
      lockWaitMs,
    );
  } else {
    clone(home, timeout);
  }
  return must(home.dir, ["rev-parse", "--short", "HEAD"], timeout);
}

/**
 * Refuses a folder git left half done as `unfinished`: one of the entries below in its `.git`
 * (`rebase-apply` is also what a stopped `git am` leaves), a leftover `index.lock`, or HEAD not on
 * the branch. Each state has its own test. Then refuses conflicts not resolved in `resolving`.
 */
function assertSettled(home, resolving = []) {
  const gitDir = join(home.dir, ".git");
  for (const [entry, operation] of [
    ["rebase-merge", "a rebase"],
    ["rebase-apply", "a rebase"],
    ["MERGE_HEAD", "a merge"],
    ["CHERRY_PICK_HEAD", "a cherry-pick"],
    ["REVERT_HEAD", "a revert"],
  ]) {
    if (existsSync(join(gitDir, entry))) {
      throw new Refusal(
        `unfinished: ${operation} is in progress in ${home.dir}; finish or abort it`,
      );
    }
  }
  if (existsSync(join(gitDir, "index.lock"))) {
    throw new Refusal(
      `unfinished: ${join(gitDir, "index.lock")} exists; another git command is running there, or one stopped and left it (remove it if none runs)`,
    );
  }
  const head = git(home.dir, ["symbolic-ref", "-q", "HEAD"]).out;
  if (head !== `refs/heads/${home.branch}`) {
    throw new Refusal(
      `unfinished: ${home.dir} is on ${head || "a detached HEAD"}, not ${home.branch}; check out ${home.branch} there`,
    );
  }
  const left = [
    ...unmergedPaths(home).filter((path) => !resolving.includes(path)),
    ...resolving.filter((path) => MARKERS.test(readIfThere(join(home.dir, path)))),
  ];
  if (left.length > 0) throw new Refusal(conflicted(home, left));
}

function unmergedPaths(home, timeout) {
  return must(home.dir, ["diff", "--name-only", "--diff-filter=U"], timeout)
    .split("\n")
    .filter(Boolean);
}

function readIfThere(file) {
  return existsSync(file) ? readFileSync(file, "utf8") : "";
}

function conflicted(home, paths) {
  return `conflicted: ${paths.join(", ")} in ${home.dir}: your uncommitted change and origin/${home.branch} changed the same lines, and the file holds conflict markers. Edit it to the text you want, then run \`node scripts/private-home.mjs commit -m <message> ${paths.join(" ")}\`; your change as it was may also be in \`git stash list\` there`;
}

function fetchRemote(home, timeout) {
  const fetched = git(
    home.dir,
    ["fetch", "-q", home.remote, `+refs/heads/${home.branch}:refs/remotes/origin/${home.branch}`],
    timeout,
  );
  if (!fetched.ok) {
    throw new Refusal(`unreachable: cannot fetch ${home.remote}: ${fetched.err || fetched.out}`);
  }
}

/** Rebases onto the fetched branch, carrying uncommitted changes along; aborts when it fails. */
function rebaseOnRemote(home, timeout) {
  const rebase = git(home.dir, ["rebase", "-q", "--autostash", `origin/${home.branch}`], timeout);
  if (!rebase.ok) git(home.dir, ["rebase", "--abort"], timeout);
  return rebase;
}

/** The file system's spelling of `full`: its deepest existing part resolved, the rest as given. */
function realLocation(full) {
  const rest = [];
  for (let at = full; ; at = dirname(at)) {
    try {
      return join(realpathSync.native(at), ...rest);
    } catch (error) {
      if (dirname(at) === at || !["ENOENT", "ENOTDIR"].includes(error.code)) throw error;
      rest.unshift(basename(at));
    }
  }
}

/** Whether `child` is `parent` or lies in it. */
function within(parent, child) {
  const rel = relative(parent, child);
  return !rel.startsWith("..") && !isAbsolute(rel);
}

/** Checks where `path` resolves on disk, so names compare the way the file system does. */
function insidePath(home, path) {
  const root = realpathSync.native(home.dir);
  const full = realLocation(resolve(home.dir, path));
  if (full === root || !within(root, full) || within(join(root, ".git"), full)) {
    throw new UsageError(`${path} lies outside ${home.dir}`);
  }
  return { full, rel: relative(root, full).split("\\").join("/") };
}

class UsageError extends Error {}

function read(home, path) {
  clone(home);
  const { full } = insidePath(home, path);
  sync(home);
  return readFileSync(full, "utf8");
}

/** Commits `paths` and pushes; rebases and retries when another session pushed first. */
function commit(home, paths, message) {
  clone(home);
  const files = paths.map((path) => insidePath(home, path).rel);
  return withLock(home, () => commitAndPush(home, files, message));
}

function commitAndPush(home, files, message) {
  assertSettled(home, files);
  must(home.dir, ["add", "--", ...files]);
  if (git(home.dir, ["diff", "--cached", "--quiet"]).ok)
    throw new Refusal(`nothing to commit in ${files.join(", ")}`);
  must(home.dir, ["commit", "-q", "-m", message, "--", ...files]);
  const undo = () => must(home.dir, ["reset", "-q", "--mixed", "HEAD~1"]);
  for (let attempt = 1; ; attempt++) {
    try {
      fetchRemote(home);
    } catch (error) {
      undo();
      throw new Refusal(`${error.message}; your change is uncommitted in ${home.dir}`);
    }
    const rebase = rebaseOnRemote(home);
    if (!rebase.ok) {
      undo();
      throw new Refusal(
        `conflict: ${files.join(", ")} changed on origin/${home.branch} since your copy; your change is uncommitted in ${home.dir}. Run \`node scripts/private-home.mjs fetch\` to merge it with conflict markers, edit them, and commit again. (${rebase.err || rebase.out})`,
      );
    }
    const left = unmergedPaths(home);
    const push = git(home.dir, ["push", "-q", home.remote, `HEAD:refs/heads/${home.branch}`]);
    const head = must(home.dir, ["rev-parse", "--short", "HEAD"]);
    if (left.length > 0) {
      const landed = push.ok
        ? `pushed ${files.join(", ")} at ${head}`
        : `${files.join(", ")} committed at ${head} in the folder, not pushed: ${push.err}`;
      throw new Refusal(`${conflicted(home, left)}. (${landed})`);
    }
    if (push.ok) return head;
    if (attempt === PUSH_ATTEMPTS) throw new Refusal(`push failed ${attempt} times: ${push.err}`);
    sleep(100 * attempt + Math.random() * 200);
  }
}

function write(home, path, text, message) {
  clone(home);
  const { full, rel } = insidePath(home, path);
  return withLock(home, () => {
    mkdirSync(dirname(full), { recursive: true });
    writeFileSync(full, text);
    return commitAndPush(home, [rel], message);
  });
}

function main(argv) {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: { message: { type: "string", short: "m" }, from: { type: "string" } },
  });
  const [command, ...rest] = positionals;
  const home = loadPrivateHome();
  switch (command) {
    case "where":
      return `${home.dir}\n`;
    case "fetch":
      return `private repository ${home.repo} at ${home.dir}, up to date at ${sync(home)}\n`;
    case "read":
      if (rest.length !== 1) throw new UsageError("read takes one path");
      return read(home, rest[0]);
    case "write": {
      if (rest.length !== 1 || !values.message)
        throw new UsageError("write takes one path and -m <message>");
      const text = readFileSync(values.from ?? 0, "utf8");
      return `pushed ${rest[0]} to ${home.repo} at ${write(home, rest[0], text, values.message)}\n`;
    }
    case "commit":
      if (rest.length === 0 || !values.message)
        throw new UsageError("commit takes -m <message> and paths");
      return `pushed ${rest.join(", ")} to ${home.repo} at ${commit(home, rest, values.message)}\n`;
    default:
      throw new UsageError(
        "usage: private-home.mjs where | fetch | read <path> | write <path> [--from <file>] -m <message> | commit -m <message> <path>...",
      );
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    process.stdout.write(main(process.argv.slice(2)));
  } catch (error) {
    process.stderr.write(`${error.message}\n`);
    process.exitCode =
      error instanceof UsageError || error.code?.startsWith?.("ERR_PARSE_ARGS") ? 2 : 1;
  }
}
