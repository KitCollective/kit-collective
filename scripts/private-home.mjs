#!/usr/bin/env node
/**
 * The one way in to the private repository (repo-boundary/01). `factory.config.json` names it
 * under `private`; this script fetches it into its local folder, reads files from it, and writes,
 * commits and pushes files to it. Sessions that write at the same time both land: one folder is
 * held by a lock, and a push that loses a race is rebased and pushed again. A real conflict is
 * not resolved for you: the change stays uncommitted in the folder and the reason is printed.
 *
 * Usage:
 *   node scripts/private-home.mjs where
 *   node scripts/private-home.mjs fetch
 *   node scripts/private-home.mjs read <path>
 *   node scripts/private-home.mjs write <path> [--from <file>] -m <message>   (stdin without --from)
 *   node scripts/private-home.mjs commit -m <message> <path>...
 *
 * Paths are relative to the private folder. `KC_PRIVATE_REMOTE` and `KC_PRIVATE_DIR` point the
 * script elsewhere (tests). Exit: 0 done, 1 not done (reason on stderr), 2 usage.
 */
import { spawnSync } from "node:child_process";
import {
  closeSync,
  existsSync,
  mkdirSync,
  openSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { dirname, isAbsolute, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const LOCK = "private-home.lock";
const STALE_LOCK_MS = 120_000;
const PUSH_ATTEMPTS = 5;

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
function withLock(home, work) {
  const file = join(home.dir, ".git", LOCK);
  const waitMs = Number(process.env.KC_PRIVATE_LOCK_WAIT_MS ?? 60_000);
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

/** Clones the folder when missing, else rebases it onto the remote branch. Returns the head. */
export function sync(home, timeout) {
  if (!existsSync(join(home.dir, ".git"))) {
    mkdirSync(dirname(home.dir), { recursive: true });
    must(
      dirname(home.dir),
      ["clone", "-q", "--branch", home.branch, home.remote, home.dir],
      timeout,
    );
  } else {
    withLock(home, () => rebaseOnRemote(home, timeout));
  }
  return must(home.dir, ["rev-parse", "--short", "HEAD"], timeout);
}

function rebaseOnRemote(home, timeout) {
  must(
    home.dir,
    ["fetch", "-q", home.remote, `+refs/heads/${home.branch}:refs/remotes/origin/${home.branch}`],
    timeout,
  );
  const rebase = git(home.dir, ["rebase", "-q", "--autostash", `origin/${home.branch}`], timeout);
  if (!rebase.ok) {
    git(home.dir, ["rebase", "--abort"], timeout);
    throw new Refusal(`cannot rebase onto origin/${home.branch}: ${rebase.err || rebase.out}`);
  }
}

function insidePath(home, path) {
  const full = resolve(home.dir, path);
  const rel = relative(home.dir, full);
  if (rel === "" || rel.startsWith("..") || isAbsolute(rel) || rel.split(/[\\/]/)[0] === ".git") {
    throw new UsageError(`${path} lies outside ${home.dir}`);
  }
  return { full, rel: rel.split("\\").join("/") };
}

class UsageError extends Error {}

function read(home, path) {
  const { full } = insidePath(home, path);
  sync(home);
  return readFileSync(full, "utf8");
}

/** Commits `paths` and pushes; rebases and retries when another session pushed first. */
function commit(home, paths, message) {
  const files = paths.map((path) => insidePath(home, path).rel);
  if (!existsSync(join(home.dir, ".git"))) sync(home);
  return withLock(home, () => commitAndPush(home, files, message));
}

function commitAndPush(home, files, message) {
  must(home.dir, ["add", "--", ...files]);
  if (git(home.dir, ["diff", "--cached", "--quiet"]).ok)
    throw new Refusal(`nothing to commit in ${files.join(", ")}`);
  must(home.dir, ["commit", "-q", "-m", message, "--", ...files]);
  for (let attempt = 1; ; attempt++) {
    try {
      rebaseOnRemote(home);
    } catch (error) {
      must(home.dir, ["reset", "-q", "--mixed", "HEAD~1"]);
      throw new Refusal(
        `conflict: ${files.join(", ")} changed on origin/${home.branch} since your copy; your change is uncommitted in ${home.dir}. Merge it by hand and commit again. (${error.message})`,
      );
    }
    const push = git(home.dir, ["push", "-q", home.remote, `HEAD:refs/heads/${home.branch}`]);
    if (push.ok) return must(home.dir, ["rev-parse", "--short", "HEAD"]);
    if (attempt === PUSH_ATTEMPTS) throw new Refusal(`push failed ${attempt} times: ${push.err}`);
    sleep(100 * attempt + Math.random() * 200);
  }
}

function write(home, path, text, message) {
  const { full, rel } = insidePath(home, path);
  if (!existsSync(join(home.dir, ".git"))) sync(home);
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
