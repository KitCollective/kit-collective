// The Pi extension is driven through its tool_call handler, against a copy of the real guards in a
// scratch checkout, so no test touches this checkout's guard-file records.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  realpathSync,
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

  it("leaves a folder without the guards alone", async () => {
    assert.equal(await call(outside, "bash", { command: force }), null);
  });

  it("judges a foreign folder with the main checkout's guards, not its own", async () => {
    assert.match(await call(foreign, "bash", { command: force }), /destructive git/);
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
