// harness-v2/63: the runner in this checkout gives every command the verdict the runner before it
// (PR 719's runner) gave; see ratchet-differential.mjs. The recorded verdicts are checked in
// ratchet-differential-corpus.test.mjs; this file checks that it covers the corpus, the commands
// that name a checkout's path, the git-reading hooks, and that the recording still holds.
// How much the corpus file judges: every command in Bash and PowerShell when the checkout's hooks
// are in-process modules. While they are `.sh` scripts that the runner starts as a bash each, the
// corpus is bound by the CI machine's CPU and passes the merge queue's 30-minute check limit, so
// every command is judged once (Bash and PowerShell by turn), and in both tools when its verdicts
// differ.
import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import {
  differences,
  FIXED,
  FIXTURE,
  HERE,
  judged,
  modulesIn,
  PLACED,
  SELECTED,
  selection,
  TOOLS,
  useCheckouts,
  verdicts,
} from "./ratchet-differential.mjs";

const checkouts = useCheckouts("now", "before");

test("the corpus holds allowed and denied commands in both tools", () => {
  const letters = FIXTURE.entries.map((entry) => entry.verdict).join("");
  assert.ok(FIXTURE.entries.length > 2000, `${FIXTURE.entries.length} entries`);
  for (const [k, tool] of TOOLS.entries()) {
    const own = [...letters].filter((_, at) => at % TOOLS.length === k);
    assert.ok(own.includes("a") && own.includes("d"), tool);
  }
});

test("the corpus file judges every command with a recorded verdict exactly once", () => {
  const files = readdirSync(HERE).filter((name) => name.startsWith("ratchet-differential-corpus"));
  assert.deepEqual(files, ["ratchet-differential-corpus.test.mjs"]);
  const source = readFileSync(join(HERE, files[0]), "utf8");
  assert.deepEqual(source.match(/mismatches\([^)]*\)/g), ["mismatches(SELECTED, checkouts.now)"]);
  assert.deepEqual(
    SELECTED.map(({ entry }) => entry),
    FIXED,
  );
  assert.equal(new Set(SELECTED.map(({ entry }) => entry)).size, FIXED.length);
  assert.equal(FIXED.length + PLACED.length, FIXTURE.entries.length);
});

// The rule in ratchet-differential.mjs: the in-process runner judges every command in both tools;
// the runner that starts a bash per hook judges each command once, and in both tools when its two
// recorded verdicts differ.
const RUNS = (chosen) => chosen.reduce((sum, { tools }) => sum + tools.length, 0);
const differs = (entry) => entry.verdict[0] !== entry.verdict[1];

test("with hook modules, every command is judged in Bash and in PowerShell", () => {
  const chosen = selection(FIXED, true);
  assert.deepEqual(
    chosen.map(({ entry }) => entry),
    FIXED,
  );
  for (const { tools } of chosen) assert.deepEqual(tools, [0, 1]);
  assert.equal(RUNS(chosen), FIXED.length * 2);
});

test("with script hooks, every command is judged once and a command whose verdicts differ in both tools", () => {
  const chosen = selection(FIXED, false);
  assert.deepEqual(
    chosen.map(({ entry }) => entry),
    FIXED,
  );
  for (const { entry, tools } of chosen) {
    assert.deepEqual(tools.length, differs(entry) ? 2 : 1, entry.command);
  }
  const both = FIXED.filter(differs).length;
  assert.ok(both > 0);
  assert.equal(RUNS(chosen), FIXED.length + both);
  // Both tools take a turn, so each still reads commands of its own.
  for (const at of [0, 1]) {
    assert.ok(chosen.filter(({ tools }) => tools.length === 1 && tools[0] === at).length > 1000);
  }
  assert.deepEqual(selection(FIXED, false), chosen);
});

test("the checkout's hook list decides how much is judged", () => {
  const dir = mkdtempSync(join(tmpdir(), "ratchet-list-"));
  try {
    const list = (ratchets) => {
      writeFileSync(join(dir, "ratchets.json"), JSON.stringify({ ratchets }));
      return modulesIn(dir);
    };
    assert.equal(list(["block-a", "block-b"]), true);
    assert.equal(list(["block-a", "block-b.sh"]), false);
    assert.equal(list(["block-a.sh"]), false);
    assert.equal(list([]), false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  // This checkout: the corpus file judges what its own hook list calls for.
  const full = modulesIn(join(HERE, ".."));
  assert.equal(
    RUNS(SELECTED),
    full ? FIXED.length * 2 : FIXED.length + FIXED.filter(differs).length,
  );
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
