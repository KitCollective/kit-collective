// harness-v2/63: what the differential tests share. The runner in this checkout ("now") must give
// every command the verdict the runner before it (PR 719's runner, development at BEFORE) gave. The
// commands are every command the hook tests sent to a ratchet hook or the runner, read once in Bash
// and once in PowerShell; their verdicts from the runner at BEFORE are in
// scripts/tests/fixtures/ratchet-differential.json. The corpus is judged in
// ratchet-differential-corpus.test.mjs; one file, since splitting it across files did not make it
// faster on a CI machine whose CPU it fills.
//
// The rule for how much is judged (see `selection`): when every hook in the checkout's ratchet list
// is an in-process module, every command in both tools (2988 x 2 runs). While the list still holds
// `.sh` hooks, which the runner starts as a bash each, judging the corpus is bound by the CI
// machine's CPU and passes the merge queue's 30-minute check limit; then every command is judged
// once, in Bash and PowerShell by turn, and each command whose Bash and PowerShell verdicts differ
// is judged in both (2988 + 146 runs).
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
import { after, before } from "node:test";
import { fileURLToPath } from "node:url";

export const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = join(HERE, "..", "..", "..");
const BEFORE = "78a22d01ab47a90849b8ca9ebb78b26968d6b193";
export const FIXTURE = JSON.parse(
  readFileSync(join(REPO, "scripts/tests/fixtures/ratchet-differential.json"), "utf8"),
);
export const TOOLS = ["Bash", "PowerShell"];
const DB_VARS = [
  "DATABASE_URL",
  "API_TEST_DATABASE_URL",
  "KIT_DB_TEST_DATABASE_URL",
  "SEED_APIFY_TEST_DATABASE_URL",
  "SEED_FKAPI_TEST_DATABASE_URL",
];

// A command that names a checkout's path reads it as this platform writes it (`C:\...` or `/tmp/...`),
// and a hook may read the two differently, so its verdict was recorded on one platform only. Those
// commands are judged by both runners instead, on whichever platform runs the test.
const placed = (entry) => JSON.stringify(entry).includes("{{");
export const FIXED = FIXTURE.entries.filter((entry) => !placed(entry));
export const PLACED = FIXTURE.entries.filter(placed);

/** Whether the ratchet list in `hooks` names only in-process hook modules, no `.sh` script hooks. */
export function modulesIn(hooks) {
  const { ratchets } = JSON.parse(readFileSync(join(hooks, "ratchets.json"), "utf8"));
  return ratchets.length > 0 && ratchets.every((entry) => !entry.endsWith(".sh"));
}

/**
 * Which tools (indexes into TOOLS) judge each entry. With the in-process runner (`modules`), every
 * entry in both. With the runner that starts a bash per hook, the corpus is bound by the CI
 * machine's CPU and would pass the merge queue's 30-minute check limit, so each entry is judged in
 * one tool, Bash and PowerShell in turn, and an entry whose two recorded verdicts differ in both.
 */
export function selection(entries, modules) {
  return entries.map((entry, k) => ({
    entry,
    tools: modules || entry.verdict[0] !== entry.verdict[1] ? [0, 1] : [k % 2],
  }));
}

/** What ratchet-differential-corpus.test.mjs judges in this checkout. */
export const SELECTED = selection(FIXED, modulesIn(join(REPO, ".claude/hooks")));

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
  // The call to the publish gate (repo-boundary/03) needs a model and a policy file, neither of
  // which is in this scratch checkout, so it is left off the shim; publish-gate.test.mjs pushes
  // with the shim as it is.
  for (const file of [".githooks/pre-push", ".githooks/.gitattributes"]) {
    const text = readFileSync(join(REPO, file), "utf8");
    write(
      join(root, file),
      text
        .split("\n")
        .filter((line) => !line.includes("publish-gate.mjs"))
        .join("\n"),
    );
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

const PLACES = {
  now: (to) => cpSync(join(REPO, ".claude/hooks"), to, { recursive: true }),
  before: (to) => {
    const files = git(REPO, "ls-tree", "-r", "--name-only", BEFORE, ".claude/hooks")
      .split("\n")
      .filter(Boolean);
    for (const file of files) {
      const body = execFileSync("git", ["-C", REPO, "show", `${BEFORE}:${file}`]);
      write(join(to, file.slice(".claude/hooks/".length)), body);
    }
  },
};

/** Builds the named checkouts (`now`, `before`) before the file's tests and removes them after. */
export function useCheckouts(...names) {
  const checkouts = {};
  let scratch;
  before(() => {
    scratch = realpathSync(mkdtempSync(join(tmpdir(), "ratchet-differential-")));
    for (const name of names) {
      checkouts[name] = checkout(join(scratch, name), PLACES[name]);
    }
  });
  after(() => rmSync(scratch, { recursive: true, force: true }));
  return checkouts;
}

/** The command of a corpus entry in a checkout; a long one is stored as a repeated line. */
function commandOf(entry, { root, stale }) {
  const text =
    entry.command ?? entry.repeat[0] + entry.repeat[1].repeat(entry.repeat[2]) + entry.repeat[3];
  return text.replaceAll("{{stale}}", stale).replaceAll("{{root}}", root);
}

/** One checkout's runner on one command in one tool, as Claude Code starts it. */
export function judged(command, tool, place, extra = {}) {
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
export async function verdicts(entries, place) {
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

/** The runs of `selected` ({ entry, tools }) whose verdict differs from the recorded one. */
export async function mismatches(selected, place) {
  const jobs = selected.flatMap(({ entry, tools }) => tools.map((at) => ({ entry, at })));
  const found = [];
  let next = 0;
  await Promise.all(
    Array.from({ length: availableParallelism() }, async () => {
      while (next < jobs.length) {
        const { entry, at } = jobs[next];
        next += 1;
        const now = await verdict(entry, TOOLS[at], place);
        if (now !== entry.verdict[at]) {
          found.push({
            command: commandOf(entry, { root: "{{root}}", stale: "{{stale}}" }).slice(0, 300),
            env: entry.env,
            tool: TOOLS[at],
            recorded: entry.verdict[at],
            now,
          });
        }
      }
    }),
  );
  return found;
}

/** The entries whose verdicts differ from the recorded ones, readable in a failure. */
export function differences(entries, got) {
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
