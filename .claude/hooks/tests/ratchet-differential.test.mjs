// harness-v2/63: the runner that loads the hooks as modules gives every command the verdict the
// runner before it (PR 719's runner, development at BEFORE) gave. The commands are every command the hook
// tests sent to a ratchet hook or the runner, read once in Bash and once in PowerShell; their
// verdicts from the runner at BEFORE are in scripts/tests/fixtures/ratchet-differential.json.
// A part of them is judged again by the runner at BEFORE, taken from git history, to show that the
// recorded verdicts are still what it says here.
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import {
  chmodSync,
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { availableParallelism, tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";

const REPO = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const BEFORE = "78a22d01ab47a90849b8ca9ebb78b26968d6b193";
const FIXTURE = JSON.parse(
  readFileSync(join(REPO, "scripts/tests/fixtures/ratchet-differential.json"), "utf8"),
);
const TOOLS = ["Bash", "PowerShell"];
const DB_VARS = [
  "DATABASE_URL",
  "API_TEST_DATABASE_URL",
  "KIT_DB_TEST_DATABASE_URL",
  "SEED_APIFY_TEST_DATABASE_URL",
  "SEED_FKAPI_TEST_DATABASE_URL",
];

let scratch;
const checkouts = {};

const git = (cwd, ...args) =>
  execFileSync("git", ["-C", cwd, "-c", "user.name=t", "-c", "user.email=t@t", ...args], {
    encoding: "utf8",
  });

const write = (path, text) => {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
};

/**
 * A scratch checkout as ratchets.test.mjs builds it: development pushed to origin, a worktree
 * `stale` one commit behind it, an uncommitted Danish identifier. `place` puts the hooks in.
 */
function checkout(dir, place) {
  const bare = join(dir, "origin.git");
  const root = join(dir, "main");
  const stale = join(dir, "stale");
  execFileSync("git", ["init", "-q", "--bare", "-b", "development", bare]);
  execFileSync("git", ["clone", "-q", bare, root], { stdio: "ignore" });
  git(root, "checkout", "-q", "-b", "development");
  place(join(root, ".claude/hooks"));
  write(join(root, "packages/db/migrations/0001_first.sql"), "-- lane\n");
  write(join(root, "src/screen.ts"), "export const ready = true;\n");
  // The pre-push hook in place, so that the push check does not deny every push as unhooked; its
  // attributes keep it LF in the stale worktree too, where Windows would write CRLF.
  for (const file of [".githooks/pre-push", ".githooks/.gitattributes"]) {
    write(join(root, file), readFileSync(join(REPO, file)));
  }
  chmodSync(join(root, ".githooks/pre-push"), 0o755);
  git(root, "config", "core.hooksPath", ".githooks");
  git(root, "add", "-A");
  git(root, "commit", "-q", "-m", "base");
  git(root, "push", "-q", "origin", "development");
  git(root, "worktree", "add", "-q", "-b", "stale", stale, "development");
  write(join(root, "moved-on"), "x\n");
  git(root, "add", "-A");
  git(root, "commit", "-q", "-m", "moved on");
  git(root, "push", "-q", "origin", "development");
  write(join(root, "src/screen.ts"), "export function KontoindstillingerScreen() {}\n");
  return { root, stale };
}

before(() => {
  scratch = realpathSync(mkdtempSync(join(tmpdir(), "ratchet-differential-")));
  checkouts.now = checkout(join(scratch, "now"), (to) =>
    cpSync(join(REPO, ".claude/hooks"), to, { recursive: true }),
  );
  checkouts.before = checkout(join(scratch, "before"), (to) => {
    const files = git(REPO, "ls-tree", "-r", "--name-only", BEFORE, ".claude/hooks")
      .split("\n")
      .filter(Boolean);
    for (const file of files) {
      const body = execFileSync("git", ["-C", REPO, "show", `${BEFORE}:${file}`]);
      write(join(to, file.slice(".claude/hooks/".length)), body);
    }
  });
});

after(() => rmSync(scratch, { recursive: true, force: true }));

/** The command of a corpus entry in a checkout; a long one is stored as a repeated line. */
function commandOf(entry, { root, stale }) {
  const text =
    entry.command ?? entry.repeat[0] + entry.repeat[1].repeat(entry.repeat[2]) + entry.repeat[3];
  return text.replaceAll("{{stale}}", stale).replaceAll("{{root}}", root);
}

/** One checkout's runner on one command in one tool, as Claude Code starts it. */
function judged(command, tool, place, extra = {}) {
  const env = { ...process.env };
  for (const name of DB_VARS) {
    delete env[name];
  }
  const payload = JSON.stringify({ tool_name: tool, cwd: place.root, tool_input: { command } });
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [join(place.root, ".claude/hooks/ratchets.mjs")], {
      env: { ...env, ...extra },
      stdio: ["pipe", "ignore", "pipe"],
    });
    let stderr = "";
    child.stderr.on("data", (chunk) => {
      stderr += chunk;
    });
    child.on("error", reject);
    child.on("close", (status) => resolve({ status, stderr }));
    child.stdin.end(payload);
  });
}

/** The verdict (`a` allow, `d` deny) of one checkout's runner on one entry in one tool. */
async function verdict(entry, tool, place) {
  const { status, stderr } = await judged(commandOf(entry, place), tool, place, entry.env);
  if (status === 0) return "a";
  if (status === 2) return "d";
  throw new Error(`runner exited ${status}: ${stderr}`);
}

/** Each entry's verdicts from one checkout, as the fixture writes them: one letter per tool. */
async function verdicts(entries, place) {
  const jobs = entries.flatMap((entry) => TOOLS.map((tool) => ({ entry, tool })));
  const answers = new Map();
  let next = 0;
  await Promise.all(
    Array.from({ length: availableParallelism() }, async () => {
      while (next < jobs.length) {
        const job = jobs[next];
        next += 1;
        answers.set(job, await verdict(job.entry, job.tool, place));
      }
    }),
  );
  return entries.map((entry) =>
    jobs
      .filter((job) => job.entry === entry)
      .map((job) => answers.get(job))
      .join(""),
  );
}

/** The entries whose verdicts differ from the recorded ones, readable in a failure. */
function differences(entries, got) {
  return entries.flatMap((entry, k) =>
    got[k] === entry.verdict
      ? []
      : [
          {
            command: commandOf(entry, { root: "{{root}}", stale: "{{stale}}" }).slice(0, 300),
            env: entry.env,
            recorded: entry.verdict,
            now: got[k],
          },
        ],
  );
}

test("the corpus holds allowed and denied commands in both tools", () => {
  const letters = FIXTURE.entries.map((entry) => entry.verdict).join("");
  assert.ok(FIXTURE.entries.length > 2000, `${FIXTURE.entries.length} entries`);
  for (const [k, tool] of TOOLS.entries()) {
    const own = [...letters].filter((_, at) => at % TOOLS.length === k);
    assert.ok(own.includes("a") && own.includes("d"), tool);
  }
});

// A command that names a checkout's path reads it as this platform writes it (`C:\...` or `/tmp/...`),
// and a hook may read the two differently, so its verdict was recorded on one platform only. Those
// commands are judged by both runners here instead, on whichever platform runs the test.
const placed = (entry) => JSON.stringify(entry).includes("{{");
const FIXED = FIXTURE.entries.filter((entry) => !placed(entry));
const PLACED = FIXTURE.entries.filter(placed);

test("every command from the hook tests gets the verdict the runner before gave it, in Bash and PowerShell", async () => {
  const got = await verdicts(FIXED, checkouts.now);
  assert.deepEqual(differences(FIXED, got), []);
});

test("a command that names a checkout's path gets the same verdict from both runners, in Bash and PowerShell", async () => {
  assert.ok(PLACED.length > 0);
  const [now, then] = await Promise.all([
    verdicts(PLACED, checkouts.now),
    verdicts(PLACED, checkouts.before),
  ]);
  const recorded = PLACED.map((entry, k) => ({ ...entry, verdict: then[k] }));
  assert.deepEqual(differences(recorded, now), []);
});

// The hooks that read git still deny their cases through the whole runner, 20 times each, all at
// once: a stale branch push, a migration prefix already on the lane, a Danish identifier staged.
for (const [name, bash, powershell, reason] of [
  [
    "block-push-behind-development",
    ({ stale }) => `cd '${stale}' && git push`,
    ({ stale }) => `Set-Location '${stale}'; git.exe push`,
    /behind origin\/development/,
  ],
  [
    "block-migration-prefix-collision",
    () => "git add packages/db/migrations/0001_other.sql",
    () => "git.exe add packages\\db\\migrations\\0001_other.sql",
    /migration prefix 0001/,
  ],
  [
    "block-danish-code-identifiers",
    () => "git add -A",
    () => "GIT.exe add -A",
    /Danish code identifiers/,
  ],
]) {
  test(`${name} denies its case 20 times at once through the runner, in Bash and PowerShell`, async () => {
    const runs = Array.from({ length: 20 }, () => [
      judged(bash(checkouts.now), "Bash", checkouts.now),
      judged(powershell(checkouts.now), "PowerShell", checkouts.now),
    ]).flat();
    for (const { status, stderr } of await Promise.all(runs)) {
      assert.equal(status, 2, stderr);
      assert.match(stderr, reason);
    }
  });
}

test("the runner before still gives the recorded verdicts", async () => {
  // Every 50th entry: the runner before starts a bash per hook, too slow for the whole corpus in
  // every run.
  const sample = FIXED.filter((_, k) => k % 50 === 0);
  const got = await verdicts(sample, checkouts.before);
  assert.deepEqual(differences(sample, got), []);
});
