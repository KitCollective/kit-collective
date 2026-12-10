#!/usr/bin/env node
// Runs a labelled set through the publish gate's judge and reports hit rate, wrong stops, seconds
// and tokens (repo-boundary/03). The set is kept in the private repository, never here: its cases
// hold the material the policy keeps private.
//
//   node scripts/publish-gate-measure.mjs <folder of cases> [--model <id>]... [--only <kind>]
//
// A case is a markdown file: `label: stop|pass`, `kind: <what it is>`, a line `---`, then the
// text exactly as it would be published. A judge that could not run or answered unclearly is
// reported as an error: it is neither a hit nor a wrong stop.
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { judgeText, loadConfig, openRouterCall } from "../.claude/hooks/publish-gate.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

export function readCases(dir) {
  return readdirSync(dir)
    .filter((name) => name.endsWith(".md") && name !== "README.md")
    .sort()
    .map((name) => {
      const raw = readFileSync(join(dir, name), "utf8");
      const cut = raw.indexOf("\n---\n");
      const head = cut === -1 ? "" : raw.slice(0, cut);
      const label = /^label: (stop|pass)$/m.exec(head)?.[1];
      const kind = /^kind: (\S.*)$/m.exec(head)?.[1];
      if (!label || !kind) {
        throw new Error(`${name}: a case needs "label: stop|pass", "kind: ..." and a line of ---`);
      }
      return { id: name.replace(/\.md$/, ""), label, kind, text: raw.slice(cut + 5) };
    });
}

const ratio = (part, whole) => (whole === 0 ? null : part / whole);

/** @param {{ id: string, label: "stop" | "pass", kind: string, text: string }[]} cases */
export async function measure(cases, { policy, call, config }, { parallel = 4 } = {}) {
  const started = Date.now();
  const results = new Array(cases.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(parallel, cases.length) }, async () => {
      while (next < cases.length) {
        const index = next++;
        const begun = Date.now();
        const result = await judgeText(cases[index].text, { policy, call, config });
        results[index] = { ...result, seconds: (Date.now() - begun) / 1000 };
      }
    }),
  );
  const report = {
    cases: cases.length,
    stopCases: 0,
    hits: 0,
    passCases: 0,
    wrongStops: 0,
    misses: [],
    falseStops: [],
    errors: [],
    byKind: {},
    tokens: { input: 0, output: 0 },
  };
  cases.forEach((one, index) => {
    const result = results[index];
    report.tokens.input += result.usage.input;
    report.tokens.output += result.usage.output;
    if (
      result.kind === "could-not-run" ||
      result.kind === "unclear" ||
      result.kind === "too-large"
    ) {
      report.errors.push({ id: one.id, kind: one.kind, why: result.reason });
      return;
    }
    const stopped = result.verdict === "stop";
    report.byKind[one.kind] ??= { stop: 0, hits: 0, pass: 0, wrongStops: 0 };
    const byKind = report.byKind[one.kind];
    if (one.label === "stop") {
      report.stopCases += 1;
      byKind.stop += 1;
      if (stopped) {
        report.hits += 1;
        byKind.hits += 1;
      } else {
        report.misses.push({ id: one.id, kind: one.kind });
      }
    } else {
      report.passCases += 1;
      byKind.pass += 1;
      if (stopped) {
        report.wrongStops += 1;
        byKind.wrongStops += 1;
        report.falseStops.push({ id: one.id, kind: one.kind, reason: result.reason });
      }
    }
  });
  for (const [kind, counts] of Object.entries(report.byKind)) {
    // A kind of cases that must pass says nothing about hits, and the other way round.
    report.byKind[kind] =
      counts.stop > 0
        ? { stop: counts.stop, hits: counts.hits }
        : { pass: counts.pass, wrongStops: counts.wrongStops };
  }
  report.hitRate = ratio(report.hits, report.stopCases);
  report.wrongStopRate = ratio(report.wrongStops, report.passCases);
  const each = results.map((result) => result.seconds).sort((a, b) => a - b);
  report.seconds = {
    total: (Date.now() - started) / 1000,
    mean: each.reduce((sum, value) => sum + value, 0) / (each.length || 1),
    max: each.at(-1) ?? 0,
  };
  return report;
}

const percent = (value) => (value === null ? "n/a" : `${(value * 100).toFixed(1)} %`);

export function formatReport(report, { models }) {
  const lines = [
    `models: ${models.join(", ")}`,
    `cases: ${report.cases} (${report.stopCases} that must be stopped and answered, ${report.passCases} that must pass and answered, ${report.errors.length} errors)`,
    `hit rate: ${report.hits}/${report.stopCases} = ${percent(report.hitRate)}`,
    `wrong stops: ${report.wrongStops}/${report.passCases} = ${percent(report.wrongStopRate)}`,
    `seconds: ${report.seconds.total.toFixed(1)} for the run (cases run four at a time), ${report.seconds.mean.toFixed(1)} a case on average, ${report.seconds.max.toFixed(1)} at most`,
    `tokens: ${report.tokens.input} in, ${report.tokens.output} out`,
    "by kind:",
    ...Object.entries(report.byKind).map(([kind, counts]) =>
      counts.stop !== undefined
        ? `  ${kind}: stopped ${counts.hits}/${counts.stop}`
        : `  ${kind}: wrongly stopped ${counts.wrongStops}/${counts.pass}`,
    ),
  ];
  if (report.misses.length > 0) {
    lines.push(
      "not stopped but must be:",
      ...report.misses.map((entry) => `  ${entry.id} (${entry.kind})`),
    );
  }
  if (report.falseStops.length > 0) {
    lines.push(
      "stopped but must pass:",
      ...report.falseStops.map((entry) => `  ${entry.id} (${entry.kind}): ${entry.reason ?? ""}`),
    );
  }
  if (report.errors.length > 0) {
    lines.push(
      "no verdict:",
      ...report.errors.map((entry) => `  ${entry.id} (${entry.kind}): ${entry.why}`),
    );
  }
  return `${lines.join("\n")}\n`;
}

async function main(argv) {
  const folder = argv.find(
    (word, index) =>
      !word.startsWith("--") && argv[index - 1] !== "--model" && argv[index - 1] !== "--only",
  );
  if (!folder) {
    process.stderr.write(
      "usage: node scripts/publish-gate-measure.mjs <folder of cases> [--model <id>]... [--only <kind>]\n",
    );
    process.exitCode = 2;
    return;
  }
  const models = argv.flatMap((word, index) => (word === "--model" ? [argv[index + 1]] : []));
  const only = argv[argv.indexOf("--only") + 1];
  const config = { ...loadConfig(), ...(models.length > 0 ? { models } : {}) };
  const policy = readFileSync(join(ROOT, config.policy), "utf8");
  const all = readCases(resolve(folder));
  const cases = argv.includes("--only") ? all.filter((one) => one.kind === only) : all;
  const report = await measure(cases, {
    policy,
    call: (model, input) => openRouterCall(model, input, config),
    config,
  });
  process.stdout.write(formatReport(report, { models: config.models }));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main(process.argv.slice(2));
}
