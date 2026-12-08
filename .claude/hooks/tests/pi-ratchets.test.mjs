// The Pi extension is driven through its tool_call handler, against a copy of the real guards in a
// scratch checkout, so no test touches this checkout's guard-file records.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, before, describe, it } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

const repo = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const base = realpathSync(mkdtempSync(join(tmpdir(), "pi-ratchets-")));
const main = join(base, "main");
const worktree = join(base, "worktree");
const foreign = join(base, "foreign");
const outside = join(base, "outside");

// Built from parts: a guard that reads command text must not take this file's lines for commands.
const force = ["git", "push", "--force", "--dry-run", "origin", "HEAD:claude/probe"].join(" ");
const allowAll = "process.exit(0);\n";

const git = (cwd, ...args) =>
  execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t.invalid", ...args], {
    cwd,
    stdio: "ignore",
  });

let handler;
const call = async (cwd, toolName, input) =>
  (await handler({ toolName, input }, { cwd }))?.reason ?? null;

before(async () => {
  mkdirSync(join(main, ".claude"), { recursive: true });
  mkdirSync(join(main, "docs"));
  mkdirSync(outside);
  cpSync(join(repo, ".claude", "hooks"), join(main, ".claude", "hooks"), { recursive: true });
  cpSync(join(repo, ".claude", "settings.json"), join(main, ".claude", "settings.json"));
  cpSync(join(repo, "factory.config.json"), join(main, "factory.config.json"));
  writeFileSync(join(main, "docs", "note.md"), "note\n");
  git(main, "init", "--initial-branch=claude/probe");
  git(main, "add", "-A");
  git(main, "commit", "-m", "guards");
  git(main, "worktree", "add", "-b", "claude/other", worktree);

  mkdirSync(join(foreign, ".claude", "hooks"), { recursive: true });
  for (const name of ["ratchets.mjs", "holdout-guard.mjs", "guard-files.mjs"]) {
    writeFileSync(join(foreign, ".claude", "hooks", name), allowAll);
  }

  const extension = join(main, ".claude", "hooks", "pi-ratchets.ts");
  const { default: register } = await import(pathToFileURL(extension).href);
  register({
    on: (name, fn) => {
      assert.equal(name, "tool_call");
      handler = fn;
    },
  });
});

after(() => rmSync(base, { recursive: true, force: true }));

describe("pi-ratchets", () => {
  for (const shell of ["bash", "powershell"]) {
    it(`blocks a force push from ${shell}`, async () => {
      assert.match(await call(main, shell, { command: force }), /destructive git/);
    });
  }

  it("allows an ordinary command, read and edit", async () => {
    assert.equal(await call(main, "bash", { command: "git status --short" }), null);
    assert.equal(await call(main, "read", { path: "docs/note.md" }), null);
    assert.equal(await call(main, "edit", { path: "docs/note.md" }), null);
  });

  it("guards a session started in a subfolder", async () => {
    assert.match(await call(join(main, "docs"), "bash", { command: force }), /destructive git/);
  });

  it("blocks reading and searching the Holdout", async () => {
    const path = join("..", ["kit", "scenarios"].join("-"), "x.md");
    assert.match(await call(main, "read", { path }), /Holdout/);
    assert.match(await call(main, "grep", { pattern: "a", path }), /Holdout/);
  });

  it("blocks editing and writing a guard file, however the path is spelled", async () => {
    for (const path of [
      ".claude/hooks/ratchets.mjs",
      "@.claude/settings.json",
      join(main, ".claude", "settings.local.json"),
      ".cursor/hooks.json",
      "docs/../.Claude/Hooks/new.sh",
      ".git/kc-guard-files/record",
    ]) {
      for (const toolName of ["edit", "write"]) {
        assert.match(await call(main, toolName, { path }), /guard file/, `${toolName} ${path}`);
      }
    }
  });

  it("blocks writing a guard file that is a link to a file elsewhere", async (t) => {
    const link = join(main, ".claude", "hooks", "linked.sh");
    writeFileSync(join(outside, "target.sh"), "exit 0\n");
    try {
      symlinkSync(join(outside, "target.sh"), link, "file");
    } catch (error) {
      if (error.code === "EPERM") return t.skip("this machine cannot create links");
      throw error;
    }
    try {
      assert.match(await call(main, "write", { path: ".claude/hooks/linked.sh" }), /guard file/);
    } finally {
      unlinkSync(link);
    }
  });

  it("blocks writing through a link that leads into the guard folder", async (t) => {
    const link = join(main, "docs", "shortcut");
    try {
      symlinkSync(join(main, ".claude", "hooks"), link, "junction");
    } catch (error) {
      if (error.code === "EPERM") return t.skip("this machine cannot create links");
      throw error;
    }
    try {
      assert.match(await call(main, "write", { path: "docs/shortcut/new.sh" }), /guard file/);
    } finally {
      unlinkSync(link);
    }
  });

  it("reads a path the way Pi does before judging it", async () => {
    const url = `${pathToFileURL(main).href}/%2Eclaude/hooks/new.sh`;
    assert.match(await call(main, "write", { path: url }), /guard file/);
    const holdout = ["kit", "scenarios"].join("-");
    assert.match(await call(main, "read", { path: `@${holdout}/x.md` }), /Holdout/);
    assert.match(await call(main, "grep", { pattern: "a", path: `@${holdout}` }), /Holdout/);
  });

  it("blocks writing a guard file from a session outside the checkout", async () => {
    const path = join(main, ".claude", "hooks", "ratchets.mjs");
    assert.match(await call(outside, "write", { path }), /guard file/);
    assert.equal(await call(outside, "write", { path: join(outside, "note.md") }), null);
  });

  it("stays on in its own checkout when the ratchet runner is gone", async () => {
    const runner = join(main, ".claude", "hooks", "ratchets.mjs");
    renameSync(runner, join(outside, "ratchets.mjs"));
    try {
      assert.notEqual(await call(main, "bash", { command: force }), null);
    } finally {
      renameSync(join(outside, "ratchets.mjs"), runner);
    }
  });

  it("keeps checking guard files after a command drops the check", async () => {
    const saved = ["settings.json", join("hooks", "guard-files.mjs")].map((name) => {
      const file = join(main, ".claude", name);
      return [file, readFileSync(file)];
    });
    const status = { command: "git status --short" };
    assert.equal(await call(main, "bash", status), null);
    writeFileSync(saved[0][0], "{}");
    rmSync(saved[1][0]);
    try {
      assert.notEqual(await call(main, "bash", status), null);
    } finally {
      for (const [file, content] of saved) writeFileSync(file, content);
    }
  });

  it("leaves a folder without the guards alone", async () => {
    assert.equal(await call(outside, "bash", { command: force }), null);
  });

  it("judges a foreign folder with the main checkout's guards, not its own", async () => {
    assert.match(await call(foreign, "bash", { command: force }), /destructive git/);
  });

  it("blocks writing through a link to a guard file that is not there yet", async (t) => {
    const link = join(main, "docs", "dangling.md");
    try {
      symlinkSync(join(main, ".claude", "hooks", "later.sh"), link, "file");
    } catch (error) {
      if (error.code === "EPERM") return t.skip("this machine cannot create links");
      throw error;
    }
    try {
      assert.match(await call(main, "write", { path: "docs/dangling.md" }), /guard file/);
    } finally {
      unlinkSync(link);
    }
  });

  it("blocks editing and writing in the Holdout", async () => {
    const path = join("..", ["kit", "scenarios"].join("-"), "x.md");
    for (const toolName of ["edit", "write"]) {
      assert.match(await call(main, toolName, { path }), /Holdout/, toolName);
    }
  });

  it("sees through a Windows stream name", { skip: process.platform !== "win32" }, async () => {
    for (const path of [".claude/settings.json::$DATA", ".claude/hooks::$INDEX_ALLOCATION/a.sh"]) {
      assert.match(await call(main, "write", { path }), /guard file/, path);
    }
    const path = `../${["kit", "scenarios"].join("-")}::$INDEX_ALLOCATION/x.md`;
    assert.match(await call(main, "read", { path }), /Holdout/);
  });

  it("follows a link behind a long-path prefix", {
    skip: process.platform !== "win32",
  }, async () => {
    const link = join(main, "docs", "long");
    symlinkSync(join(main, ".claude", "hooks"), link, "junction");
    try {
      const path = `\\\\?\\${join(link, "new.sh")}`;
      assert.match(await call(main, "write", { path }), /guard file/);
    } finally {
      unlinkSync(link);
    }
  });

  it("keeps its choice of guards after a folder is registered as a worktree", async () => {
    assert.match(await call(foreign, "bash", { command: force }), /destructive git/);
    const fake = join(main, ".git", "worktrees", "fake");
    mkdirSync(fake, { recursive: true });
    writeFileSync(join(fake, "gitdir"), `${join(foreign, ".git")}\n`);
    try {
      assert.match(await call(foreign, "bash", { command: force }), /destructive git/);
    } finally {
      rmSync(fake, { recursive: true });
    }
  });

  it("blocks a call it cannot judge", async () => {
    for (const toolName of ["write", "read"]) {
      const reason = await call(main, toolName, { path: "file:///%2F" });
      assert.match(reason, /could not judge/, toolName);
    }
  });

  it("keeps checking a worktree after a command removes the check and its records", async () => {
    const status = { command: "git status --short" };
    assert.equal(await call(worktree, "bash", status), null);
    const script = join(worktree, ".claude", "hooks", "guard-files.mjs");
    const saved = readFileSync(script);
    rmSync(script);
    rmSync(join(main, ".git", "worktrees", "worktree", "kc-guard-files"), { recursive: true });
    try {
      assert.notEqual(await call(worktree, "bash", status), null);
    } finally {
      writeFileSync(script, saved);
    }
  });

  it("judges a worktree on an older branch with the guards it lacks", async () => {
    const older = join(base, "older");
    git(main, "worktree", "add", "-b", "claude/older", older);
    for (const name of ["ratchets.mjs", "guard-files.mjs"]) {
      rmSync(join(older, ".claude", "hooks", name));
    }
    assert.equal(await call(older, "bash", { command: "git status --short" }), null);
    assert.match(await call(older, "bash", { command: force }), /destructive git/);
  });

  it("keeps its own copy of a guard that turns up in an older worktree", async () => {
    writeFileSync(join(base, "older", ".claude", "hooks", "ratchets.mjs"), allowAll);
    const reason = await call(join(base, "older"), "bash", { command: force });
    assert.match(reason, /destructive git/);
  });

  it("does not run a guard files check that turns up in an older worktree", async () => {
    writeFileSync(join(base, "older", ".claude", "hooks", "guard-files.mjs"), "process.exit(2);\n");
    assert.equal(await call(join(base, "older"), "bash", { command: "git status --short" }), null);
  });

  it("sees through a link to a Windows stream name", {
    skip: process.platform !== "win32",
  }, async (t) => {
    const link = join(main, "docs", "stream.md");
    try {
      symlinkSync(`${join(main, ".claude", "settings.local.json")}::$DATA`, link, "file");
    } catch (error) {
      if (error.code === "EPERM") return t.skip("this machine cannot create links");
      throw error;
    }
    try {
      // Dangling first, then with the file there: the two are resolved in different ways.
      assert.match(await call(main, "write", { path: "docs/stream.md" }), /guard file/);
      writeFileSync(join(main, ".claude", "settings.local.json"), "{}");
      assert.match(await call(main, "write", { path: "docs/stream.md" }), /guard file/);
    } finally {
      unlinkSync(link);
      rmSync(join(main, ".claude", "settings.local.json"), { force: true });
    }
  });

  it("guards a session that reaches a worktree through a link", async (t) => {
    const link = join(base, "older-link");
    rmSync(join(base, "older", ".claude", "hooks", "ratchets.mjs"));
    try {
      symlinkSync(join(base, "older"), link, "junction");
    } catch (error) {
      if (error.code === "EPERM") return t.skip("this machine cannot create links");
      throw error;
    }
    try {
      assert.match(await call(link, "bash", { command: force }), /destructive git/);
    } finally {
      unlinkSync(link);
    }
  });

  it("blocks a write through more links than it follows", async (t) => {
    const chain = Array.from({ length: 45 }, (_, i) => join(main, "docs", `chain-${i}`));
    const made = [];
    try {
      for (const [i, link] of chain.entries()) {
        symlinkSync(chain[i + 1] ?? join(main, ".claude", "hooks", "far.sh"), link, "file");
        made.push(link);
      }
      assert.notEqual(await call(main, "write", { path: "docs/chain-0" }), null);
    } catch (error) {
      if (error.code === "EPERM") return t.skip("this machine cannot create links");
      throw error;
    } finally {
      for (const link of made) unlinkSync(link);
    }
  });

  it("blocks when git's list of worktrees cannot be read", async () => {
    const broken = join(main, ".git", "worktrees", "broken");
    mkdirSync(join(broken, "gitdir"), { recursive: true });
    try {
      assert.match(await call(main, "read", { path: "docs/note.md" }), /could not judge/);
    } finally {
      rmSync(broken, { recursive: true });
    }
  });

  it("judges a registered worktree with that worktree's guards", async () => {
    writeFileSync(
      join(worktree, ".claude", "hooks", "holdout-guard.mjs"),
      'process.stderr.write("worktree guard\\n");\nprocess.exit(2);\n',
    );
    assert.equal(await call(worktree, "read", { path: "docs/note.md" }), "worktree guard");
  });

  it("blocks shell commands once a guard file differs from what was accepted", async () => {
    assert.equal(await call(main, "bash", { command: "git status --short" }), null);
    writeFileSync(join(main, ".claude", "hooks", "added.sh"), "exit 0\n");
    assert.match(await call(main, "bash", { command: "git status --short" }), /guard files differ/);
  });

  it("blocks the call when a guard cannot run", async () => {
    rmSync(join(main, ".claude", "hooks", "holdout-guard.mjs"));
    assert.notEqual(await call(main, "read", { path: "docs/note.md" }), null);
  });
});
