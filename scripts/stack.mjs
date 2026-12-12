#!/usr/bin/env node
/**
 * The one door through which an agent creates, pushes and merges a GitHub stack (harness-v2/46).
 * It calls `gh stack` pinned to the release the spike measured, and holds the limits itself:
 *  - the extension is github/gh-stack at one tag, and its binary has the checksum GitHub published
 *    for that tag; any other install is refused;
 *  - a stack has at most `stack.maxLayers` layers (factory.config.json, three), and a change to that
 *    number counts only once it is on origin/<integration lane> (tightening counts at once);
 *  - every layer branch is `stack/<effort>-<NN>`, unmerged, and no protected branch (development,
 *    staging, production, main, master, release/*) is ever a layer or the target of a rewrite;
 *  - a branch is pushed only with a lease, and only when nobody else has moved it on origin;
 *  - a ticket that is attention (Risk: high, a high-risk write-scope) is never a layer.
 * Nothing here rebases by itself: it runs `gh stack rebase` and `gh stack push`.
 *
 * Usage:
 *   node scripts/stack.mjs add <effort>/<NN> --ticket-file <path>   a new layer on top (or the bottom)
 *   node scripts/stack.mjs submit [--open]                          push, open the pull requests, link the stack
 *   node scripts/stack.mjs rebase [--continue | --abort]            cascade the layers above a fix
 *   node scripts/stack.mjs push                                     push the layers with a lease
 *   node scripts/stack.mjs merge <pr>                               put every layer up to <pr> in the queue
 *   node scripts/stack.mjs status                                   the layers of the stack of this branch
 * Exit: 0 done, 1 refused (the reason on stderr, a missing argument included), 2 no or unknown verb.
 * A layer counts against the limit until its branch is an ancestor of origin/<integration lane>; a
 * squash-merged layer stays counted until its branch is deleted, which only makes the limit stricter.
 */
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { verdict } from "./lib/pr-checks.mjs";
import { highRiskFiles } from "./lib/review-risk.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

/**
 * The extension release the spike of harness-v2/73 measured (tag v0.3.0, source commit 2a49e67),
 * and the SHA-256 GitHub published for each binary of that release (the release asset's digest).
 * On macOS arm64 `gh extension install` re-signs the binary, so the asset itself is put in its
 * place (pinProblems names the steps).
 */
export const PIN = Object.freeze({
  repository: "github/gh-stack",
  version: "v0.3.0",
  sourceCommit: "2a49e67",
  sha256: Object.freeze({
    "darwin-amd64": "edea1d5f3ec80fe6596f44d438604b05846fcbcac3fff0707dbe7071794bd6a9",
    "darwin-arm64": "70c0cb11346ad5d4f97a02a5cf5242052254d1775d356dc0759f035457873850",
    "linux-386": "b418c1c580310a5af59ba79bf033c77d3ce7024d99594161487dfb44d1ba99a6",
    "linux-amd64": "957e822cfa7e435cd84a297cd96c419b58e51e3ac58be249762c24bd9e45099b",
    "linux-arm": "1f442619b425537d9724fbbc9c3e678f4692a8cd2dc2eb5c0c69859b0dd9bd3c",
    "linux-arm64": "803ec91eeba9b2ac38827e299a79830fe75ca7284f0c28d60e6a2704bb34ed13",
    "windows-386.exe": "2421864f27c3b6b59d6113d723bf674730490f7a6580865342db7b2921672256",
    "windows-amd64.exe": "54b89068a1773d0e8d5a6a134aa152aedc3672f7f55888e50e448e6eeab9565f",
    "windows-arm64.exe": "4eb495831abdb338e441e40b09fb8d652362b5fd2938d1b8503a7ecd08ce77a7",
  }),
});

/** What a layer branch is called: `stack/<effort>-<NN>`, from the ticket `<effort>/<NN>`. */
export const LAYER_PREFIX = "stack/";
/** The layer limit when factory.config.json says nothing; it is also the most a stack may have. */
export const DEFAULT_MAX_LAYERS = 3;
const PROTECTED_BRANCH = /^(main|master|development|staging|production|release\/.*)$/;

export class Refused extends Error {}

/** @returns {boolean} */
export function isProtectedBranch(name) {
  return PROTECTED_BRANCH.test(String(name).replace(/^refs\/heads\//, ""));
}

/** @returns {{ effort: string, number: string } | null} */
export function parseTicketRef(ref) {
  const match = /^([\w.-]+)\/(\d+)$/.exec(String(ref ?? "").trim());
  return match ? { effort: match[1], number: match[2].padStart(2, "0") } : null;
}

export function layerBranch(ref) {
  const parsed = parseTicketRef(ref);
  if (!parsed) {
    throw new Refused(`"${ref}" is not a ticket reference of the form <effort>/<NN>`);
  }
  return `${LAYER_PREFIX}${parsed.effort}-${parsed.number}`;
}

export function isLayerBranch(name) {
  return /^stack\/[\w.-]+-\d+$/.test(name) && !isProtectedBranch(name);
}

// ---- limits -------------------------------------------------------------------------------------

/**
 * The layer limit that counts. A number in factory.config.json takes effect only when it is also
 * on the integration lane: the pull request that raises it cannot enable itself. Lowering counts
 * at once. A lane without the key stands at the default; one that cannot be read refuses.
 * @param {unknown} working the checkout's value
 * @param {unknown} base the value on origin/<integration lane>
 */
export function effectiveMaxLayers(working, base) {
  const valid = (value) => Number.isInteger(value) && value >= 1;
  const onLane = valid(base) ? base : DEFAULT_MAX_LAYERS;
  const here = valid(working) ? working : DEFAULT_MAX_LAYERS;
  return Math.min(onLane, here);
}

/**
 * The limits for this checkout: the working file's `stack` block against the one on the integration
 * lane. `readBase` returns the lane's factory.config.json text, or null when it cannot be read.
 * @param {{ readWorking: () => string, readBase: () => string | null }} source
 * @returns {{ maxLayers: number, lane: string }}
 */
export function stackLimits({ readWorking, readBase }) {
  const working = JSON.parse(readWorking());
  const lane = working.lanes?.integration ?? "development";
  const baseText = readBase();
  if (baseText === null) {
    throw new Refused(
      `cannot read factory.config.json on origin/${lane}: the stack limit counts only once it is on the lane`,
    );
  }
  const base = JSON.parse(baseText);
  return { maxLayers: effectiveMaxLayers(working.stack?.maxLayers, base.stack?.maxLayers), lane };
}

// ---- attention ----------------------------------------------------------------------------------

/**
 * One real path for each high-risk pattern (HIGH_RISK_PATTERNS in lib/review-risk.mjs), so a
 * write-scope glob can be asked "could you write here?". A test fails when a pattern has none.
 */
export const HIGH_RISK_EXEMPLARS = Object.freeze([
  ".claude/hooks/x.mjs",
  ".claude/settings.json",
  ".agents/skills/x/SKILL.md",
  ".github/workflows/x.yml",
  "AGENTS.md",
  "WORKFLOW.md",
  "CONTEXT.md",
  "docs/adr/0001-x.md",
  "factory.config.json",
  "Dockerfile",
  "scripts/gate.mjs",
  "scripts/non-claude-review.mjs",
  "scripts/lib/gates.mjs",
  "scripts/lib/review-risk.mjs",
  "packages/db/migrations/0001_x.sql",
  "apps/admin/src/auth/x.ts",
  "apps/mobile/src/auth/x.ts",
  "apps/api/src/auth/x.ts",
  "apps/api/src/iap/x.ts",
  ".env",
  "apps/api/.env.local",
]);

function globToRegExp(glob) {
  const source = glob
    .replace(/[.+^${}()|[\]\\]/g, "\\$&")
    .replace(/\*\*/g, "\0")
    .replace(/\*/g, "[^/]*")
    .replace(/\0/g, ".*");
  return new RegExp(`^${source}$`, "s");
}

/**
 * The high-risk paths a write-scope could touch: a glob that lies inside a high-risk area
 * (`.claude/hooks/**`) or that covers one (`scripts/**`, `**`).
 * @param {string[]} globs
 * @returns {string[]}
 */
export function highRiskReach(globs) {
  const found = new Set();
  for (const glob of globs) {
    const re = globToRegExp(glob);
    if (highRiskFiles([glob.replace(/\*\*/g, "x/x").replace(/\*/g, "x")]).length > 0) {
      found.add(glob);
    }
    for (const path of HIGH_RISK_EXEMPLARS) {
      if (re.test(path)) {
        found.add(`${glob} (reaches ${path})`);
      }
    }
  }
  return [...found];
}

// A glob can carry a line range: `scripts/x.mjs:10-40` claims lines 10 to 40 of that file.
const SCOPE_RANGE = /^(.+?):(\d+)-(\d+)$/;

/** @returns {{ path: string, from: number, to: number }[]} the entries that name lines */
export function scopeRanges(globs) {
  return globs.flatMap((glob) => {
    const match = SCOPE_RANGE.exec(glob);
    return match ? [{ path: match[1], from: Number(match[2]), to: Number(match[3]) }] : [];
  });
}

/** Ranges of two tickets that name the same file and share a line. */
export function rangeOverlaps(parent, child) {
  const clashes = [];
  for (const a of parent) {
    for (const b of child) {
      if (a.path === b.path && a.from <= b.to && b.from <= a.to) {
        clashes.push(`${a.path}:${a.from}-${a.to} and ${b.path}:${b.from}-${b.to}`);
      }
    }
  }
  return clashes;
}

/** Text of a header line, `Name: value`. */
function header(text, name) {
  return new RegExp(`^${name}:[ \\t]*(.+)$`, "m").exec(text)?.[1].trim();
}

function writeScopeGlobs(text) {
  const raw = header(text, "write-scope");
  if (!raw) {
    return [];
  }
  return raw
    .replace(/\\([\\`*_{}[\]()<>#+\-.!~|])/g, "$1")
    .split(",")
    .map((glob) =>
      glob
        .trim()
        .replace(/^`+|`+$/g, "")
        .replace(/\s+\(.*$/, "")
        .trim(),
    )
    .filter(Boolean);
}

/**
 * Why a ticket may not be a layer, one entry per reason. `label` names it in the reason.
 * @param {string} text the ticket file
 * @param {string} label
 * @param {{ publicRepository: string, privateRepository?: string }} repositories
 */
export function layerRefusals(text, label, { publicRepository, privateRepository }) {
  const reasons = [];
  const risk = header(text, "Risk") ?? "";
  if (/^high\b/i.test(risk)) {
    reasons.push(`${label} is Risk: high; a ticket that is attention is never in a stack`);
  } else if (/\battention\b/i.test(risk)) {
    reasons.push(`${label} is attention (its Risk line says so); it is never in a stack`);
  }
  const reach = highRiskReach(writeScopeGlobs(text).map((glob) => glob.replace(SCOPE_RANGE, "$1")));
  if (reach.length > 0) {
    reasons.push(
      `${label} has a write-scope that reaches attention paths (${reach.join("; ")}); it is never in a stack`,
    );
  }
  const repository = header(text, "Repository");
  if (repository && repository !== publicRepository) {
    reasons.push(
      repository === privateRepository
        ? `${label} builds in the private repository; stacks do not cross repositories`
        : `${label} builds in ${repository}, not ${publicRepository}; stacks do not cross repositories`,
    );
  }
  return reasons;
}

/**
 * The stack reasons a ticket with `Stack-parent:` may not start. Each reason stands alone.
 * @param {string} ticketPath
 * @param {{
 *   limits: { maxLayers: number },
 *   repositories: { publicRepository: string, privateRepository?: string },
 *   findTicket: (from: string, ref: string) => { path: string, text: string } | null,
 *   parentGreen: (ref: string, branch: string) => { ok: boolean, reason?: string },
 * }} context
 * @returns {string[]}
 */
export function stackStartProblems(ticketPath, text, context) {
  const parentRef = header(text, "Stack-parent");
  if (!parentRef) {
    return [];
  }
  const { limits, repositories, findTicket, parentGreen } = context;
  const problems = [];
  const chain = [{ ref: "this ticket", path: ticketPath, text }];
  let from = ticketPath;
  let next = parentRef;
  const seen = new Set([resolve(ticketPath)]);
  while (next) {
    const ref = parseTicketRef(next) ? next : null;
    if (!ref) {
      problems.push(`Stack-parent "${next}" names no ticket (use <effort>/<NN>)`);
      break;
    }
    const found = findTicket(from, ref);
    if (!found) {
      problems.push(`Stack-parent ${ref} not found`);
      break;
    }
    if (seen.has(resolve(found.path))) {
      problems.push(`Stack-parent chain loops at ${ref}`);
      break;
    }
    seen.add(resolve(found.path));
    chain.push({ ref, path: found.path, text: found.text });
    from = found.path;
    next = header(found.text, "Stack-parent");
  }
  const depth = chain.length;
  if (depth > limits.maxLayers) {
    problems.push(
      `this ticket would be layer ${depth} of a stack; the limit is ${limits.maxLayers} layers`,
    );
  }
  for (const entry of chain) {
    problems.push(...layerRefusals(entry.text, entry.ref, repositories));
  }
  const parent = chain[1];
  if (parent) {
    const status = header(parent.text, "Status")?.split(/\s/)[0];
    if (status === "built") {
      const green = parentGreen(parent.ref, layerBranch(parent.ref));
      if (!green.ok) {
        problems.push(`parent ${parent.ref} is not green: ${green.reason}`);
      }
    } else if (status !== "merged") {
      problems.push(`parent ${parent.ref} is ${status ?? "without status"}, needs built`);
    }
    const clashes = rangeOverlaps(
      scopeRanges(writeScopeGlobs(parent.text)),
      scopeRanges(writeScopeGlobs(text)),
    );
    for (const clash of clashes) {
      problems.push(`write-scope overlaps the parent ${parent.ref} on the same lines: ${clash}`);
    }
  }
  return problems;
}

// ---- diffs: do two layers touch the same lines? ---------------------------------------------------

/**
 * The line ranges a `git diff -U0` changes, per file: `old` is where the lines were, `new` where
 * they are now (a pure insertion or deletion counts as the one line next to it).
 * @returns {Map<string, { old: [number, number][], new: [number, number][] }>}
 */
export function parseDiffRanges(diffText) {
  const files = new Map();
  let current = null;
  for (const line of diffText.split("\n")) {
    const file = /^diff --git a\/(.+) b\/(.+)$/.exec(line);
    if (file) {
      current = { old: [], new: [] };
      files.set(file[2], current);
      continue;
    }
    const hunk = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/.exec(line);
    if (hunk && current) {
      const [, os, oc = "1", ns, nc = "1"] = hunk;
      const span = (start, count) => [
        Number(start),
        Number(start) + Math.max(Number(count), 1) - 1,
      ];
      current.old.push(span(os, oc));
      current.new.push(span(ns, nc));
    }
  }
  return files;
}

/**
 * The files where the upper layer rewrites lines the lower layer wrote: the upper's old-side
 * ranges (positions in the lower layer's version) against the lower's new-side ranges.
 * @param {Map<string, { old: [number, number][], new: [number, number][] }>} lower own diff of the lower layer
 * @param {Map<string, { old: [number, number][], new: [number, number][] }>} upper own diff of the upper layer, taken against the lower layer's tip
 */
export function sameLines(lower, upper) {
  const clashes = [];
  for (const [path, theirs] of upper) {
    const mine = lower.get(path);
    if (!mine) {
      continue;
    }
    for (const [from, to] of theirs.old) {
      const hit = mine.new.find(([a, b]) => a <= to && from <= b);
      if (hit) {
        clashes.push(
          `${path}: lines ${from}-${to} were written in the layer below (${hit[0]}-${hit[1]})`,
        );
      }
    }
  }
  return clashes;
}

// ---- the world: git, gh, files --------------------------------------------------------------------

/**
 * @typedef {{
 *   run: (command: string, args: string[], options?: { cwd?: string, env?: Record<string, string | undefined> }) => { status: number, stdout: string, stderr: string },
 *   readText: (path: string) => string | null,
 *   sha256: (path: string) => string | null,
 *   env: Record<string, string | undefined>,
 *   platform: string,
 *   arch: string,
 *   cwd: string,
 *   root: string,
 *   out: (line: string) => void,
 * }} Io
 */

/** @returns {Io} */
export function realIo(cwd = process.cwd()) {
  return {
    run(command, args, options = {}) {
      const result = spawnSync(command, args, {
        cwd: options.cwd ?? cwd,
        env: options.env ?? process.env,
        encoding: "utf8",
        input: "",
        maxBuffer: 64 * 1024 * 1024,
      });
      return {
        status: result.error ? 127 : (result.status ?? 1),
        stdout: result.stdout ?? "",
        stderr: result.error ? String(result.error.message) : (result.stderr ?? ""),
      };
    },
    readText(path) {
      try {
        return readFileSync(path, "utf8");
      } catch {
        return null;
      }
    },
    sha256(path) {
      try {
        return createHash("sha256").update(readFileSync(path)).digest("hex");
      } catch {
        return null;
      }
    },
    env: process.env,
    platform: process.platform,
    arch: process.arch,
    cwd,
    root: ROOT,
    out: (line) => console.log(line),
  };
}

function git(io, args, { allowFail = false } = {}) {
  const result = io.run("git", args, { cwd: io.cwd });
  if (result.status !== 0 && !allowFail) {
    throw new Refused(`git ${args[0]} failed: ${(result.stderr || result.stdout).trim()}`);
  }
  return result;
}

function gh(io, args, { allowFail = false } = {}) {
  const result = io.run("gh", args, { cwd: io.cwd, env: ghEnvironment(io.env) });
  if (result.status !== 0 && !allowFail) {
    throw new Refused(
      `gh ${args.slice(0, 2).join(" ")} failed: ${(result.stderr || result.stdout).trim()}`,
    );
  }
  return result;
}

/** The environment `gh stack` runs in: no update notice, no prompts, no partial pushes. */
function ghEnvironment(env) {
  const next = {
    ...env,
    GH_STACK_NO_UPDATE_NOTIFIER: "1",
    GH_PROMPT_DISABLED: "1",
    GH_STACK_HYPERLINKS: "0",
  };
  delete next.GH_STACK_NO_ATOMIC;
  return next;
}

// ---- the pin ------------------------------------------------------------------------------------

/** The asset name of this machine's binary: `darwin-arm64`, `linux-amd64`, `windows-amd64.exe`. */
export function assetName({ platform, arch }) {
  const os = platform === "win32" ? "windows" : platform;
  const cpu = { x64: "amd64", ia32: "386", arm64: "arm64", arm: "arm" }[arch] ?? arch;
  return `${os}-${cpu}${platform === "win32" ? ".exe" : ""}`;
}

/** Where `gh extension install` puts the extension's binary. */
export function extensionBinary({ platform, env }) {
  const data =
    platform === "win32"
      ? join(
          env.LocalAppData ?? env.LOCALAPPDATA ?? join(homedir(), "AppData", "Local"),
          "GitHub CLI",
        )
      : join(env.XDG_DATA_HOME ?? join(env.HOME ?? homedir(), ".local", "share"), "gh");
  return join(data, "extensions", "gh-stack", platform === "win32" ? "gh-stack.exe" : "gh-stack");
}

/**
 * Whether the installed gh stack is exactly the pinned one: the repository and tag `gh extension
 * list` shows, and the SHA-256 of the binary on disk. Returns the reasons it is not (empty: it is).
 * @param {Io} io
 */
export function pinProblems(io) {
  const listing = io.run("gh", ["extension", "list"], { cwd: io.cwd, env: ghEnvironment(io.env) });
  if (listing.status !== 0) {
    return [`gh extension list failed: ${(listing.stderr || listing.stdout).trim()}`];
  }
  const rows = listing.stdout
    .split("\n")
    .map((row) => row.trim().split(/\t+|\s{2,}/))
    .filter((cells) => cells.includes(PIN.repository));
  if (rows.length === 0) {
    return [
      `${PIN.repository} is not installed (pinned install: gh extension install ${PIN.repository} --pin ${PIN.version})`,
    ];
  }
  const problems = [];
  const version = rows[0][rows[0].indexOf(PIN.repository) + 1];
  if (version !== PIN.version) {
    problems.push(
      `gh stack is ${version ?? "of an unknown version"}, the door is pinned to ${PIN.version}`,
    );
  }
  const binary = extensionBinary(io);
  const expected = PIN.sha256[assetName(io)];
  const actual = io.sha256(binary);
  if (!expected) {
    problems.push(`no checksum is pinned for ${assetName(io)}`);
  } else if (actual === null) {
    problems.push(`cannot read the gh stack binary at ${binary}`);
  } else if (actual !== expected) {
    const download = `${binary}.download`;
    problems.push(
      [
        `the gh stack binary at ${binary} has checksum ${actual}, not the pinned ${expected}.`,
        `\`gh extension install ${PIN.repository} --pin ${PIN.version}\` is not enough on macOS arm64: it re-signs the binary, so the checksum never matches. After that install, put the release asset in its place:`,
        `  gh release download ${PIN.version} --repo ${PIN.repository} --pattern ${assetName(io)} --output ${download}`,
        `  shasum -a 256 ${download}   (must print ${expected})`,
        `  mv ${download} ${binary}`,
        `  chmod +x ${binary}`,
      ].join("\n"),
    );
  }
  return problems;
}

function requirePin(io) {
  const problems = pinProblems(io);
  if (problems.length > 0) {
    throw new Refused(problems.join("\n"));
  }
}

// ---- the stack of this checkout ---------------------------------------------------------------

export function loadLimits(io) {
  return stackLimits({
    readWorking: () => readFileSync(join(io.root, "factory.config.json"), "utf8"),
    readBase: () => {
      const config = JSON.parse(readFileSync(join(io.root, "factory.config.json"), "utf8"));
      const lane = config.lanes?.integration ?? "development";
      const shown = io.run("git", ["show", `origin/${lane}:factory.config.json`], { cwd: io.root });
      return shown.status === 0 ? shown.stdout : null;
    },
  });
}

/** Unmerged layer branches, local or on origin, as short names. */
function unmergedLayers(io, lane) {
  const refs = git(io, [
    "for-each-ref",
    "--format=%(refname)",
    "refs/heads/stack/",
    "refs/remotes/origin/stack/",
  ])
    .stdout.split("\n")
    .filter(Boolean);
  const names = new Set(
    refs.map((ref) => ref.replace(/^refs\/heads\//, "").replace(/^refs\/remotes\/origin\//, "")),
  );
  const laneTip = git(io, ["rev-parse", `origin/${lane}`]).stdout.trim();
  const layers = [];
  for (const name of [...names].sort()) {
    if (!isLayerBranch(name)) {
      continue;
    }
    const ref = refs.includes(`refs/heads/${name}`) ? name : `origin/${name}`;
    const tip = git(io, ["rev-parse", ref]).stdout.trim();
    const merged =
      tip !== laneTip &&
      git(io, ["merge-base", "--is-ancestor", ref, `origin/${lane}`], { allowFail: true })
        .status === 0;
    if (!merged) {
      layers.push({ name, ref, tip });
    }
  }
  return layers;
}

const isAncestor = (io, a, b) =>
  git(io, ["merge-base", "--is-ancestor", a, b], { allowFail: true }).status === 0;

/**
 * The commits a branch has been at, newest first, without the one it was created at. A layer that
 * was built on a lower layer has that layer's old tip only as its creation point.
 */
function ownTips(io, ref) {
  const tips = git(io, ["reflog", "show", "--format=%H", ref], { allowFail: true })
    .stdout.split("\n")
    .filter(Boolean);
  return tips.slice(0, -1);
}

/**
 * `a` is below `b`: `b` contains `a`, or `b` was built on a tip `a` has had since, which a fix in
 * `a` has left behind (`a` then no longer is an ancestor of `b`).
 */
function below(io, a, b) {
  if (a.tip !== b.tip && isAncestor(io, a.ref, b.ref)) {
    return true;
  }
  const base = git(io, ["merge-base", a.ref, b.ref], { allowFail: true }).stdout.trim();
  return (
    base !== "" &&
    base !== a.tip &&
    base !== b.tip &&
    ownTips(io, a.ref).includes(base) &&
    !ownTips(io, b.ref).includes(base)
  );
}

/**
 * The layers of the stack the current branch is in, bottom to top: every unmerged layer branch
 * that is built on it, or that it is built on, also when a fix has moved the lower one. A stack
 * that forks is refused.
 */
export function stackOf(io, lane, current) {
  if (!isLayerBranch(current)) {
    throw new Refused(`${current || "this checkout"} is not a layer branch (stack/<effort>-<NN>)`);
  }
  const all = unmergedLayers(io, lane);
  const here = all.find((layer) => layer.name === current);
  if (!here) {
    throw new Refused(`${current} is merged or unknown; it is not a layer of a stack`);
  }
  const chain = all.filter(
    (layer) => layer.name === current || below(io, layer, here) || below(io, here, layer),
  );
  const ordered = chain.sort((a, b) =>
    below(io, a, b) ? -1 : below(io, b, a) ? 1 : a.name.localeCompare(b.name),
  );
  for (let at = 1; at < ordered.length; at += 1) {
    if (!below(io, ordered[at - 1], ordered[at]) && ordered[at - 1].tip !== ordered[at].tip) {
      throw new Refused(
        `the layers of ${current} fork (${ordered[at - 1].name} and ${ordered[at].name}); a stack is one line`,
      );
    }
  }
  return ordered;
}

function currentBranch(io) {
  return git(io, ["branch", "--show-current"]).stdout.trim();
}

function requireCleanTree(io) {
  if (git(io, ["status", "--porcelain"]).stdout.trim() !== "") {
    throw new Refused("the working tree is not clean; commit or stash before touching the stack");
  }
}

/** Every local branch gh stack tracks (read from its state file) must be a layer or the trunk. */
export function stateProblems(stateText, localBranches, lane) {
  if (stateText === null || stateText.trim() === "") {
    return [];
  }
  let parsed;
  try {
    parsed = JSON.parse(stateText);
  } catch {
    return [
      "the gh stack state file cannot be read as JSON; the door will not use a stack it cannot read",
    ];
  }
  const strings = new Set();
  const walk = (value) => {
    if (typeof value === "string") {
      strings.add(value);
    } else if (value && typeof value === "object") {
      Object.values(value).forEach(walk);
    }
  };
  walk(parsed);
  return [...strings]
    .filter((name) => localBranches.has(name) && name !== lane && !isLayerBranch(name))
    .map((name) => `gh stack tracks ${name}, which is not a layer branch (stack/<effort>-<NN>)`);
}

function requireOwnStack(io, limits) {
  const lane = limits.lane;
  const branch = currentBranch(io);
  if (isProtectedBranch(branch)) {
    throw new Refused(`${branch} is a protected branch; the door never rewrites or pushes it`);
  }
  const layers = stackOf(io, lane, branch);
  if (layers.length > limits.maxLayers) {
    throw new Refused(`the stack has ${layers.length} layers; the limit is ${limits.maxLayers}`);
  }
  const common = git(io, ["rev-parse", "--git-common-dir"]).stdout.trim();
  const state = io.readText(resolve(io.cwd, common, "gh-stack"));
  const locals = new Set(
    git(io, ["for-each-ref", "--format=%(refname:short)", "refs/heads/"])
      .stdout.split("\n")
      .filter(Boolean),
  );
  const outside = stateProblems(state, locals, lane);
  if (outside.length > 0) {
    throw new Refused(outside.join("\n"));
  }
  return { branch, layers, lane };
}

/** The remote tip of each layer must be one this checkout has seen: nobody else moved it. */
function requireNobodyMoved(io, layers, { forPush }) {
  for (const layer of layers) {
    const listed = git(io, ["ls-remote", "origin", `refs/heads/${layer.name}`]).stdout.trim();
    if (listed === "") {
      continue;
    }
    const remote = listed.split(/\s+/)[0];
    if (forPush) {
      const seen = git(
        io,
        ["rev-parse", "--verify", "--quiet", `refs/remotes/origin/${layer.name}`],
        { allowFail: true },
      ).stdout.trim();
      if (remote !== seen) {
        throw new Refused(
          `${layer.name} moved on origin since the last fetch (${remote.slice(0, 8)}, this checkout saw ${seen.slice(0, 8) || "nothing"}); fetch and look before pushing`,
        );
      }
    } else if (remote !== layer.tip && !isAncestor(io, remote, layer.ref)) {
      throw new Refused(
        `${layer.name} has commits on origin that this checkout lacks (${remote.slice(0, 8)}); nothing is rewritten over them`,
      );
    }
  }
}

// ---- gh stack calls ---------------------------------------------------------------------------

function stackCall(io, args) {
  const result = io.run("gh", ["stack", ...args], { cwd: io.cwd, env: ghEnvironment(io.env) });
  if (result.stdout.trim()) {
    io.out(result.stdout.trimEnd());
  }
  if (result.status !== 0) {
    throw new Refused(`gh stack ${args[0]} failed: ${(result.stderr || result.stdout).trim()}`);
  }
}

// ---- verbs --------------------------------------------------------------------------------------

function flag(args, name) {
  const at = args.indexOf(name);
  return at === -1 ? undefined : args[at + 1];
}

function limitsFor(io, options) {
  return options.limits ?? loadLimits(io);
}

async function add(args, io, options) {
  const ticketFile = flag(args, "--ticket-file");
  const ref = args.find((arg) => !arg.startsWith("--") && arg !== ticketFile);
  if (!ref || !ticketFile) {
    throw new Refused("usage: stack.mjs add <effort>/<NN> --ticket-file <path>");
  }
  const branch = layerBranch(ref);
  const text = io.readText(ticketFile);
  if (text === null) {
    throw new Refused(`cannot read ${ticketFile}`);
  }
  const limits = limitsFor(io, options);
  const laneRef = `origin/${limits.lane}`;
  requirePin(io);
  requireCleanTree(io);
  const start = options.startProblems ?? (await import("./ticket-startable.mjs")).startProblems;
  const problems = [...start(ticketFile, { fix: true })];
  if (!header(text, "Stack-parent")) {
    // A bottom layer has no parent for the start check to read; it is held to the same rules.
    problems.push(...layerRefusals(text, ref, repositoriesOf(io)));
  }
  if (problems.length > 0) {
    throw new Refused(`${ref} may not be a layer:\n${problems.join("\n")}`);
  }
  if (
    git(io, ["rev-parse", "--verify", "--quiet", `refs/heads/${branch}`], { allowFail: true })
      .status === 0
  ) {
    throw new Refused(`${branch} already exists`);
  }
  const parentRef = header(text, "Stack-parent");
  if (!parentRef) {
    git(io, ["fetch", "origin", limits.lane]);
    git(io, ["switch", "-c", branch, laneRef]);
    stackCall(io, ["init", "--base", limits.lane, branch]);
    io.out(`bottom layer ${branch} from ${laneRef}`);
    return;
  }
  const parentBranch = layerBranch(parentRef);
  const current = currentBranch(io);
  if (current !== parentBranch) {
    throw new Refused(
      `${parentBranch} must be checked out to add a layer on top of it (this is ${current || "no branch"})`,
    );
  }
  const layers = stackOf(io, limits.lane, current);
  if (layers.at(-1).name !== parentBranch) {
    throw new Refused(`${parentBranch} is not the top layer; a layer goes on the top`);
  }
  if (layers.length + 1 > limits.maxLayers) {
    throw new Refused(
      `a stack has at most ${limits.maxLayers} layers; ${branch} would be layer ${layers.length + 1}`,
    );
  }
  stackCall(io, ["add", branch]);
  io.out(`layer ${layers.length + 1} ${branch} on ${parentBranch}`);
}

function layersCheck(io, limits) {
  const found = requireOwnStack(io, limits);
  for (const layer of found.layers) {
    if (isProtectedBranch(layer.name)) {
      throw new Refused(`${layer.name} is protected; it can never be a layer`);
    }
  }
  return found;
}

/** Layers whose own diffs touch the same lines as the layer below. */
function sameLineProblems(io, layers, lane) {
  const problems = [];
  for (let at = 1; at < layers.length; at += 1) {
    const lowerBase = at === 1 ? `origin/${lane}` : layers[at - 2].ref;
    const lower = parseDiffRanges(
      git(io, [
        "diff",
        "-U0",
        "--no-color",
        "--no-ext-diff",
        "--no-renames",
        lowerBase,
        layers[at - 1].ref,
      ]).stdout,
    );
    const upper = parseDiffRanges(
      git(io, [
        "diff",
        "-U0",
        "--no-color",
        "--no-ext-diff",
        "--no-renames",
        layers[at - 1].ref,
        layers[at].ref,
      ]).stdout,
    );
    for (const clash of sameLines(lower, upper)) {
      problems.push(`${layers[at].name} rewrites lines of ${layers[at - 1].name}: ${clash}`);
    }
  }
  return problems;
}

function submit(args, io, options) {
  const limits = limitsFor(io, options);
  requirePin(io);
  requireCleanTree(io);
  const { branch, layers } = layersCheck(io, limits);
  if (layers.at(-1).name !== branch) {
    throw new Refused(`submit runs from the top layer (${layers.at(-1).name}), not ${branch}`);
  }
  const overlap = sameLineProblems(io, layers, limits.lane);
  if (overlap.length > 0) {
    throw new Refused(
      `layers that touch the same lines are not stacked; run them in series instead:\n${overlap.join("\n")}`,
    );
  }
  requireNobodyMoved(io, layers, { forPush: true });
  stackCall(io, ["submit", "--auto", ...(args.includes("--open") ? ["--open"] : [])]);
  for (const [at, layer] of layers.entries()) {
    const view = prOf(io, layer.name);
    const expected = at === 0 ? limits.lane : layers[at - 1].name;
    if (view && view.baseRefName !== expected) {
      throw new Refused(
        `the pull request of ${layer.name} has base ${view.baseRefName}, expected ${expected}`,
      );
    }
  }
  io.out(`submitted ${layers.length} layer${layers.length === 1 ? "" : "s"}`);
}

function rebase(args, io, options) {
  const limits = limitsFor(io, options);
  requirePin(io);
  if (args.includes("--abort") || args.includes("--continue")) {
    layersCheck(io, limits);
    stackCall(io, ["rebase", args.includes("--abort") ? "--abort" : "--continue"]);
    return;
  }
  requireCleanTree(io);
  const { layers } = layersCheck(io, limits);
  requireNobodyMoved(io, layers, { forPush: false });
  stackCall(io, ["rebase"]);
  io.out(`rebased ${layers.length} layer${layers.length === 1 ? "" : "s"}`);
}

function push(_args, io, options) {
  const limits = limitsFor(io, options);
  requirePin(io);
  requireCleanTree(io);
  const { layers } = layersCheck(io, limits);
  requireNobodyMoved(io, layers, { forPush: true });
  stackCall(io, ["push"]);
  io.out(`pushed ${layers.length} layer${layers.length === 1 ? "" : "s"} with a lease`);
}

function prOf(io, branch) {
  const listed = gh(
    io,
    [
      "pr",
      "list",
      "--head",
      branch,
      "--state",
      "all",
      "--json",
      "number,baseRefName,headRefName,state,isDraft",
      "--limit",
      "5",
    ],
    { allowFail: true },
  );
  if (listed.status !== 0) {
    return null;
  }
  try {
    const rows = JSON.parse(listed.stdout || "[]");
    return rows.find((row) => row.state === "OPEN") ?? rows[0] ?? null;
  } catch {
    return null;
  }
}

function checksGreen(io, number) {
  const result = gh(io, ["pr", "checks", String(number), "--required", "--json", "name,bucket"], {
    allowFail: true,
  });
  if (result.status !== 0 && result.stdout.trim() === "") {
    return {
      ok: false,
      reason: `required checks of #${number} cannot be read: ${result.stderr.trim()}`,
    };
  }
  let checks;
  try {
    checks = JSON.parse(result.stdout || "[]");
  } catch {
    return { ok: false, reason: `required checks of #${number} are not JSON` };
  }
  const view = verdict(checks, { mergeable: "MERGEABLE" });
  return { ok: view.code === 0, reason: view.line };
}

/** The check the start rule asks of a parent: an open pull request whose required checks are green. */
export function parentGreenFor(io) {
  return (_ref, branch) => {
    const view = prOf(io, branch);
    if (view?.state !== "OPEN") {
      return { ok: false, reason: `no open pull request for ${branch}` };
    }
    return checksGreen(io, view.number);
  };
}

/** The repositories a layer must stay inside: this one, and the private one it must never be in. */
export function repositoriesOf(io) {
  const config = JSON.parse(readFileSync(join(io.root, "factory.config.json"), "utf8"));
  return {
    publicRepository: config.github?.ownerRepo ?? "",
    privateRepository: config.private?.repo,
  };
}

function merge(args, io, options) {
  const number = args.find((arg) => /^\d+$/.test(arg));
  if (!number) {
    throw new Refused("usage: stack.mjs merge <pr>");
  }
  const limits = limitsFor(io, options);
  requirePin(io);
  const found = gh(io, ["pr", "view", number, "--json", "headRefName,baseRefName,state"]);
  const target = JSON.parse(found.stdout);
  if (!isLayerBranch(target.headRefName)) {
    throw new Refused(
      `#${number} is ${target.headRefName}, not a layer branch; the door merges stacks only`,
    );
  }
  const layers = stackOf(io, limits.lane, target.headRefName);
  if (layers.length > limits.maxLayers) {
    throw new Refused(`the stack has ${layers.length} layers; the limit is ${limits.maxLayers}`);
  }
  const upTo = layers.findIndex((layer) => layer.name === target.headRefName);
  const reasons = [];
  for (const [at, layer] of layers.slice(0, upTo + 1).entries()) {
    const view = prOf(io, layer.name);
    const expectedBase = at === 0 ? limits.lane : layers[at - 1].name;
    if (view?.state !== "OPEN") {
      reasons.push(`${layer.name} has no open pull request`);
      continue;
    }
    if (view.baseRefName !== expectedBase) {
      reasons.push(
        `${layer.name} (#${view.number}) has base ${view.baseRefName}, expected ${expectedBase}`,
      );
    }
    if (view.isDraft) {
      reasons.push(`${layer.name} (#${view.number}) is a draft`);
    }
    const green = checksGreen(io, view.number);
    if (!green.ok) {
      reasons.push(`${layer.name} (#${view.number}) is not green: ${green.reason}`);
    }
  }
  if (reasons.length > 0) {
    throw new Refused(`not queued:\n${reasons.join("\n")}`);
  }
  stackCall(io, ["merge", number, "--yes"]);
  io.out(`layers up to #${number} are in the merge queue`);
}

function status(_args, io, options) {
  const limits = limitsFor(io, options);
  const branch = currentBranch(io);
  const layers = stackOf(io, limits.lane, branch);
  io.out(`stack of ${branch}: ${layers.length} of at most ${limits.maxLayers} layers`);
  for (const [at, layer] of layers.entries()) {
    const view = prOf(io, layer.name);
    io.out(
      `${at + 1}. ${layer.name}${view ? ` #${view.number} base ${view.baseRefName} ${view.state}` : " (no pull request)"}`,
    );
  }
}

const VERBS = { add, submit, rebase, push, merge, status };
const USAGE = [
  "Usage: node scripts/stack.mjs add <effort>/<NN> --ticket-file <path>",
  "       node scripts/stack.mjs submit [--open]",
  "       node scripts/stack.mjs rebase [--continue | --abort]",
  "       node scripts/stack.mjs push",
  "       node scripts/stack.mjs merge <pr>",
  "       node scripts/stack.mjs status",
].join("\n");

/**
 * @param {string[]} argv
 * @param {Io} io
 * @param {{ limits?: { maxLayers: number, lane: string }, startProblems?: (file: string) => string[] }} [options]
 * @returns {Promise<number>} the exit code
 */
export async function main(argv, io = realIo(), options = {}) {
  const [verb, ...args] = argv;
  if (!verb || !(verb in VERBS)) {
    console.error(USAGE);
    return 2;
  }
  try {
    await VERBS[verb](args, io, options);
    return 0;
  } catch (error) {
    if (error instanceof Refused) {
      console.error(`refused: ${error.message}`);
      return 1;
    }
    throw error;
  }
}

// No top-level await: `add` imports ticket-startable.mjs, which imports this module; an entry module
// still awaiting at its top level would wait on that import forever (Node exits 13).
if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  main(process.argv.slice(2)).then((code) => process.exit(code));
}
