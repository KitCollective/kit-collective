// repo-boundary/02: private categories cannot be written in, or pushed from, a public checkout.
// The editing hook gets the payload Claude Code sends; the pre-push hook runs under a real
// `git push` to a local bare repository. Both run from a copy of the hooks in a temporary checkout.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import {
  chmodSync,
  cpSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, dirname, join } from "node:path";
import { after, before, describe, test } from "node:test";
import { fileURLToPath } from "node:url";

const REPO = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const LIST = JSON.parse(readFileSync(join(REPO, ".claude/hooks/private-paths.json"), "utf8"));
const FACTORY = JSON.parse(readFileSync(join(REPO, "factory.config.json"), "utf8"));
const POSIX = process.platform !== "win32";
// Nothing of a CI runner, and nothing that would point git at another repository.
const ENV = Object.fromEntries(
  Object.entries(process.env).filter(([name]) => !/^(CI$|GITHUB_|RUNNER_|GIT_)/.test(name)),
);

const CURRENT = ".scratch/effort/issues/01-slice.md";
const CURRENT_TRIAGE = ".scratch/triage/issues/2026-01-01-old.md";

let scratch;
let pub; // a public checkout: the hooks, installed, and a few current tracker files
let bare; // its remote
let base; // the commit `development` held when the tests started
let count = 0;

function git(cwd, ...args) {
  return execFileSync(
    "git",
    ["-c", "user.name=t", "-c", "user.email=t@t", "-c", "commit.gpgsign=false", ...args],
    { cwd, encoding: "utf8", env: ENV, stdio: ["ignore", "pipe", "pipe"] },
  ).trim();
}

function write(root, path, content = `${path}\n`) {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), content);
}

function commit(root, message) {
  git(root, "add", "-A");
  git(root, "commit", "-q", "--no-verify", "--allow-empty", "-m", message);
  return git(root, "rev-parse", "HEAD");
}

function install(root) {
  cpSync(join(REPO, ".claude/hooks"), join(root, ".claude/hooks"), { recursive: true });
  cpSync(join(REPO, ".githooks"), join(root, ".githooks"), { recursive: true });
  // These tests are about paths. The call to the publish gate (repo-boundary/03), which needs a
  // model, is left off the shim here; publish-gate.test.mjs pushes with the shim as it is.
  const shim = join(root, ".githooks/pre-push");
  const lines = readFileSync(shim, "utf8").split("\n");
  writeFileSync(shim, lines.filter((line) => !line.includes("publish-gate.mjs")).join("\n"));
  chmodSync(shim, 0o755);
}

before(() => {
  scratch = realpathSync(mkdtempSync(join(tmpdir(), "private-paths-")));
  bare = join(scratch, "origin.git");
  pub = join(scratch, "pub");
  git(scratch, "init", "-q", "--bare", "-b", "development", bare);
  git(scratch, "clone", "-q", bare, pub);
  git(pub, "checkout", "-q", "-b", "development");
  install(pub);
  write(pub, CURRENT);
  write(pub, CURRENT_TRIAGE);
  write(pub, "apps/api/src/main.ts");
  base = commit(pub, "base");
  git(pub, "push", "-q", "origin", "development");
  git(pub, "config", "core.hooksPath", ".githooks");
});

after(() => rmSync(scratch, { recursive: true, force: true }));

/** A new branch from `development` in `root`. */
function branch(root = pub) {
  const name = `claude/case-${++count}`;
  git(root, "checkout", "-q", "-f", "-B", name, base);
  git(root, "clean", "-q", "-f", "-d");
  return name;
}

/** `git push` as a person or an agent runs it. */
function push(args, { cwd = pub, env = {} } = {}) {
  return spawnSync("git", ["push", ...args], { cwd, encoding: "utf8", env: { ...ENV, ...env } });
}

const onRemote = (name, remote = bare) => git(scratch, "ls-remote", remote, name) !== "";

function stopped(name, result, ...mentions) {
  assert.notEqual(result.status, 0, `the push went through\n${result.stderr}`);
  for (const mention of mentions) {
    assert.ok(result.stderr.includes(mention), `no "${mention}" in:\n${result.stderr}`);
  }
  assert.equal(onRemote(name), false, `${name} reached the remote`);
}

function went(name, result) {
  assert.equal(result.status, 0, result.stderr);
  assert.equal(onRemote(name), true);
}

/** The editing hook on one tool call. */
function edit(path, { tool = "Write", root = pub, cwd = pub } = {}) {
  const key = tool === "NotebookEdit" ? "notebook_path" : "file_path";
  return spawnSync(process.execPath, [join(root, ".claude/hooks/private-paths.mjs")], {
    cwd,
    env: ENV,
    encoding: "utf8",
    input: JSON.stringify({
      hook_event_name: "PreToolUse",
      tool_name: tool,
      cwd,
      tool_input: { [key]: path },
    }),
  });
}

function refused(result, ...mentions) {
  assert.equal(result.status, 2, `allowed\n${result.stderr}`);
  for (const mention of mentions) {
    assert.ok(result.stderr.includes(mention), `no "${mention}" in:\n${result.stderr}`);
  }
}

const passed = (result) => assert.equal(result.status, 0, result.stderr);

/** Material the spec keeps private, and where the private repository takes it. */
const PRIVATE = [
  [".scratch/new-effort/spec.md", "product/specs/new-effort/spec.md"],
  [".scratch/effort/issues/02-next.md", "product/specs/effort/issues/02-next.md"],
  [".scratch/triage/issues/2026-02-02-finding.md", "tracker/triage/2026-02-02-finding.md"],
  [".scratch/Business/plan.md", "product/business/plan.md"],
  [".scratch/Research/sources.md", "product/research/sources.md"],
  [".scratch/Architecture/hosts.md", "infra/hosts.md"],
  ["product/briefs/idea.md", "product/briefs/idea.md"],
  ["tracker/queue.md", "tracker/queue.md"],
  ["business/prices.md", "product/business/prices.md"],
  ["docs/business/prices.md", "product/business/prices.md"],
  ["research/note.md", "product/research/note.md"],
  ["research_notes/note.md", "product/research/note.md"],
  ["docs/research/note.md", "product/research/note.md"],
  ["legal/assessment.md", "product/business/legal/assessment.md"],
  ["docs/legal/assessment.md", "product/business/legal/assessment.md"],
  ["security/findings.md", "reports/findings.md"],
  ["docs/security/findings.md", "reports/findings.md"],
  ["reports/review.md", "reports/review.md"],
  ["infra/server.md", "infra/server.md"],
  ["docs/infra/server.md", "infra/server.md"],
  ["docs/architecture/hosts.md", "infra/hosts.md"],
  ["ops/notes.md", "ops/notes.md"],
  ["snapshot/CONTEXT.md", "snapshot/CONTEXT.md"],
  ["ACTIONS.md", "ACTIONS.md"],
  ["seed/apify/fixtures/page.html", "snapshot/seed/apify/fixtures/page.html"],
  ["seed/fkapi/fixtures/page.html", "snapshot/seed/fkapi/fixtures/page.html"],
  ["packages/ingest/tests/fixtures/page.md", "snapshot/packages/ingest/tests/fixtures/page.md"],
];

/** Public work that sits close to a private name. */
const PUBLIC = [
  "apps/web/src/pages/legal/privacy.astro",
  "apps/api/src/security/guard.ts",
  "apps/admin/src/reports/table.tsx",
  "docs/adr/0100-a-technical-decision.md",
  "docs/agents/note.md",
  "docs/runbooks/restore.md",
  "scripts/report.mjs",
  "productive.md",
  "CONTEXT.md",
];

describe("the private categories are one list", () => {
  test("it names the repositories and the branch the factory settings name", () => {
    assert.equal(LIST.publicRepo, FACTORY.github.ownerRepo);
    assert.equal(LIST.integrationBranch, FACTORY.lanes.integration);
    assert.deepEqual(
      [...LIST.privateRepos].sort(),
      [...new Set([FACTORY.private.repo, ...FACTORY.private.pullRequestRepos])].sort(),
    );
  });

  test("every entry stops a new file under it and names its private place", () => {
    assert.ok(LIST.paths.length > 0);
    for (const entry of LIST.paths) {
      const folder = entry.public.endsWith("/");
      const target = folder ? `${entry.public}new-file.md` : entry.public;
      const home = folder ? `${entry.private}new-file.md` : entry.private;
      refused(edit(join(pub, target)), home);
    }
  });
});

describe("a write or edit of a listed path in the public checkout is denied", () => {
  test("every private category is stopped with the private path to use", () => {
    for (const [path, home] of PRIVATE) {
      refused(edit(join(pub, path)), `private-home.mjs write ${home} `);
    }
  });

  test("public work next to those names is not stopped", () => {
    for (const path of PUBLIC) {
      passed(edit(join(pub, path)));
    }
  });

  test("for every editing tool, a relative path and another letter case", () => {
    for (const tool of ["Write", "Edit", "MultiEdit", "NotebookEdit"]) {
      refused(edit(join(pub, "legal/a.md"), { tool }));
    }
    refused(edit("legal/a.md"));
    refused(edit(join(pub, "apps/api/../../legal/a.md")));
    refused(edit(join(pub, ".Scratch/research/a.md")));
    refused(edit(join(pub, "Docs/Legal/a.md")));
  });

  test("in a worktree of the checkout, and in another clone of the public repository", () => {
    const worktree = join(scratch, "worktree");
    git(pub, "worktree", "add", "-q", "--detach", worktree, base);
    refused(edit(join(worktree, "legal/a.md")));

    const clone = join(scratch, "elsewhere");
    git(scratch, "init", "-q", clone);
    git(clone, "remote", "add", "origin", `https://github.com/${LIST.publicRepo}.git`);
    refused(edit(join(clone, "legal/a.md")));
    git(clone, "remote", "set-url", "origin", `git@github.com:${LIST.publicRepo.toLowerCase()}`);
    refused(edit(join(clone, "legal/a.md")));
  });

  test("through a link to a folder", { skip: !POSIX }, () => {
    mkdirSync(join(pub, "legal"), { recursive: true });
    symlinkSync(join(pub, "legal"), join(scratch, "door"));
    refused(edit(join(scratch, "door", "a.md")));
    rmSync(join(pub, "legal"), { recursive: true });
  });

  test("not in the private clone, another project, or outside any repository", () => {
    for (const [name, url] of [
      ["private-clone", `https://github.com/${LIST.privateRepos[0]}.git`],
      ["other-project", "https://github.com/someone/other.git"],
    ]) {
      const dir = join(scratch, name);
      git(scratch, "init", "-q", dir);
      git(dir, "remote", "add", "origin", url);
      passed(edit(join(dir, "product/briefs/idea.md")));
      passed(edit(join(dir, "reports/review.md")));
    }
    mkdirSync(join(scratch, "plain"));
    passed(edit(join(scratch, "plain", "reports", "a.md")));
  });

  test("with a list it cannot read, only the repair of the hooks is let through", () => {
    const broken = join(scratch, "broken");
    git(scratch, "init", "-q", broken);
    install(broken);
    write(broken, ".claude/hooks/private-paths.json", "{");
    refused(edit(join(broken, "apps/a.ts"), { root: broken, cwd: broken }), "cannot");
    passed(edit(join(broken, ".claude/hooks/private-paths.json"), { root: broken, cwd: broken }));
  });
});

describe("while the public tracker exists, its current files can be updated", () => {
  test("an edit and a push of a current tracker file pass", () => {
    passed(edit(join(pub, CURRENT), { tool: "Edit" }));
    passed(edit(join(pub, CURRENT_TRIAGE)));
    const name = branch();
    write(pub, CURRENT, "Status: built\n");
    write(pub, CURRENT_TRIAGE, "Status: canceled\n");
    commit(pub, "status");
    went(name, push(["origin", name]));
  });

  test("a file only this branch has is not a current one", () => {
    branch();
    write(pub, ".scratch/effort/issues/03-mine.md");
    commit(pub, "mine");
    refused(edit(join(pub, ".scratch/effort/issues/03-mine.md")));
  });

  test("a new tracker file is not pushed", () => {
    const name = branch();
    write(pub, ".scratch/Research/new.md");
    commit(pub, "research");
    stopped(name, push(["origin", name]), ".scratch/Research/new.md", "product/research/new.md");
  });

  test("a current tracker file renamed is a new file", () => {
    const name = branch();
    git(pub, "mv", CURRENT, ".scratch/effort/issues/01-renamed.md");
    commit(pub, "rename");
    stopped(name, push(["origin", name]), "01-renamed.md");
  });

  test("a deletion carries nothing and passes", () => {
    const name = branch();
    git(pub, "rm", "-q", CURRENT);
    commit(pub, "gone");
    went(name, push(["origin", name]));
  });
});

describe("a push that adds or changes a listed path is stopped", () => {
  test("each private category", () => {
    for (const [path, home] of PRIVATE) {
      const name = branch();
      write(pub, path);
      commit(pub, "private");
      stopped(name, push(["origin", name]), path, home);
    }
  });

  test("a public change passes", () => {
    const name = branch();
    for (const path of PUBLIC) {
      write(pub, path);
    }
    commit(pub, "public");
    went(name, push(["origin", name]));
  });

  test("but removing a private file that is already public carries nothing and passes", () => {
    const legacy = join(scratch, "legacy-clone");
    git(scratch, "clone", "-q", bare, legacy);
    git(legacy, "checkout", "-q", "-b", "legacy", base);
    write(legacy, "reports/legacy.md");
    commit(legacy, "published before the hook");
    git(legacy, "push", "-q", "origin", "legacy");
    git(pub, "fetch", "-q", "origin", "legacy");
    const name = `claude/case-${++count}`;
    git(pub, "checkout", "-q", "-f", "-B", name, "FETCH_HEAD");
    git(pub, "rm", "-q", "reports/legacy.md");
    commit(pub, "take it out");
    went(name, push(["origin", name]));
    git(pub, "push", "-q", "--no-verify", "origin", "--delete", "legacy");
  });

  test("also when a later commit removes it again, because history is published", () => {
    const name = branch();
    write(pub, "legal/note.md");
    commit(pub, "add");
    git(pub, "rm", "-q", "legal/note.md");
    commit(pub, "remove");
    stopped(name, push(["origin", name]), "legal/note.md");
  });

  test("also when the file only enters in a merge commit", () => {
    const side = branch();
    write(pub, "apps/side.ts");
    commit(pub, "side");
    const name = branch();
    write(pub, "apps/main.ts");
    commit(pub, "main");
    git(pub, "merge", "-q", "--no-ff", "--no-commit", side);
    write(pub, "legal/merged.md");
    commit(pub, "merge");
    stopped(name, push(["origin", name]), "legal/merged.md");
  });

  test("but not for what the remote already holds, merged in or not yet fetched", () => {
    const other = join(scratch, "other");
    git(scratch, "clone", "-q", bare, other);
    write(other, "reports/already-public.md");
    commit(other, "before the hook");
    git(other, "push", "-q", "origin", "HEAD:development");
    const name = branch();
    write(pub, CURRENT, "Status: built\n");
    commit(pub, "status");
    // development has moved and this checkout has not fetched it.
    went(name, push(["origin", name]));

    git(pub, "fetch", "-q", "origin", "development");
    const merged = branch();
    write(pub, "apps/b.ts");
    commit(pub, "b");
    git(pub, "merge", "-q", "--no-ff", "-m", "merge development", "origin/development");
    went(merged, push(["origin", merged]));
    git(other, "push", "-q", "-f", "origin", `${base}:development`);
    git(pub, "fetch", "-q", "origin", "development");
  });

  test("by tag, to a URL with no remote name, and from a worktree", () => {
    branch();
    write(pub, "legal/tagged.md");
    commit(pub, "tagged");
    git(pub, "tag", "-a", "-m", "v", "v-private");
    stopped("v-private", push(["origin", "v-private"]), "legal/tagged.md");
    stopped("claude/by-url", push([bare, "HEAD:refs/heads/claude/by-url"]), "legal/tagged.md");
    git(pub, "tag", "-d", "v-private");

    const worktree = join(scratch, "push-worktree");
    git(pub, "worktree", "add", "-q", "-b", "claude/wt", worktree, base);
    write(worktree, "legal/wt.md");
    commit(worktree, "wt");
    stopped("claude/wt", push(["origin", "claude/wt"], { cwd: worktree }), "legal/wt.md");
  });

  test("when one of two pushed branches carries it, neither goes", () => {
    const clean = branch();
    write(pub, "apps/c.ts");
    commit(pub, "c");
    const dirty = branch();
    write(pub, "legal/d.md");
    commit(pub, "d");
    stopped(dirty, push(["origin", clean, dirty]), "legal/d.md");
    assert.equal(onRemote(clean), false);
  });

  test("a replacement object does not hide it", () => {
    const name = branch();
    write(pub, "legal/hidden.md");
    const dirty = commit(pub, "hidden");
    git(pub, "replace", dirty, base);
    try {
      stopped(name, push(["origin", name]), "legal/hidden.md");
    } finally {
      git(pub, "replace", "-d", dirty);
    }
  });

  test("a ref that is not a commit is stopped: its files have no path to read", () => {
    branch();
    const tree = git(pub, "rev-parse", `${base}^{tree}`);
    stopped("refs/tags/a-tree", push(["origin", `${tree}:refs/tags/a-tree`]), "commit");
  });

  test("a remote named like the private repository is not the private repository", () => {
    const lookalike = join(scratch, "x", `${LIST.privateRepos[0]}.git`);
    git(scratch, "clone", "-q", "--bare", bare, lookalike);
    const name = branch();
    write(pub, "legal/l.md");
    commit(pub, "l");
    const result = push([lookalike, `HEAD:refs/heads/${name}`]);
    assert.notEqual(result.status, 0, result.stderr);
    assert.equal(onRemote(name, lookalike), false);
  });

  test("the private repository takes its own material", () => {
    const name = branch();
    write(pub, "legal/p.md");
    const head = commit(pub, "p");
    const line = `refs/heads/${name} ${head} refs/heads/${name} ${"0".repeat(40)}\n`;
    for (const url of [
      `https://github.com/${LIST.privateRepos[0]}.git`,
      `https://github.com/${LIST.privateRepos[0]}`,
      `git@github.com:${LIST.privateRepos[0]}.git`,
      `ssh://git@github.com/${LIST.privateRepos[0]}.git`,
    ]) {
      const result = spawnSync(
        process.execPath,
        [join(pub, ".claude/hooks/private-paths.mjs"), "pre-push", "private", url],
        { cwd: pub, env: ENV, encoding: "utf8", input: line },
      );
      assert.equal(result.status, 0, `${url}\n${result.stderr}`);
    }
  });
});

describe("the stop is on this machine", () => {
  test("with no CI variables and no network, the commit never reaches the remote", () => {
    assert.equal(ENV.CI, undefined);
    const name = branch();
    write(pub, "legal/local.md");
    const head = commit(pub, "local");
    stopped(name, push(["origin", name]), "legal/local.md");
    assert.throws(() => git(bare, "cat-file", "-e", head), "the remote holds the commit");
    refused(edit(join(pub, "legal/local.md")));
  });

  test("no CI workflow is part of the stop", () => {
    const workflows = join(REPO, ".github/workflows");
    for (const file of readdirSync(workflows)) {
      assert.doesNotMatch(
        readFileSync(join(workflows, file), "utf8"),
        /private-paths|githooks|pre-push/,
        file,
      );
    }
  });

  test("a check that cannot run stops the push", () => {
    const name = branch();
    write(pub, "apps/e.ts");
    commit(pub, "e");
    write(pub, ".claude/hooks/private-paths.json", "{");
    try {
      stopped(name, push(["origin", name]), "cannot");
    } finally {
      git(pub, "checkout", "-q", "--", ".claude/hooks/private-paths.json");
    }
  });

  test("a remote that does not answer stops it", () => {
    const head = git(pub, "rev-parse", "HEAD");
    const result = spawnSync(
      process.execPath,
      [join(pub, ".claude/hooks/private-paths.mjs"), "pre-push", "origin", join(scratch, "gone")],
      {
        cwd: pub,
        env: ENV,
        encoding: "utf8",
        input: `refs/heads/x ${head} refs/heads/x ${"0".repeat(40)}\n`,
      },
    );
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /cannot/);
  });

  test("Node options in the environment do not switch it off", () => {
    const preload = join(scratch, "quit.cjs");
    writeFileSync(preload, "process.exit(0);\n");
    const name = branch();
    write(pub, "legal/n.md");
    commit(pub, "n");
    stopped(name, push(["origin", name], { env: { NODE_OPTIONS: `--require=${preload}` } }));
  });

  test("without Node on the PATH nothing is pushed", { skip: !POSIX }, () => {
    const bin = join(scratch, "bin");
    mkdirSync(bin, { recursive: true });
    for (const tool of ["git", "bash", "env"]) {
      const found = ENV.PATH.split(delimiter)
        .map((dir) => join(dir, tool))
        .find((file) => spawnSync("test", ["-x", file]).status === 0);
      symlinkSync(found, join(bin, tool));
    }
    const name = branch();
    write(pub, "apps/f.ts");
    commit(pub, "f");
    stopped(name, push(["origin", name], { env: { PATH: bin } }), "node");
  });

  test("the hook is a program", { skip: !POSIX }, () => {
    assert.notEqual(statSync(join(REPO, ".githooks/pre-push")).mode & 0o111, 0);
  });
});

describe("a push from a public checkout without the hook is denied before it runs", () => {
  let count = 0;

  /** A clone of the remote, up to date, with the hooks installed. */
  function checkout({ hooksPath = ".githooks" } = {}) {
    const dir = join(scratch, `unhooked-${++count}`);
    git(scratch, "clone", "-q", bare, dir);
    git(dir, "checkout", "-q", "-b", "claude/work");
    if (hooksPath) {
      git(dir, "config", "core.hooksPath", hooksPath);
    }
    return dir;
  }

  /** The command hook, running from the checkout it protects, on a push in `cwd`. */
  function guard(command, cwd, root = cwd) {
    return spawnSync("bash", [join(root, ".claude/hooks/block-push-behind-development.sh")], {
      cwd: root,
      env: ENV,
      encoding: "utf8",
      input: JSON.stringify({ tool_name: "Bash", cwd, tool_input: { command } }),
    });
  }

  const denies = (result) => {
    assert.equal(result.status, 2, result.stdout + result.stderr);
    assert.match(result.stdout, /pre-push/);
  };

  test("with the hook in place the push is allowed", () => {
    const dir = checkout();
    passed(guard("git push origin HEAD", dir));
  });

  test("never installed, pointed elsewhere, removed, emptied or not a program", () => {
    denies(guard("git push origin HEAD", checkout({ hooksPath: null })));
    denies(guard("git push origin HEAD", checkout({ hooksPath: "elsewhere" })));

    const removed = checkout();
    rmSync(join(removed, ".githooks/pre-push"));
    denies(guard("git push origin HEAD", removed));

    const emptied = checkout();
    writeFileSync(join(emptied, ".githooks/pre-push"), "#!/usr/bin/env bash\nexit 0\n");
    denies(guard("git push origin HEAD", emptied));

    if (POSIX) {
      const dull = checkout();
      chmodSync(join(dull, ".githooks/pre-push"), 0o644);
      denies(guard("git push origin HEAD", dull));
    }
  });

  test("a program that only names the module is not the hook", { skip: !POSIX }, () => {
    const named = checkout();
    const stub = join(named, ".githooks/pre-push");
    writeFileSync(stub, "#!/bin/sh\n# runs .claude/hooks/private-paths.mjs\nexit 0\n");
    chmodSync(stub, 0o755);
    denies(guard("git push origin HEAD", named));

    // The shim as it was committed, with one line added before the call, is not the shim either.
    const edited = checkout();
    const shim = join(edited, ".githooks/pre-push");
    writeFileSync(shim, readFileSync(shim, "utf8").replace("REFS=$(cat)", "true\nREFS=$(cat)"));
    denies(guard("git push origin HEAD", edited));

    // A commit of the agent's own is no anchor: the shim is the one the integration branch holds.
    const committed = checkout();
    const neutered = join(committed, ".githooks/pre-push");
    writeFileSync(neutered, "#!/bin/sh\nexit 0\n");
    chmodSync(neutered, 0o755);
    commit(committed, "neuter the hook");
    denies(guard("git push origin HEAD", committed));
  });

  test("with no record of the integration branch there is no shim to compare with", () => {
    const dir = checkout();
    const reason = () =>
      spawnSync("node", [join(dir, ".claude/hooks/private-paths.mjs"), "unhooked", dir], {
        cwd: dir,
        env: ENV,
        encoding: "utf8",
      }).stdout;
    assert.equal(reason(), "");
    git(dir, "update-ref", "-d", `refs/remotes/origin/${LIST.integrationBranch}`);
    assert.match(reason(), /pre-push/);
  });

  test("a push is not allowed when the command cannot be read", { skip: !POSIX }, () => {
    const dir = checkout();
    const fake = join(scratch, "fake-node");
    mkdirSync(fake, { recursive: true });
    writeFileSync(join(fake, "node"), "#!/bin/sh\nexit 1\n");
    chmodSync(join(fake, "node"), 0o755);
    const run = (command) =>
      spawnSync("bash", [join(dir, ".claude/hooks/block-push-behind-development.sh")], {
        cwd: dir,
        env: { ...ENV, PATH: `${fake}${delimiter}${ENV.PATH}` },
        encoding: "utf8",
        input: JSON.stringify({ tool_name: "Bash", cwd: dir, tool_input: { command } }),
      });
    assert.equal(run("git push origin HEAD").status, 2);
    assert.equal(run("git status").status, 0);
  });

  test("the shim keeps its line endings on every checkout", () => {
    const attributes = git(pub, "check-attr", "eol", "--", ".githooks/pre-push");
    assert.match(attributes, /eol: lf$/);
  });

  test("named with -C or cd, and beside a branch deletion", () => {
    const good = checkout();
    const bad = checkout({ hooksPath: null });
    // Another clone is public by a remote's URL; this hook runs in the good checkout.
    git(bad, "remote", "add", "mirror", `https://github.com/${LIST.publicRepo}.git`);
    denies(guard(`git -C ${bad} push origin HEAD`, good));
    denies(guard(`cd ${bad} && git push origin HEAD`, good));
    denies(guard("git push origin -d claude/old && git push origin HEAD", bad, good));
  });

  test("a check that cannot run denies the push", () => {
    const dir = checkout();
    writeFileSync(join(dir, ".claude/hooks/private-paths.json"), "{");
    const result = guard("git push origin HEAD", dir);
    assert.equal(result.status, 2, result.stdout);
    assert.match(result.stdout, /cannot check/);
  });

  test("another project's checkout is not asked for the hook", () => {
    const good = checkout();
    const other = join(scratch, "unrelated");
    git(scratch, "init", "-q", other);
    commit(other, "x");
    passed(guard("git push origin HEAD", other, good));
  });
});
