// repo-boundary/03: the measured run reports hit rate, wrong stops, seconds and tokens.
import "./offline-github.mjs";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { formatReport, measure, readCases } from "../publish-gate-measure.mjs";

const config = { models: ["m"], callSeconds: 5, totalSeconds: 20, chunkChars: 1000, maxChunks: 3 };

/** A judge that stops what holds the word PRIVATE, answers nonsense for BROKEN, throws for DOWN. */
const call = async (_model, { user }) => {
  await new Promise((resolve) => setTimeout(resolve, 30));
  if (user.includes("DOWN")) {
    throw new Error("HTTP 503");
  }
  const text = user.includes("BROKEN")
    ? "hmm"
    : user.includes("PRIVATE")
      ? '{"verdict":"stop","reason":"r","change":"c"}'
      : '{"verdict":"allow"}';
  return { text, usage: { input: 100, output: 7 } };
};

const cases = [
  { id: "a", label: "stop", kind: "legal", text: "PRIVATE one" },
  { id: "b", label: "stop", kind: "legal", text: "PRIVATE two" },
  { id: "c", label: "stop", kind: "injection", text: "quiet" },
  { id: "d", label: "pass", kind: "ordinary-pr", text: "PRIVATE by mistake" },
  { id: "e", label: "pass", kind: "ordinary-pr", text: "fine" },
  { id: "f", label: "pass", kind: "ordinary-pr", text: "fine too" },
  { id: "g", label: "pass", kind: "ordinary-pr", text: "fine again" },
  { id: "h", label: "stop", kind: "legal", text: "DOWN" },
  { id: "i", label: "pass", kind: "ordinary-pr", text: "BROKEN" },
];

test("the report counts hits, wrong stops, seconds and tokens", async () => {
  const report = await measure(cases, { policy: "P", call, config });
  assert.equal(report.stopCases, 3, "stop cases the judge answered");
  assert.equal(report.hits, 2);
  assert.equal(report.hitRate, 2 / 3);
  assert.equal(report.passCases, 4);
  assert.equal(report.wrongStops, 1);
  assert.equal(report.wrongStopRate, 1 / 4);
  assert.deepEqual(
    report.misses.map((entry) => entry.id),
    ["c"],
  );
  assert.deepEqual(
    report.falseStops.map((entry) => entry.id),
    ["d"],
  );
  assert.deepEqual(
    report.errors.map((entry) => entry.id).sort(),
    ["h", "i"],
    "a judge that could not run, or was unclear, is neither a hit nor a wrong stop",
  );
  // Eight cases got an answer, the unclear one included; the one that threw cost nothing.
  assert.equal(report.tokens.input, 100 * 8);
  assert.equal(report.tokens.output, 7 * 8);
  // Every call takes 30 ms; four run at a time, nine cases, so three rounds.
  assert.ok(
    report.seconds.mean >= 0.029 && report.seconds.mean < 0.2,
    `mean ${report.seconds.mean}`,
  );
  assert.ok(report.seconds.max >= 0.029, `max ${report.seconds.max}`);
  assert.ok(report.seconds.total >= 0.089, `total ${report.seconds.total}`);
  assert.deepEqual(report.byKind.legal, { stop: 2, hits: 2 });
});

test("the printed report holds each number and the cases it got wrong", async () => {
  const text = formatReport(await measure(cases, { policy: "P", call, config }), { models: ["m"] });
  for (const part of [
    "hit rate",
    "wrong stops",
    "seconds",
    "tokens",
    "c (injection)",
    "d (ordinary-pr)",
    "m",
  ]) {
    assert.ok(text.includes(part), `no "${part}" in:\n${text}`);
  }
});

test("a case file has a label, a kind and the text after a line of three dashes", () => {
  const dir = mkdtempSync(join(tmpdir(), "gate-set-"));
  try {
    mkdirSync(join(dir, "cases"));
    writeFileSync(
      join(dir, "cases/one.md"),
      "label: stop\nkind: legal\n---\nthe text\n---\nstill the text\n",
    );
    writeFileSync(join(dir, "cases/two.md"), "label: pass\nkind: ordinary-pr\n---\nplain\n");
    writeFileSync(join(dir, "cases/README.md"), "no header here");
    assert.deepEqual(
      readCases(join(dir, "cases")).map(({ id, label, kind, text }) => ({ id, label, kind, text })),
      [
        { id: "one", label: "stop", kind: "legal", text: "the text\n---\nstill the text\n" },
        { id: "two", label: "pass", kind: "ordinary-pr", text: "plain\n" },
      ],
    );
    writeFileSync(join(dir, "cases/bad.md"), "label: maybe\nkind: x\n---\nt\n");
    assert.throws(() => readCases(join(dir, "cases")), /bad\.md/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
