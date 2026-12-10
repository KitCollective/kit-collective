// The Hook log module (ops/01, seam 3): where a line goes, which day it belongs to, what is pruned,
// and which checkout it names. Each test runs the module in a process of its own, as a hook does,
// from a copy laid out like a checkout, so `checkout` is found from where the module really is.
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { hostname, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { after, before, describe, test } from "node:test";
import { fileURLToPath } from "node:url";

const HOOKS = join(dirname(fileURLToPath(import.meta.url)), "..");
const MODULE = join(HOOKS, "lib", "hook-log.mjs");

// What a hook does: import the module, call record once per line, in a process of its own.
// A process started on the way is recorded in $KC_TEST_STARTED and refused.
const DRIVER = `
import childProcess from "node:child_process";
import { appendFileSync } from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import { pathToFileURL } from "node:url";
for (const name of ["spawn", "spawnSync", "exec", "execSync", "execFile", "execFileSync", "fork"]) {
  childProcess[name] = () => {
    appendFileSync(process.env.KC_TEST_STARTED, name + "\\n");
    throw new Error("a process was started");
  };
}
syncBuiltinESMExports();
const [modulePath, now, count, label] = process.argv.slice(2);
const { record } = await import(pathToFileURL(modulePath).href);
for (let i = 0; i < Number(count); i += 1) {
  record({ hook: "driver.mjs", verdict: "allow", command: label + " " + i + " " + "x".repeat(500) },
    now ? new Date(now) : undefined);
}
`;

let scratch;
let STARTED;
let counter = 0;

before(() => {
  scratch = realpathSync(mkdtempSync(join(tmpdir(), "hook-log-")));
  writeFileSync(join(scratch, "driver.mjs"), DRIVER);
  STARTED = join(scratch, "started.txt");
  writeFileSync(STARTED, "");
});
after(() => rmSync(scratch, { recursive: true, force: true }));

/** A folder laid out like a checkout, holding a copy of the module; `git` sets what `.git` is. */
function layout(git) {
  counter += 1;
  const root = join(scratch, `checkout-${counter}`);
  mkdirSync(join(root, ".claude/hooks/lib"), { recursive: true });
  cpSync(MODULE, join(root, ".claude/hooks/lib/hook-log.mjs"));
  if (git?.folder) {
    mkdirSync(join(root, ".git"));
  } else if (git?.file !== undefined) {
    writeFileSync(join(root, ".git"), git.file);
  }
  return { root, module: join(root, ".claude/hooks/lib/hook-log.mjs") };
}

function folder() {
  counter += 1;
  const dir = join(scratch, `log-${counter}`);
  mkdirSync(dir);
  return dir;
}

/** Runs the driver; `zone` is the process's own time zone. */
function drive({ module, dir, now, count = 1, label = "line", zone = "UTC", timeout }) {
  return new Promise((done, fail) => {
    const child = spawn(
      process.execPath,
      [join(scratch, "driver.mjs"), module, now ?? "", String(count), label],
      {
        env: { ...process.env, KC_HOOK_LOG_DIR: dir, TZ: zone, KC_TEST_STARTED: STARTED },
        stdio: "ignore",
        timeout,
      },
    );
    child.on("error", fail);
    child.on("close", done);
  });
}

const lines = (dir, day) =>
  readFileSync(join(dir, `${day}.jsonl`), "utf8")
    .split("\n")
    .filter(Boolean)
    .map((line) => JSON.parse(line));

describe("the day and the time are Copenhagen's, whatever the machine's zone", () => {
  test("a call just before midnight UTC in winter belongs to the next Copenhagen day", async () => {
    const dir = folder();
    await drive({ ...layout({ folder: true }), dir, now: "2026-12-10T23:30:15.250Z" });
    assert.deepEqual(readdirSync(dir), ["2026-12-11.jsonl"]);
    const [line] = lines(dir, "2026-12-11");
    assert.equal(line.ts, "2026-12-11T00:30:15.250+01:00");
  });

  test("a call just before midnight UTC in summer, at +02:00", async () => {
    const dir = folder();
    await drive({ ...layout({ folder: true }), dir, now: "2026-07-01T22:00:00.000Z" });
    assert.deepEqual(readdirSync(dir), ["2026-07-02.jsonl"]);
    assert.equal(lines(dir, "2026-07-02")[0].ts, "2026-07-02T00:00:00.000+02:00");
  });

  test("the same instant gives the same file in a process set to Tokyo time", async () => {
    const dir = folder();
    await drive({
      ...layout({ folder: true }),
      dir,
      now: "2026-12-10T23:30:15.250Z",
      zone: "Asia/Tokyo",
    });
    assert.deepEqual(readdirSync(dir), ["2026-12-11.jsonl"]);
  });

  test("a line holds the host name and every field of the table, empty ones as empty text", async () => {
    const dir = folder();
    await drive({ ...layout({ folder: true }), dir, now: "2026-12-10T12:00:00.000Z" });
    const [line] = lines(dir, "2026-12-10");
    assert.deepEqual(Object.keys(line), [
      "ts",
      "machine",
      "checkout",
      "session",
      "tool",
      "event",
      "hook",
      "reading",
      "verdict",
      "ms",
      "reason",
      "command",
    ]);
    assert.equal(line.machine, hostname());
    assert.equal(line.hook, "driver.mjs");
    assert.equal(line.verdict, "allow");
    assert.equal(line.session, "");
    assert.equal(line.reason, "");
  });
});

describe("old day files are pruned when the first file of a day is created", () => {
  const NOW = "2026-12-10T12:00:00.000Z";
  const stale = (dir, ...days) => {
    for (const day of days) {
      writeFileSync(join(dir, `${day}.jsonl`), '{"old":true}\n');
    }
  };

  test("a file 31 days old is removed and one 30 days old is kept", async () => {
    const dir = folder();
    stale(dir, "2026-11-09", "2026-11-10", "2026-12-09");
    writeFileSync(join(dir, "notes.txt"), "not a day file");
    await drive({ ...layout({ folder: true }), dir, now: NOW });
    assert.deepEqual(readdirSync(dir).sort(), [
      "2026-11-10.jsonl",
      "2026-12-09.jsonl",
      "2026-12-10.jsonl",
      "notes.txt",
    ]);
  });

  test("the age counts from the Copenhagen day, not the UTC one", async () => {
    const dir = folder();
    // Copenhagen's day is 2026-12-11 here, so 2026-11-10 is 31 days old and 2026-11-11 is 30.
    stale(dir, "2026-11-10", "2026-11-11");
    await drive({
      ...layout({ folder: true }),
      dir,
      now: "2026-12-10T23:30:00.000Z",
    });
    assert.deepEqual(readdirSync(dir).sort(), ["2026-11-11.jsonl", "2026-12-11.jsonl"]);
  });

  test("a second call on the same day prunes nothing more", async () => {
    const dir = folder();
    const copy = layout({ folder: true });
    await drive({ ...copy, dir, now: NOW });
    stale(dir, "2026-11-09");
    await drive({ ...copy, dir, now: NOW });
    assert.ok(existsSync(join(dir, "2026-11-09.jsonl")));
    assert.equal(lines(dir, "2026-12-10").length, 2);
  });
});

describe("appending", () => {
  test("two processes writing at once leave only whole lines", async () => {
    const dir = folder();
    const copy = layout({ folder: true });
    const now = "2026-12-10T12:00:00.000Z";
    await Promise.all([
      drive({ ...copy, dir, now, count: 40, label: "a" }),
      drive({ ...copy, dir, now, count: 40, label: "b" }),
    ]);
    const written = lines(dir, "2026-12-10");
    assert.equal(written.length, 80);
    for (const label of ["a", "b"]) {
      assert.equal(written.filter((line) => line.command.startsWith(`${label} `)).length, 40);
    }
  });

  test("a folder that does not exist yet is made", async () => {
    const dir = join(folder(), "deep", "er");
    await drive({ ...layout({ folder: true }), dir, now: "2026-12-10T12:00:00.000Z" });
    assert.equal(lines(dir, "2026-12-10").length, 1);
  });

  test("a folder that is a file ends in no error and no line", async () => {
    const dir = join(folder(), "a-file");
    writeFileSync(dir, "not a folder");
    const status = await drive({ ...layout({ folder: true }), dir });
    assert.equal(status, 0);
    assert.equal(readFileSync(dir, "utf8"), "not a folder");
  });
});

describe("checkout is the main checkout, found without a process", () => {
  const NOW = "2026-12-10T12:00:00.000Z";
  const checkoutOf = async (copy) => {
    const dir = folder();
    await drive({ ...copy, dir, now: NOW });
    return lines(dir, "2026-12-10")[0].checkout;
  };

  test("from the main checkout itself, whose .git is a folder", async () => {
    const copy = layout({ folder: true });
    assert.equal(await checkoutOf(copy), copy.root);
  });

  test("from a worktree, whose .git is a file naming <main>/.git/worktrees/<name>", async () => {
    const main = join(scratch, "the-main");
    mkdirSync(join(main, ".git/worktrees/wt"), { recursive: true });
    const copy = layout({
      file: `gitdir: ${join(main, ".git/worktrees/wt").replaceAll("\\", "/")}\n`,
    });
    assert.equal(await checkoutOf(copy), resolve(main));
  });

  test("from a worktree whose gitdir is written relative to it", async () => {
    const copy = layout({ file: "gitdir: ../the-relative-main/.git/worktrees/wt\n" });
    assert.equal(await checkoutOf(copy), resolve(copy.root, "../the-relative-main"));
  });

  test("a .git file that names no worktree leaves it empty", async () => {
    assert.equal(
      await checkoutOf(layout({ file: "gitdir: /somewhere/else/.git/modules/x\n" })),
      "",
    );
    assert.equal(await checkoutOf(layout({ file: "not a gitdir line\n" })), "");
  });

  test("no .git at all leaves it empty", async () => {
    assert.equal(await checkoutOf(layout(undefined)), "");
  });

  // Reading a named pipe with no writer never returns, so .git must be a file before it is read.
  test("a .git that is a named pipe leaves it empty and the hook is not held", {
    skip: process.platform === "win32" && "no named pipes on Windows",
  }, async () => {
    const copy = layout(undefined);
    execFileSync("mkfifo", [join(copy.root, ".git")]);
    const dir = folder();
    const status = await drive({ ...copy, dir, now: NOW, timeout: 10_000 });
    assert.equal(status, 0, "the process ended by itself");
    assert.equal(lines(dir, "2026-12-10")[0].checkout, "");
  });

  test("no process is started on the way, from either layout", async () => {
    const main = join(scratch, "the-other-main");
    mkdirSync(join(main, ".git/worktrees/wt"), { recursive: true });
    const worktree = layout({ file: `gitdir: ${join(main, ".git/worktrees/wt")}\n` });
    assert.equal(await checkoutOf(worktree), resolve(main));
    assert.equal(await checkoutOf(layout({ folder: true })).then(Boolean), true);
    assert.equal(readFileSync(STARTED, "utf8"), "");
  });
});
