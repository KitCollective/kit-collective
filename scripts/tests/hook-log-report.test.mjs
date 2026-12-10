import "./offline-github.mjs";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { run } from "../hook-log-report.mjs";

// Seam 4 of the ops spec: the report script, driven as a person would, over an invented Hook log.
// Every line below is made up. A day in the week is in Copenhagen time: December is UTC+1.

const CLI = join(dirname(fileURLToPath(import.meta.url)), "..", "hook-log-report.mjs");
const MARKER = "SECRET-MARKER-7f3a";

/** A temp folder holding the given day files; a record is written as JSON, a string as it is. */
function logFolder(days) {
  const root = mkdtempSync(join(tmpdir(), "hook-log-report-"));
  for (const [name, lines] of Object.entries(days)) {
    const body = lines.map((l) => (typeof l === "string" ? l : JSON.stringify(l))).join("\n");
    writeFileSync(join(root, name), `${body}\n`);
  }
  return root;
}

const line = (ts, hook, verdict, ms, extra = {}) => ({
  ts,
  machine: "box",
  checkout: "/x",
  session: "s1",
  tool: "Bash",
  event: "PreToolUse",
  hook,
  reading: "",
  verdict,
  ms,
  reason: verdict === "deny" ? "no" : "",
  command: "ls",
  ...extra,
});

const NOW = new Date("2026-12-15T10:00:00+01:00");

function json(argv, extra = {}) {
  const result = run({ argv: [...argv, "--json"], env: {}, home: "/nowhere", now: NOW, ...extra });
  assert.equal(result.code, 0, result.stderr);
  return JSON.parse(result.stdout);
}

function text(argv, extra = {}) {
  const result = run({ argv, env: {}, home: "/nowhere", now: NOW, ...extra });
  assert.equal(result.code, 0, result.stderr);
  return result.stdout;
}

/** The whitespace-separated cells of the text line that starts with `hook`. */
const cells = (out, hook, event) =>
  out
    .split("\n")
    .map((l) => l.trim().split(/\s{2,}/))
    .find((c) => c[0] === hook && c[1] === event);

/** Ten timed verdicts: 9 allow, 1 deny; ms 10..100. Median (rank 5) 50, 95th percentile (rank 10) 100. */
function tenTimed(hook, day) {
  return [10, 20, 30, 40, 50, 60, 70, 80, 90, 100].map((ms, i) =>
    line(`${day}T10:${String(i).padStart(2, "0")}:00+01:00`, hook, i === 9 ? "deny" : "allow", ms),
  );
}

test("a fixed Hook log gives fixed rows, counts and nearest-rank times, in JSON and text", () => {
  const dir = logFolder({
    "2026-12-08.jsonl": [
      ...tenTimed("block-dangerous-git.sh", "2026-12-08"),
      line("2026-12-08T11:00:00+01:00", "holdout-guard.mjs", "allow", 7, { event: "PreToolUse" }),
    ],
    "2026-12-09.jsonl": [
      line("2026-12-09T09:00:00+01:00", "block-dangerous-git.sh", "allow", 5, {
        event: "PostToolUse",
      }),
    ],
  });
  const rep = json(["--week", "2026-W50", "--dir", dir]);
  assert.equal(rep.week, "2026-W50");
  assert.equal(rep.from, "2026-12-07");
  assert.equal(rep.to, "2026-12-13");
  assert.deepEqual(rep.rows, [
    {
      hook: "block-dangerous-git.sh",
      event: "PostToolUse",
      allow: 1,
      deny: 0,
      noVerdict: 0,
      medianMs: 5,
      p95Ms: 5,
    },
    {
      hook: "block-dangerous-git.sh",
      event: "PreToolUse",
      allow: 9,
      deny: 1,
      noVerdict: 0,
      medianMs: 50,
      p95Ms: 100,
    },
    {
      hook: "holdout-guard.mjs",
      event: "PreToolUse",
      allow: 1,
      deny: 0,
      noVerdict: 0,
      medianMs: 7,
      p95Ms: 7,
    },
  ]);
  assert.deepEqual(rep.unreadable, []);

  const out = text(["--week", "2026-W50", "--dir", dir]);
  assert.match(out, /2026-W50/);
  assert.deepEqual(cells(out, "block-dangerous-git.sh", "PreToolUse"), [
    "block-dangerous-git.sh",
    "PreToolUse",
    "9",
    "1",
    "0",
    "50",
    "100",
  ]);
  assert.deepEqual(cells(out, "holdout-guard.mjs", "PreToolUse")?.slice(2), [
    "1",
    "0",
    "0",
    "7",
    "7",
  ]);
});

test("the week is Copenhagen time: Sunday 23:59 and Monday 00:00, wherever the line is filed", () => {
  const dir = logFolder({
    // Filed under the UTC day, so some lines sit in the neighbouring day file of their week.
    "2026-12-06.jsonl": [line("2026-12-06T23:30:00Z", "h.sh", "allow", 1)], // Mon 00:30 CET, W50
    "2026-12-13.jsonl": [
      line("2026-12-13T22:59:00Z", "h.sh", "deny", 2), // Sun 23:59 CET, W50
      line("2026-12-13T23:00:00Z", "h.sh", "allow", 3), // Mon 00:00 CET, W51
    ],
    "2026-12-07.jsonl": [line("2026-12-06T22:59:00Z", "h.sh", "allow", 4)], // Sun 23:59 CET, W49
  });
  const w50 = json(["--week", "2026-W50", "--dir", dir]);
  assert.deepEqual(
    w50.rows.map((r) => [r.hook, r.allow, r.deny]),
    [["h.sh", 1, 1]],
  );
  const w51 = json(["--week", "2026-W51", "--dir", dir]);
  assert.deepEqual(
    w51.rows.map((r) => [r.hook, r.allow, r.deny]),
    [["h.sh", 1, 0]],
  );
  const w49 = json(["--week", "2026-W49", "--dir", dir]);
  assert.deepEqual(
    w49.rows.map((r) => [r.hook, r.allow, r.deny]),
    [["h.sh", 1, 0]],
  );
});

test("2026-W53 ends on Sunday 2027-01-03 and 2027-W01 starts on Monday 2027-01-04", () => {
  const dir = logFolder({
    "2026-12-27.jsonl": [line("2026-12-27T23:59:00+01:00", "h.sh", "allow", 1)], // Sun, W52
    "2026-12-28.jsonl": [line("2026-12-28T00:00:00+01:00", "h.sh", "allow", 2)], // Mon, W53
    "2027-01-03.jsonl": [line("2027-01-03T23:59:00+01:00", "h.sh", "deny", 3)], // Sun, W53
    "2027-01-04.jsonl": [line("2027-01-04T00:00:00+01:00", "h.sh", "allow", 4)], // Mon, 2027-W01
  });
  const w53 = json(["--week", "2026-W53", "--dir", dir]);
  assert.equal(w53.from, "2026-12-28");
  assert.equal(w53.to, "2027-01-03");
  assert.deepEqual(
    w53.rows.map((r) => [r.allow, r.deny, r.medianMs]),
    [[1, 1, 2]],
  );
  const w1 = json(["--week", "2027-W01", "--dir", dir]);
  assert.equal(w1.from, "2027-01-04");
  assert.equal(w1.to, "2027-01-10");
  assert.deepEqual(
    w1.rows.map((r) => [r.allow, r.deny]),
    [[1, 0]],
  );
  const w52 = json(["--week", "2026-W52", "--dir", dir]);
  assert.deepEqual(
    w52.rows.map((r) => [r.allow, r.deny]),
    [[1, 0]],
  );
});

test("no-verdict lines are counted and kept out of the times", () => {
  const dir = logFolder({
    "2026-12-08.jsonl": [
      line("2026-12-08T10:00:00+01:00", "crashy.mjs", "no-verdict", 60000),
      line("2026-12-08T10:01:00+01:00", "crashy.mjs", "no-verdict", 60000),
      line("2026-12-08T10:02:00+01:00", "slowish.mjs", "allow", 20),
      line("2026-12-08T10:03:00+01:00", "slowish.mjs", "no-verdict", 60000),
    ],
  });
  const rep = json(["--week", "2026-W50", "--dir", dir]);
  assert.deepEqual(rep.rows, [
    {
      hook: "crashy.mjs",
      event: "PreToolUse",
      allow: 0,
      deny: 0,
      noVerdict: 2,
      medianMs: null,
      p95Ms: null,
    },
    {
      hook: "slowish.mjs",
      event: "PreToolUse",
      allow: 1,
      deny: 0,
      noVerdict: 1,
      medianMs: 20,
      p95Ms: 20,
    },
  ]);
  const crashy = cells(text(["--week", "2026-W50", "--dir", dir]), "crashy.mjs", "PreToolUse");
  assert.deepEqual(crashy?.slice(2), ["0", "0", "2", "-", "-"]);
});

test("a missing ms keeps the line in the counts and out of the times", () => {
  const noMs = line("2026-12-08T10:00:00+01:00", "h.sh", "allow", 0);
  delete noMs.ms;
  const dir = logFolder({
    "2026-12-08.jsonl": [noMs, line("2026-12-08T10:01:00+01:00", "h.sh", "allow", 8)],
  });
  const [row] = json(["--week", "2026-W50", "--dir", dir]).rows;
  assert.equal(row.allow, 2);
  assert.equal(row.medianMs, 8);
  assert.equal(row.p95Ms, 8);
});

test("neither output holds a command or a reason", () => {
  const dir = logFolder({
    "2026-12-08.jsonl": [
      line("2026-12-08T10:00:00+01:00", "h.sh", "deny", 5, {
        command: `curl -H "x-key: ${MARKER}"`,
        reason: `leaks ${MARKER}`,
      }),
      `{"not": "readable", "command": "${MARKER}"`,
    ],
  });
  const asJson = run({
    argv: ["--week", "2026-W50", "--dir", dir, "--json"],
    env: {},
    home: "/x",
    now: NOW,
  });
  const asText = run({ argv: ["--week", "2026-W50", "--dir", dir], env: {}, home: "/x", now: NOW });
  for (const result of [asJson, asText]) {
    assert.equal(result.code, 0, result.stderr);
    assert.ok(!result.stdout.includes(MARKER), result.stdout);
    assert.ok(!result.stderr.includes(MARKER), result.stderr);
  }
  assert.equal(JSON.parse(asJson.stdout).rows[0].deny, 1);
});

test("unreadable lines are listed by file and line number, in both outputs", () => {
  const good = line("2026-12-09T10:00:00+01:00", "h.sh", "allow", 3);
  const noTs = { ...good };
  delete noTs.ts;
  const noHook = { ...good };
  delete noHook.hook;
  const dir = logFolder({
    "2026-12-09.jsonl": [
      good,
      "this is not json",
      noTs,
      noHook,
      { ...good, verdict: "maybe" },
      { ...good, ts: "yesterday-ish" },
      good,
    ],
    "2026-12-10.jsonl": ["[1, 2]", good],
  });
  const rep = json(["--week", "2026-W50", "--dir", dir]);
  assert.deepEqual(rep.unreadable, [
    { file: "2026-12-09.jsonl", line: 2 },
    { file: "2026-12-09.jsonl", line: 3 },
    { file: "2026-12-09.jsonl", line: 4 },
    { file: "2026-12-09.jsonl", line: 5 },
    { file: "2026-12-09.jsonl", line: 6 },
    { file: "2026-12-10.jsonl", line: 1 },
  ]);
  assert.equal(rep.rows[0].allow, 3);
  const out = text(["--week", "2026-W50", "--dir", dir]);
  assert.match(out, /6 unreadable/);
  for (const at of ["2026-12-09.jsonl:2", "2026-12-09.jsonl:6", "2026-12-10.jsonl:1"]) {
    assert.ok(out.includes(at), `${at} missing in:\n${out}`);
  }
});

test("a missing folder and an empty week say so and exit 0, with no rows", () => {
  const missing = join(mkdtempSync(join(tmpdir(), "hook-log-report-")), "nope");
  const empty = logFolder({
    "2026-12-01.jsonl": [line("2026-12-01T10:00:00+01:00", "h.sh", "allow", 3)],
  });
  for (const [dir, note] of [
    [missing, /no Hook log folder/i],
    [empty, /no hook verdicts/i],
  ]) {
    const asText = run({
      argv: ["--week", "2026-W50", "--dir", dir],
      env: {},
      home: "/x",
      now: NOW,
    });
    assert.equal(asText.code, 0);
    assert.match(asText.stdout, note);
    const rep = json(["--week", "2026-W50", "--dir", dir]);
    assert.deepEqual(rep.rows, []);
    assert.equal(rep.noData, true);
  }
});

test("an unknown option or a malformed week prints usage to stderr and exits 2", () => {
  for (const argv of [
    ["--bogus"],
    ["--week", "2026-53"],
    ["--week", "2026-W54"],
    ["--week", "2026-W00"],
    ["--week", "2025-W53"], // 2025 has 52 ISO weeks
    ["--week"],
    ["extra"],
  ]) {
    const result = run({ argv, env: {}, home: "/x", now: NOW });
    assert.equal(result.code, 2, argv.join(" "));
    assert.equal(result.stdout, "");
    assert.match(result.stderr, /usage:/i);
  }
});

test("the default folder is KC_HOOK_LOG_DIR, else the Hook log under home; --dir beats both", () => {
  const fromEnv = logFolder({
    "2026-12-08.jsonl": [line("2026-12-08T10:00:00+01:00", "from-env.sh", "allow", 1)],
  });
  const home = mkdtempSync(join(tmpdir(), "hook-log-home-"));
  const homeLog = join(home, ".kc", "hook-log");
  mkdirSync(homeLog, { recursive: true });
  writeFileSync(
    join(homeLog, "2026-12-08.jsonl"),
    `${JSON.stringify(line("2026-12-08T10:00:00+01:00", "from-home.sh", "allow", 1))}\n`,
  );
  const explicit = logFolder({
    "2026-12-08.jsonl": [line("2026-12-08T10:00:00+01:00", "from-flag.sh", "allow", 1)],
  });
  const hooks = (argv, env) => json(argv, { env, home }).rows.map((r) => r.hook);

  assert.deepEqual(hooks(["--week", "2026-W50"], { KC_HOOK_LOG_DIR: fromEnv }), ["from-env.sh"]);
  assert.deepEqual(hooks(["--week", "2026-W50"], {}), ["from-home.sh"]);
  assert.deepEqual(hooks(["--week", "2026-W50"], { KC_HOOK_LOG_DIR: "" }), ["from-home.sh"]);
  assert.deepEqual(hooks(["--week", "2026-W50", "--dir", explicit], { KC_HOOK_LOG_DIR: fromEnv }), [
    "from-flag.sh",
  ]);
});

test("without --week the report covers the last full week before now, in Copenhagen time", () => {
  const dir = logFolder({
    "2026-12-08.jsonl": [line("2026-12-08T10:00:00+01:00", "h.sh", "allow", 1)],
    "2027-01-01.jsonl": [line("2027-01-01T10:00:00+01:00", "h.sh", "allow", 1)],
  });
  const at = (iso) => json(["--dir", dir], { now: new Date(iso) });
  assert.equal(at("2026-12-15T10:00:00+01:00").week, "2026-W50"); // Tuesday of W51
  assert.equal(at("2026-12-14T00:00:00+01:00").week, "2026-W50"); // Monday 00:00 of W51
  assert.equal(at("2026-12-13T23:30:00Z").week, "2026-W50"); // Monday 00:30 Copenhagen
  assert.equal(at("2026-12-13T22:30:00Z").week, "2026-W49"); // still Sunday in Copenhagen
  assert.equal(at("2027-01-05T10:00:00+01:00").week, "2026-W53");
  assert.equal(at("2027-01-12T10:00:00+01:00").week, "2027-W01");
});

test("the script runs as a command", () => {
  const dir = logFolder({
    "2026-12-08.jsonl": [line("2026-12-08T10:00:00+01:00", "h.sh", "allow", 4)],
  });
  const ok = spawnSync(process.execPath, [CLI, "--week", "2026-W50", "--dir", dir, "--json"], {
    encoding: "utf8",
  });
  assert.equal(ok.status, 0, ok.stderr);
  assert.equal(JSON.parse(ok.stdout).rows[0].hook, "h.sh");
  const bad = spawnSync(process.execPath, [CLI, "--nope"], { encoding: "utf8" });
  assert.equal(bad.status, 2);
  assert.match(bad.stderr, /usage:/i);
});
