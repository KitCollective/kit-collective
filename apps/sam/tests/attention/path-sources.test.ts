/**
 * The machine-readable half of the attention list lives in `scripts/lib/review-risk.mjs`
 * (`HIGH_RISK_PATTERNS`, `readDecided`, `MAX_ROUNDS`) and `.github/CODEOWNERS`. Whatever those
 * call attention, Sam's rule must call attention too. The corpus is built from those files, never
 * by hand, so a path added there is tested here without a change to this file.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { beforeAll, describe, expect, test } from "vitest";
import { needsAttention, type PullRequestFacts } from "../../src/attention/index.js";

const repoRoot = fileURLToPath(new URL("../../../../", import.meta.url));

interface ReviewRisk {
  HIGH_RISK_PATTERNS: RegExp[];
  highRiskFiles(files: string[]): string[];
  readDecided(text: string): { section: string; problem: string | null };
  MAX_ROUNDS: number;
}

let reviewRisk: ReviewRisk;
beforeAll(async () => {
  // A path held in a variable: the .mjs has no types and the test needs none from it.
  const url = pathToFileURL(join(repoRoot, "scripts/lib/review-risk.mjs")).href;
  // SAFETY: ReviewRisk names only exports review-risk.mjs has; a missing one fails the tests below.
  reviewRisk = (await import(url)) as ReviewRisk;
});

const lowRisk = (changedPaths: string[]): PullRequestFacts => ({ changedPaths, ticketRisk: "low" });

/** A file in a listed folder, and a test in it: a test there is no less high risk. */
const inFolder = (folder: string): string[] => [
  `${folder}sample.ts`,
  `${folder}tests/sample.test.ts`,
];

/** Paths a pattern of `HIGH_RISK_PATTERNS` matches, read off its source: alternations expanded. */
function samplesOf(pattern: RegExp): string[] {
  let shapes = [pattern.source.replace(/^\^/, "").replace(/\$$/, "")];
  for (;;) {
    const next = shapes.flatMap((shape) => {
      const group = /\(([^()]*)\)/.exec(shape);
      if (!group) return [shape];
      return (group[1] ?? "")
        .split("|")
        .map(
          (choice) =>
            shape.slice(0, group.index) +
            (choice === "^" ? "" : choice) +
            shape.slice(group.index + group[0].length),
        );
    });
    if (next.length === shapes.length && next.every((shape, i) => shape === shapes[i])) break;
    shapes = next;
  }
  return shapes.flatMap((shape) => {
    const path = shape.replace(/\\(.)/g, "$1");
    const complete = path.endsWith("/")
      ? inFolder(path)
      : [path.startsWith(".env") ? `${path}.example` : path];
    return complete.flatMap((sample) => [sample, `apps/sam/${sample}`]);
  });
}

/** One sample path per `.github/CODEOWNERS` entry. */
function codeOwnersSamples(): string[] {
  return readFileSync(join(repoRoot, ".github/CODEOWNERS"), "utf8")
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "" && !line.startsWith("#"))
    .flatMap((line) => {
      const path = (line.split(/\s+/)[0] ?? "").replace(/^\//, "").replace(/\*/g, "-sample");
      return path.endsWith("/") ? inFolder(path) : [path];
    });
}

/** Every file in the repository, outside installed and built folders. */
function repositoryFiles(dir = repoRoot): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    if (["node_modules", ".git", "dist", ".turbo", ".expo"].includes(entry.name)) return [];
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return repositoryFiles(path);
    return [relative(repoRoot, path).split("\\").join("/")];
  });
}

/** The same path spelled the ways a caller might pass it. */
function spellings(path: string): string[] {
  return [path, `./${path}`, path.replace(/\//g, "\\"), path.toUpperCase(), `docs/../${path}`];
}

describe("every path review-risk.mjs calls high risk is attention", () => {
  test("each HIGH_RISK_PATTERNS entry yields samples it really matches", () => {
    for (const pattern of reviewRisk.HIGH_RISK_PATTERNS) {
      const samples = samplesOf(pattern).filter((sample) => pattern.test(sample));
      expect(samples, String(pattern)).not.toEqual([]);
    }
  });

  test("each sample, in every spelling, is attention for a path reason", () => {
    const samples = reviewRisk.HIGH_RISK_PATTERNS.flatMap((pattern) =>
      samplesOf(pattern).filter((sample) => pattern.test(sample)),
    );
    for (const sample of samples) {
      for (const spelling of spellings(sample)) {
        const answer = needsAttention(lowRisk([spelling]));
        expect(answer.attention, spelling).toBe(true);
        expect(
          answer.reasons.some((reason) => reason.trigger !== "doubt"),
          spelling,
        ).toBe(true);
      }
    }
  });
});

describe("every path CODEOWNERS owns is attention", () => {
  test("the file lists paths", () => {
    expect(codeOwnersSamples().length).toBeGreaterThan(0);
  });

  test("each owned path, in every spelling, is attention for a path reason", () => {
    for (const sample of codeOwnersSamples()) {
      for (const spelling of spellings(sample)) {
        const answer = needsAttention(lowRisk([spelling]));
        expect(answer.attention, spelling).toBe(true);
        expect(
          answer.reasons.some((reason) => reason.trigger !== "doubt"),
          spelling,
        ).toBe(true);
      }
    }
  });
});

describe("highRiskFiles non-empty implies attention", () => {
  test("for every file in the repository", () => {
    const files = repositoryFiles();
    expect(files.length).toBeGreaterThan(1000);
    const risky = files.filter((file) => reviewRisk.highRiskFiles([file]).length > 0);
    expect(risky.length).toBeGreaterThan(0);
    const missed = risky.filter((file) => !needsAttention(lowRisk([file])).attention);
    expect(missed).toEqual([]);
  });
});

describe("the rest agrees with review-risk.mjs", () => {
  test("a Decided by Nicklas section readDecided sees is attention", () => {
    const bodies = [
      '## Decided by Nicklas\n\n- Decision: x\n  Quote: "a b c d"\n  Time: 2026-12-09 02:14 UTC\n  Link: https://example.invalid\n',
      "Text\n## Decided by Nicklas\n- Decision: x\n## Next\n",
      "## Decided by Nicklas\nstray line\n",
      "## Decided by Nicklas   \n- Decision: y\n",
      "## Decided by Nicklas\n- Decision: a\n## Decided by Nicklas\n- Decision: b\n",
    ];
    for (const description of bodies) {
      const decided = reviewRisk.readDecided(description);
      expect(Boolean(decided.section || decided.problem), description).toBe(true);
      expect(
        needsAttention({ ...lowRisk(["apps/api/src/x.ts"]), description }).attention,
        description,
      ).toBe(true);
    }
  });

  test("more than MAX_ROUNDS review rounds is attention, MAX_ROUNDS is not", () => {
    const pr = lowRisk(["apps/api/src/x.ts"]);
    expect(needsAttention({ ...pr, reviewRounds: reviewRisk.MAX_ROUNDS }).attention).toBe(false);
    expect(needsAttention({ ...pr, reviewRounds: reviewRisk.MAX_ROUNDS + 1 }).attention).toBe(true);
  });
});
