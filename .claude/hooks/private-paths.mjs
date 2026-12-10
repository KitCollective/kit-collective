#!/usr/bin/env node
// Private material stays out of the public repository (repo-boundary/02). The one list is
// private-paths.json beside this file: a public prefix, where the private repository takes it, and
// whether files already on the integration branch may still change. A public checkout is this
// checkout, a worktree of it, or a repository with a remote that names the public repository.
//
// - No argument: Claude Code PreToolUse on the editing tools. Exit 2 denies.
// - `pre-push <remote> <url>` (from .githooks/pre-push, git's ref lines on stdin): exit 1 stops the
//   push. Every commit the remote does not hold is read, because history is published too. Every
//   remote but a listed private repository is public. A check that cannot run stops the push.
// - `unhooked <dir>`: prints why a push from <dir> would skip the pre-push hook, or nothing.
//
// Not seen: a file written by a shell command (the push stops it), the text inside a file at an
// unlisted path, and anything published without `git push` (GitHub's API and web pages).
import { spawnSync } from "node:child_process";
import { accessSync, constants, existsSync, readFileSync, realpathSync } from "node:fs";
import { basename, dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "..", "..");
// Variables that would make git answer for another repository than the folder asked about.
const { GIT_DIR, GIT_WORK_TREE, GIT_COMMON_DIR, GIT_INDEX_FILE, ...FOLDER_ENV } = process.env;

export function loadList() {
  const list = JSON.parse(readFileSync(join(HERE, "private-paths.json"), "utf8"));
  if (!list.publicRepo || !list.integrationBranch || !(list.paths?.length > 0)) {
    throw new Error("private-paths.json holds no list");
  }
  return list;
}

function git(cwd, args, { env = FOLDER_ENV, input } = {}) {
  const result = spawnSync("git", ["--no-replace-objects", ...args], {
    cwd,
    env,
    input,
    encoding: "utf8",
    maxBuffer: 256 * 2 ** 20,
  });
  return { ok: result.status === 0, out: result.stdout ?? "", err: result.stderr?.trim() ?? "" };
}

/** The entry that makes `path` (from the checkout's root, with `/`) private, and its private home. */
function privateEntry(list, path) {
  const lower = path.toLowerCase();
  for (const entry of list.paths) {
    const prefix = entry.public.toLowerCase();
    if (prefix.endsWith("/") ? `${lower}/`.startsWith(prefix) : lower === prefix) {
      return { ...entry, home: `${entry.private}${path.slice(entry.public.length)}` };
    }
  }
  return undefined;
}

const escaped = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Exactly a GitHub URL of `repo`: what a push may be exempted for. */
export const isGitHubRepo = (url, repo) =>
  new RegExp(
    `^(https://([^@/]*@)?github\\.com/|ssh://git@github\\.com/|git@github\\.com:)${escaped(repo)}(\\.git)?/?$`,
    "i",
  ).test(url);

/** The checkout `dir` (or the nearest folder above it that exists) lies in, if any. */
function checkoutOf(dir) {
  let existing = dir;
  while (!existsSync(existing) && dirname(existing) !== existing) {
    existing = dirname(existing);
  }
  const found = git(existing, [
    "rev-parse",
    "--path-format=absolute",
    "--show-toplevel",
    "--git-common-dir",
  ]);
  const [top, common] = found.out.trim().split("\n");
  return found.ok ? { top: realpathSync(top), common: realpathSync(common) } : undefined;
}

function isPublic(list, checkout) {
  if (checkout.common === checkoutOf(ROOT)?.common) {
    return true;
  }
  const names = new RegExp(`[/:]${escaped(list.publicRepo)}(\\.git)?/?$`, "i");
  return git(checkout.top, ["config", "--get-regexp", "^remote\\..*url$"])
    .out.split("\n")
    .some((line) => names.test(line));
}

/** `absolute` with the links of the part that exists resolved. */
function real(absolute) {
  let rest = "";
  for (let path = absolute; ; path = dirname(path)) {
    try {
      return join(realpathSync(path), rest);
    } catch {
      if (dirname(path) === path) {
        return absolute;
      }
      rest = join(basename(path), rest);
    }
  }
}

const fromTop = (top, path) => relative(top, path).split(sep).join("/");

function judgeEdit(list, target) {
  const checkout = checkoutOf(dirname(target));
  if (!checkout || !isPublic(list, checkout)) {
    return undefined;
  }
  const path = fromTop(checkout.top, target);
  const entry = privateEntry(list, path);
  if (!entry) {
    return undefined;
  }
  const lane = `refs/remotes/origin/${list.integrationBranch}`;
  const ref = git(checkout.top, ["rev-parse", "--verify", "-q", lane]).ok ? lane : "HEAD";
  if (entry.currentMayChange && git(checkout.top, ["cat-file", "-e", `${ref}:${path}`]).ok) {
    return undefined;
  }
  return (
    `BLOCKED: ${path} is private material and does not go in the public repository.\n` +
    `Write it in the private repository instead:\n` +
    `  node scripts/private-home.mjs write ${entry.home} --from <file> -m "<message>"\n` +
    (entry.currentMayChange
      ? `Files already on ${list.integrationBranch} can still be edited.\n`
      : "") +
    "The list is .claude/hooks/private-paths.json."
  );
}

function onEdit() {
  let target;
  try {
    const payload = JSON.parse(readFileSync(0, "utf8"));
    const path = payload.tool_input?.file_path ?? payload.tool_input?.notebook_path;
    if (!path) {
      return;
    }
    target = real(resolve(payload.cwd ?? process.cwd(), String(path)));
    const reason = judgeEdit(loadList(), target);
    if (reason) {
      process.stderr.write(`${reason}\n`);
      process.exitCode = 2;
    }
  } catch (error) {
    // The hooks themselves stay editable: that is how a broken list is put right.
    if (target && fromTop(real(ROOT), target).startsWith(".claude/")) {
      return;
    }
    process.stderr.write(
      `BLOCKED: the private-path check cannot run: ${error.message}\n` +
        "Put .claude/hooks/private-paths.json and .mjs right with the editing tools.\n",
    );
    process.exitCode = 2;
  }
}

/** The commits a push would publish, as `git log --stdin` takes them: the tips to send, then with
 * `^` what the remote already holds as far as this clone has it. `cwd` is the checkout. */
export function outgoingRevisions(list, url, heads, cwd = process.cwd()) {
  const run = (args, options) => {
    const result = git(cwd, args, { env: process.env, ...options });
    if (!result.ok) {
      throw new Error(`git ${args[0]} failed: ${result.err}`);
    }
    return result.out;
  };
  const tips = new Map(
    run(["ls-remote", "--heads", "--tags", url])
      .split("\n")
      .filter(Boolean)
      .map((line) => line.split("\t").reverse()),
  );
  const lane = tips.get(`refs/heads/${list.integrationBranch}`);
  const here = (object) => git(cwd, ["cat-file", "-e", object], { env: process.env }).ok;
  if (lane && !here(lane)) {
    run(["fetch", "-q", "--no-tags", "--no-write-fetch-head", url, list.integrationBranch]);
  }
  // What the remote already holds, as far as this clone has it.
  const held = run(["cat-file", "--batch-check=%(objectname) %(objecttype)"], {
    input: [...tips.values()].map((sha) => `${sha}^{commit}\n`).join(""),
  })
    .split("\n")
    .filter((line) => line.endsWith(" commit"))
    .map((line) => `^${line.split(" ")[0]}`);
  const commits = heads.map((sha) => {
    const found = git(cwd, ["rev-parse", "--verify", "-q", `${sha}^{commit}`], {
      env: process.env,
    });
    if (!found.ok) {
      throw new Error(`${sha} is not a commit, so its files cannot be read`);
    }
    return found.out.trim();
  });
  return { revisions: [...commits, ...held], lane, here, run };
}

/** The files this push would publish that the list keeps private. */
function published(list, url, heads) {
  const { revisions, lane, here, run } = outgoingRevisions(list, url, heads);
  const fields = run(
    [
      "-c",
      "log.showRoot=true",
      "log",
      "--no-show-signature",
      "--no-renames",
      "--diff-merges=combined",
      "--name-status",
      "-z",
      "--format=",
      "--stdin",
    ],
    { input: revisions.map((revision) => `${revision}\n`).join("") },
  ).split("\0");
  const found = new Map();
  for (let i = 0; i < fields.length; i += 1) {
    const status = fields[i].trim();
    if (!/^[A-Z]+$/.test(status)) {
      continue;
    }
    const path = fields[++i];
    const entry = privateEntry(list, path);
    if (!entry || /^D+$/.test(status)) {
      continue;
    }
    if (entry.currentMayChange && lane && here(`${lane}:${path}`)) {
      continue;
    }
    found.set(path, entry.home);
  }
  return found;
}

function prePush(url) {
  try {
    const list = loadList();
    const heads = readFileSync(0, "utf8")
      .split("\n")
      .filter(Boolean)
      .map((line) => line.split(" ")[1])
      .filter((sha) => !/^0+$/.test(sha));
    if (heads.length === 0 || list.privateRepos.some((repo) => isGitHubRepo(url, repo))) {
      return;
    }
    const found = published(list, url, heads);
    if (found.size === 0) {
      return;
    }
    process.stderr.write(
      "pre-push: stopped. This push would publish private material:\n" +
        [...found].map(([path, home]) => `  ${path}  ->  private repository: ${home}\n`).join("") +
        "Write these with node scripts/private-home.mjs and take them out of the commits being " +
        "pushed. A later commit that removes them is not enough: history is published too.\n" +
        "Nothing was pushed.\n",
    );
  } catch (error) {
    process.stderr.write(
      `pre-push: cannot run the private-path check: ${error.message}\nNothing was pushed.\n`,
    );
  }
  process.exitCode = 1;
}

/** The shim the integration branch holds. HEAD is the source only until that branch has one: a
 * commit on the agent's own branch is no anchor, because an editing tool can write the file and
 * `git commit` it. A file in the working tree is no source either. */
function trustedShim(list) {
  const lane = `refs/remotes/origin/${list.integrationBranch}`;
  const there = git(ROOT, ["show", `${lane}:.githooks/pre-push`]);
  if (there.ok) {
    return there.out;
  }
  // A branch that has no shim yet is the one that adds it. A branch with no record at all of the
  // integration branch (the reference deleted) has nothing to compare with.
  if (!git(ROOT, ["rev-parse", "--verify", "-q", lane]).ok) {
    return undefined;
  }
  const here = git(ROOT, ["show", "HEAD:.githooks/pre-push"]);
  return here.ok ? here.out : undefined;
}

function unhooked(dir) {
  const list = loadList();
  const checkout = checkoutOf(resolve(dir));
  if (!checkout || !isPublic(list, checkout)) {
    return;
  }
  const set = git(checkout.top, ["config", "--type=path", "--get", "core.hooksPath"]).out.trim();
  const hook = join(set ? resolve(checkout.top, set) : join(checkout.common, "hooks"), "pre-push");
  try {
    if (readFileSync(hook, "utf8") !== trustedShim(list)) {
      throw new Error("not the committed shim");
    }
    accessSync(hook, constants.X_OK);
  } catch {
    process.stdout.write(
      `BLOCKED: the pre-push hook is not in place in ${checkout.top}, so a push from there would ` +
        "not be checked for private material. It must be the .githooks/pre-push that " +
        `origin/${list.integrationBranch} holds, and executable. Run: git config core.hooksPath ` +
        ".githooks, and merge " +
        `origin/${list.integrationBranch} if the file is missing. A hook that lost its executable ` +
        "bit is restored by a person: chmod +x .githooks/pre-push.",
    );
  }
}

// Imported for `outgoingRevisions`, the module runs nothing.
if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [mode, ...args] = process.argv.slice(2);
  if (mode === "pre-push") {
    prePush(args[1]);
  } else if (mode === "unhooked") {
    unhooked(args[0]);
  } else {
    onEdit();
  }
}
