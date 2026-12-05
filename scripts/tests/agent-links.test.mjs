import "./offline-github.mjs";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

// harness-v2/03, ADR-0082: `.agents/` is the one source; harnesses reach it through links.
const LINKS = {
  ".claude/skills": "../.agents/skills",
  ".claude/agents": "../.agents/specialists",
  ".grok/skills": "../.agents/skills",
};
const HOOK = ".claude/hooks/agent-links.mjs";
const HISTORY = [/^docs\/adr\//, /^\.scratch\//];

const git = (...args) => execFileSync("git", args, { encoding: "utf8" });

test("git stores each harness link as a symbolic link to its .agents/ target", () => {
  for (const [link, target] of Object.entries(LINKS)) {
    const [mode, blob] = git("ls-files", "-s", "--", link).trim().split(/\s+/);
    assert.equal(mode, "120000", `${link} is not committed as a link`);
    assert.equal(git("cat-file", "blob", blob), target, `${link} points elsewhere`);
  }
});

test("nothing under .claude/ or .grok/ duplicates a skill or a specialist", () => {
  const skills = readdirSync(".agents/skills");
  const specialists = readdirSync(".agents/specialists");
  const copies = git("ls-files", "--", ".claude", ".grok")
    .split("\n")
    .filter(Boolean)
    .filter((file) => !(file in LINKS))
    .filter((file) => {
      const name = file.split("/").pop();
      return name === "SKILL.md" || specialists.includes(name) || skills.includes(name);
    });
  assert.deepEqual(copies, []);
});

test(".cursor/skills and .cursor/agents are gone and no living file names them", () => {
  assert.equal(existsSync(".cursor/skills"), false);
  assert.equal(existsSync(".cursor/agents"), false);
  const pattern = /\.cursor[/\\](skills|agents)\b/;
  const offenders = git("ls-files", "-z")
    .split("\0")
    .filter(Boolean)
    .filter((file) => !HISTORY.some((history) => history.test(file)))
    .filter((file) => !file.endsWith("agent-links.test.mjs"))
    .filter((file) => {
      try {
        return pattern.test(readFileSync(file, "utf8"));
      } catch {
        return false;
      }
    });
  assert.deepEqual(offenders, []);
});

test("every skill, read through .agents/skills, has a name matching its folder and a description", () => {
  const folders = [];
  for (const entry of readdirSync(".agents/skills", { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const dir = join(".agents/skills", entry.name);
    if (existsSync(join(dir, "SKILL.md"))) folders.push(dir);
    else
      for (const leaf of readdirSync(dir, { withFileTypes: true }))
        if (leaf.isDirectory() && existsSync(join(dir, leaf.name, "SKILL.md")))
          folders.push(join(dir, leaf.name));
  }
  assert.ok(folders.length > 20, `only ${folders.length} skills found`);
  const wrong = folders.filter((dir) => {
    const front =
      readFileSync(join(dir, "SKILL.md"), "utf8").match(/^---\r?\n([\s\S]*?)\r?\n---/)?.[1] ?? "";
    const name = front.match(/^name:\s*(.+)$/m)?.[1].trim();
    const description = front.match(/^description:\s*(.+)$/m)?.[1].trim();
    return name !== dir.split(/[/\\]/).pop() || !description;
  });
  assert.deepEqual(wrong, []);
});

test("the session-start hook names a link checked out as a plain file, and the fix, without blocking", () => {
  const root = mkdtempSync(join(tmpdir(), "agent-links-"));
  try {
    mkdirSync(join(root, ".claude"));
    mkdirSync(join(root, ".grok"));
    for (const [link, target] of Object.entries(LINKS)) writeFileSync(join(root, link), target);
    const run = spawnSync(process.execPath, [HOOK], {
      encoding: "utf8",
      env: { ...process.env, CLAUDE_PROJECT_DIR: root },
    });
    assert.equal(run.status, 0);
    const lines = run.stdout.trim().split("\n");
    assert.equal(lines.length, 1);
    const message = JSON.parse(lines[0]).systemMessage;
    assert.match(
      message,
      /\.claude\/skills, \.claude\/agents, \.grok\/skills are not a symbolic link/,
    );
    assert.match(message, /Developer Mode/);
    assert.match(message, /git config core\.symlinks true/);
    assert.match(message, /git checkout -- \.claude\/skills/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("the session-start hook is silent when the links are links", () => {
  const run = spawnSync(process.execPath, [HOOK], {
    encoding: "utf8",
    env: { ...process.env, CLAUDE_PROJECT_DIR: process.cwd() },
  });
  assert.equal(run.status, 0);
  assert.equal(run.stdout, "");
});
