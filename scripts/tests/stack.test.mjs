// harness-v2/46: scripts/stack.mjs, the one door for a GitHub stack. `gh` is never run: every gh
// call goes to a fake (an in-process `run`), git is real and runs in a throwaway repository pair
// (a bare "origin" and a clone). What the fake cannot show is listed in the pull request.
import "./offline-github.mjs";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { appendFileSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { HIGH_RISK_PATTERNS } from "../lib/review-risk.mjs";
import {
  assetName,
  effectiveMaxLayers,
  extensionBinary,
  HIGH_RISK_EXEMPLARS,
  highRiskReach,
  isLayerBranch,
  isProtectedBranch,
  layerBranch,
  layerRefusals,
  main,
  PIN,
  parseDiffRanges,
  pinProblems,
  rangeOverlaps,
  sameLines,
  scopeRanges,
  stackLimits,
  stateProblems,
} from "../stack.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const LIMITS = { maxLayers: 3, lane: "development" };
const GIT_ENV = {
  ...process.env,
  GIT_CONFIG_GLOBAL: "/dev/null",
  GIT_CONFIG_NOSYSTEM: "1",
  GIT_AUTHOR_NAME: "t",
  GIT_AUTHOR_EMAIL: "t@example.invalid",
  GIT_COMMITTER_NAME: "t",
  GIT_COMMITTER_EMAIL: "t@example.invalid",
};

function realGit(args, cwd) {
  const result = spawnSync("git", args, { cwd, env: GIT_ENV, encoding: "utf8" });
  return { status: result.status ?? 1, stdout: result.stdout ?? "", stderr: result.stderr ?? "" };
}

const ok = (stdout = "") => ({ status: 0, stdout, stderr: "" });
const fail = (stderr) => ({ status: 1, stdout: "", stderr });

/** A bare origin with `development`, a clone of it, and a fake gh over them. */
function fixture({ version = PIN.version, checksum = PIN.sha256["darwin-arm64"] } = {}) {
  const base = mkdtempSync(join(tmpdir(), "stack-door-"));
  const origin = join(base, "origin.git");
  const work = join(base, "work");
  realGit(["init", "--bare", "-b", "development", origin], base);
  realGit(["clone", origin, work], base);
  writeFileSync(
    join(work, "a.txt"),
    `${Array.from({ length: 12 }, (_, i) => `line ${i + 1}`).join("\n")}\n`,
  );
  realGit(["add", "."], work);
  realGit(["commit", "-m", "base"], work);
  realGit(["push", "origin", "HEAD:development"], work);
  realGit(["fetch", "origin"], work);
  realGit(["branch", "-u", "origin/development"], work);
  const fx = {
    base,
    origin,
    work,
    calls: [],
    lines: [],
    prs: new Map(),
    checks: new Map(),
    nextPr: 11,
    version,
    checksum,
    state: [],
  };
  const writeState = () => {
    writeFileSync(
      join(work, ".git", "gh-stack"),
      JSON.stringify({ stacks: [{ trunk: "development", branches: fx.state }] }),
    );
  };
  fx.writeState = writeState;
  const fakeGh = (args) => {
    fx.calls.push(["gh", ...args]);
    if (args[0] === "extension") {
      return ok(`gh stack\tgithub/gh-stack\t${fx.version}\n`);
    }
    if (args[0] === "stack") {
      if (args[1] === "init") {
        fx.state = [args.at(-1)];
        writeState();
        return ok("stack initialised");
      }
      if (args[1] === "add") {
        realGit(["switch", "-c", args[2]], work);
        fx.state.push(args[2]);
        writeState();
        return ok("layer added");
      }
      if (args[1] === "rebase") {
        const back = realGit(["branch", "--show-current"], work).stdout.trim();
        fx.state.forEach((branch, at) => {
          const onto = at === 0 ? "origin/development" : fx.state[at - 1];
          const done = realGit(["rebase", onto, branch], work);
          if (done.status !== 0) {
            throw new Error(`fake rebase failed: ${done.stderr}`);
          }
        });
        realGit(["switch", back], work);
        return ok("rebased");
      }
      if (args[1] === "push" || args[1] === "submit") {
        for (const branch of fx.state) {
          const tracked = realGit(
            ["rev-parse", "--verify", "--quiet", `refs/remotes/origin/${branch}`],
            work,
          ).stdout.trim();
          const lease = tracked
            ? `--force-with-lease=${branch}:${tracked}`
            : `--force-with-lease=${branch}:`;
          const pushed = realGit(["push", lease, "origin", `${branch}:${branch}`], work);
          if (pushed.status !== 0) {
            return fail(pushed.stderr);
          }
        }
        if (args[1] === "submit") {
          fx.state.forEach((branch, at) => {
            if (!fx.prs.has(branch)) {
              fx.prs.set(branch, {
                number: fx.nextPr++,
                baseRefName: at === 0 ? "development" : fx.state[at - 1],
                headRefName: branch,
                state: "OPEN",
                isDraft: true,
              });
            }
          });
        }
        return ok(`${args[1]} done`);
      }
      if (args[1] === "merge") {
        return ok("queued");
      }
      return fail(`fake: unknown stack command ${args[1]}`);
    }
    if (args[0] === "pr" && args[1] === "list") {
      const row = fx.prs.get(args[args.indexOf("--head") + 1]);
      return ok(JSON.stringify(row ? [row] : []));
    }
    if (args[0] === "pr" && args[1] === "view") {
      const row = [...fx.prs.values()].find((pr) => String(pr.number) === args[2]);
      return row ? ok(JSON.stringify(row)) : fail("no such pull request");
    }
    if (args[0] === "pr" && args[1] === "checks") {
      return ok(JSON.stringify(fx.checks.get(args[2]) ?? [{ name: "test", bucket: "pass" }]));
    }
    return fail(`fake: unknown gh ${args.join(" ")}`);
  };
  fx.io = {
    cwd: work,
    root: ROOT,
    platform: "darwin",
    arch: "arm64",
    env: { HOME: base },
    out: (line) => fx.lines.push(line),
    readText: (path) => {
      try {
        return readFileSync(path, "utf8");
      } catch {
        return null;
      }
    },
    sha256: () => fx.checksum,
    run: (command, args) => (command === "git" ? realGit(args, work) : fakeGh(args)),
  };
  fx.git = (...args) => {
    const result = realGit(args, work);
    assert.equal(result.status, 0, `git ${args.join(" ")}: ${result.stderr}`);
    return result.stdout.trim();
  };
  fx.commit = (file, content, message = `edit ${file}`) => {
    writeFileSync(join(work, file), content);
    fx.git("add", file);
    fx.git("commit", "-m", message);
  };
  fx.mutations = () => fx.calls.filter((call) => call[0] === "gh" && call[1] === "stack");
  fx.run = (argv, options = { limits: LIMITS }) => {
    const errors = [];
    const original = console.error;
    console.error = (line) => errors.push(String(line));
    return main(argv, fx.io, options).then(
      (code) => {
        console.error = original;
        return { code, errors: errors.join("\n") };
      },
      (error) => {
        console.error = original;
        throw error;
      },
    );
  };
  return fx;
}

/** What the merge queue does to a layer: a merge commit on origin/development. */
function land(fx, layer) {
  const back = fx.git("branch", "--show-current");
  fx.git("switch", "development");
  fx.git("merge", "--no-ff", "-m", `Merge ${layer}`, layer);
  fx.git("push", "origin", "development");
  fx.git("switch", back);
  fx.git("fetch", "origin");
}

function ticket(dir, name, text) {
  const path = join(dir, name);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
  return path;
}

const NORMAL = (extra = "") =>
  `# T\n\nStatus: ready\nBlocked by: none\nwrite-scope: docs/agents/**\nRisk: low.\n${extra}`;

/** A stack of `count` layers built through the door, each with one commit. */
async function stackOf(fx, count) {
  const tickets = mkdtempSync(join(tmpdir(), "stack-tickets-"));
  const none = { limits: LIMITS, startProblems: () => [] };
  for (let n = 1; n <= count; n += 1) {
    const file = ticket(tickets, `e${n}.md`, NORMAL(n > 1 ? `Stack-parent: eff/0${n - 1}\n` : ""));
    const done = await fx.run(["add", `eff/0${n}`, "--ticket-file", file], none);
    assert.equal(done.code, 0, done.errors);
    fx.commit(`layer${n}.txt`, `layer ${n}\n`);
  }
  return tickets;
}

// ---- the pin --------------------------------------------------------------------------------------

test("the pin names github/gh-stack v0.3.0 and a checksum for every asset of that release", () => {
  assert.equal(PIN.repository, "github/gh-stack");
  assert.equal(PIN.version, "v0.3.0");
  assert.equal(Object.keys(PIN.sha256).length, 9);
  for (const sum of Object.values(PIN.sha256)) {
    assert.match(sum, /^[0-9a-f]{64}$/);
  }
  assert.equal(assetName({ platform: "darwin", arch: "arm64" }), "darwin-arm64");
  assert.equal(assetName({ platform: "linux", arch: "x64" }), "linux-amd64");
  assert.equal(assetName({ platform: "win32", arch: "x64" }), "windows-amd64.exe");
});

test("pinProblems accepts the pinned version and checksum", () => {
  const fx = fixture();
  assert.deepEqual(pinProblems(fx.io), []);
});

test("pinProblems refuses a wrong version of gh stack", () => {
  const fx = fixture({ version: "v0.4.0" });
  assert.match(
    pinProblems(fx.io).join("\n"),
    /gh stack is v0\.4\.0, the door is pinned to v0\.3\.0/,
  );
});

test("pinProblems refuses a binary whose checksum is not the pinned one", () => {
  const fx = fixture({ checksum: "0".repeat(64) });
  assert.match(pinProblems(fx.io).join("\n"), /has checksum 0{64}, not the pinned/);
});

test("pinProblems refuses an extension of another owner with the same name", () => {
  const fx = fixture();
  fx.io.run = () => ok("gh stack\tsomeone/gh-stack\tv0.3.0\n");
  assert.match(pinProblems(fx.io).join("\n"), /github\/gh-stack is not installed/);
});

test("pinProblems refuses when gh stack is missing", () => {
  const fx = fixture();
  fx.io.run = () => ok("");
  assert.match(pinProblems(fx.io).join("\n"), /not installed/);
});

test("a wrong version stops every verb before anything runs", async () => {
  const fx = fixture({ version: "v9.9.9" });
  for (const argv of [["submit"], ["rebase"], ["push"], ["merge", "12"]]) {
    const done = await fx.run(argv);
    assert.equal(done.code, 1, argv.join(" "));
    assert.match(done.errors, /pinned to v0\.3\.0/);
  }
  assert.deepEqual(fx.mutations(), []);
});

test("the extension binary is found where gh puts it", () => {
  assert.equal(
    extensionBinary({ platform: "darwin", env: { HOME: "/h" } }),
    "/h/.local/share/gh/extensions/gh-stack/gh-stack",
  );
  assert.equal(
    extensionBinary({ platform: "linux", env: { XDG_DATA_HOME: "/x" } }),
    "/x/gh/extensions/gh-stack/gh-stack",
  );
});

// ---- limits that cannot enable themselves ------------------------------------------------------

const config = (maxLayers) =>
  JSON.stringify({
    lanes: { integration: "development" },
    stack: maxLayers === undefined ? undefined : { maxLayers },
  });

test("a limit raised in the working file does not count until it is on the lane", () => {
  assert.equal(effectiveMaxLayers(5, 3), 3);
  assert.equal(
    stackLimits({ readWorking: () => config(5), readBase: () => config(3) }).maxLayers,
    3,
  );
});

test("a limit the lane does not have yet stands at three, whatever the working file says", () => {
  assert.equal(
    stackLimits({ readWorking: () => config(9), readBase: () => config(undefined) }).maxLayers,
    3,
  );
});

test("lowering the limit counts at once", () => {
  assert.equal(
    stackLimits({ readWorking: () => config(2), readBase: () => config(3) }).maxLayers,
    2,
  );
});

test("a lane whose config cannot be read refuses instead of guessing", () => {
  assert.throws(
    () => stackLimits({ readWorking: () => config(3), readBase: () => null }),
    /cannot read factory\.config\.json on origin\/development/,
  );
});

test("nonsense in the config falls back to three", () => {
  assert.equal(effectiveMaxLayers("many", 0), 3);
  assert.equal(effectiveMaxLayers(undefined, undefined), 3);
});

test("the checked-in config sets three layers", () => {
  const checkedIn = JSON.parse(readFileSync(join(ROOT, "factory.config.json"), "utf8"));
  assert.equal(checkedIn.stack.maxLayers, 3);
});

// ---- branch names and attention ----------------------------------------------------------------

test("a layer is stack/<effort>-<NN> and a protected branch is never one", () => {
  assert.equal(layerBranch("harness-v2/46"), "stack/harness-v2-46");
  assert.equal(layerBranch("eff/7"), "stack/eff-07");
  assert.throws(() => layerBranch("46"), /not a ticket reference/);
  assert.ok(isLayerBranch("stack/eff-01"));
  for (const name of [
    "development",
    "staging",
    "production",
    "main",
    "master",
    "release/1.0",
    "refs/heads/development",
  ]) {
    assert.ok(isProtectedBranch(name), name);
    assert.ok(!isLayerBranch(name), name);
  }
  assert.ok(!isLayerBranch("feature/x"));
});

test("every high-risk pattern has an exemplar path, so a write-scope can be asked about it", () => {
  for (const pattern of HIGH_RISK_PATTERNS) {
    assert.ok(
      HIGH_RISK_EXEMPLARS.some((path) => pattern.test(path)),
      String(pattern),
    );
  }
});

test("a write-scope that lies in or covers an attention path reaches it; a plain one does not", () => {
  assert.ok(highRiskReach([".claude/hooks/**"]).length > 0);
  assert.ok(highRiskReach(["scripts/**"]).length > 0);
  assert.ok(highRiskReach(["**"]).length > 0);
  assert.ok(highRiskReach(["factory.config.json"]).length > 0);
  assert.deepEqual(highRiskReach(["docs/agents/**", "scripts/tests/**", "apps/mobile/app/**"]), []);
});

const REPOS = {
  publicRepository: "KitCollective/kit-collective",
  privateRepository: "KitCollective/kit-collective-private",
};

test("layerRefusals names each reason on its own", () => {
  assert.deepEqual(layerRefusals(NORMAL(), "eff/01", REPOS), []);
  assert.match(
    layerRefusals("Risk: high. Trust root.\nwrite-scope: docs/**\n", "eff/01", REPOS).join("\n"),
    /eff\/01 is Risk: high/,
  );
  assert.match(
    layerRefusals("Risk: normal, it is attention.\nwrite-scope: docs/**\n", "eff/01", REPOS).join(
      "\n",
    ),
    /is attention/,
  );
  assert.match(
    layerRefusals("Risk: low.\nwrite-scope: .github/workflows/**\n", "eff/01", REPOS).join("\n"),
    /reaches attention paths/,
  );
  assert.match(
    layerRefusals(
      "Risk: low.\nRepository: KitCollective/kit-collective-private\n",
      "eff/01",
      REPOS,
    ).join("\n"),
    /builds in the private repository/,
  );
  assert.match(
    layerRefusals("Risk: low.\nRepository: Other/repo\n", "eff/01", REPOS).join("\n"),
    /builds in Other\/repo/,
  );
});

test("write-scope entries can name lines, and two that share a line clash", () => {
  const parent = scopeRanges(["scripts/x.mjs:10-40", "docs/**"]);
  assert.deepEqual(parent, [{ path: "scripts/x.mjs", from: 10, to: 40 }]);
  assert.equal(rangeOverlaps(parent, scopeRanges(["scripts/x.mjs:40-50"])).length, 1);
  assert.equal(rangeOverlaps(parent, scopeRanges(["scripts/x.mjs:41-50"])).length, 0);
  assert.equal(rangeOverlaps(parent, scopeRanges(["scripts/y.mjs:10-40"])).length, 0);
});

// ---- diffs ----------------------------------------------------------------------------------------

test("the line ranges of a -U0 diff are read for both sides", () => {
  const diff = [
    "diff --git a/a.txt b/a.txt",
    "--- a/a.txt",
    "+++ b/a.txt",
    "@@ -2,2 +2,3 @@",
    "@@ -9 +10,0 @@",
    "diff --git a/b.txt b/b.txt",
    "@@ -0,0 +1,4 @@",
  ].join("\n");
  const ranges = parseDiffRanges(diff);
  assert.deepEqual(ranges.get("a.txt"), {
    old: [
      [2, 3],
      [9, 9],
    ],
    new: [
      [2, 4],
      [10, 10],
    ],
  });
  assert.deepEqual(ranges.get("b.txt").new, [[1, 4]]);
});

test("an upper layer that rewrites lines of the lower layer is found; one that does not is not", () => {
  const lower = parseDiffRanges("diff --git a/a.txt b/a.txt\n@@ -1,3 +1,3 @@\n");
  assert.equal(
    sameLines(lower, parseDiffRanges("diff --git a/a.txt b/a.txt\n@@ -2 +2 @@\n")).length,
    1,
  );
  assert.equal(
    sameLines(lower, parseDiffRanges("diff --git a/a.txt b/a.txt\n@@ -10 +10 @@\n")).length,
    0,
  );
  assert.equal(
    sameLines(lower, parseDiffRanges("diff --git a/other.txt b/other.txt\n@@ -2 +2 @@\n")).length,
    0,
  );
});

// ---- gh stack's own state ---------------------------------------------------------------------------

test("a branch that gh stack tracks and that is not a layer is refused", () => {
  const locals = new Set(["development", "stack/eff-01", "feature/x"]);
  assert.deepEqual(
    stateProblems(
      JSON.stringify({ stacks: [{ trunk: "development", branches: ["stack/eff-01"] }] }),
      locals,
      "development",
    ),
    [],
  );
  assert.match(
    stateProblems(
      JSON.stringify({ stacks: [{ branches: ["stack/eff-01", "feature/x"] }] }),
      locals,
      "development",
    ).join("\n"),
    /tracks feature\/x/,
  );
  assert.match(
    stateProblems("{not json", locals, "development").join("\n"),
    /cannot be read as JSON/,
  );
  assert.deepEqual(stateProblems(null, locals, "development"), []);
});

// ---- add --------------------------------------------------------------------------------------------

test("add makes the bottom layer from origin/development and starts the stack with it", async () => {
  const fx = fixture();
  const tickets = mkdtempSync(join(tmpdir(), "stack-tickets-"));
  const file = ticket(tickets, "e1.md", NORMAL());
  const done = await fx.run(["add", "eff/01", "--ticket-file", file], {
    limits: LIMITS,
    startProblems: () => [],
  });
  assert.equal(done.code, 0, done.errors);
  assert.equal(fx.git("branch", "--show-current"), "stack/eff-01");
  assert.deepEqual(fx.mutations(), [
    ["gh", "stack", "init", "--base", "development", "stack/eff-01"],
  ]);
});

test("add refuses a ticket that is attention, as a bottom layer and as a layer on top", async () => {
  const fx = fixture();
  const tickets = mkdtempSync(join(tmpdir(), "stack-tickets-"));
  const none = { limits: LIMITS, startProblems: () => [] };
  const high = ticket(
    tickets,
    "h.md",
    "# T\n\nStatus: ready\nRisk: high. Trust root.\nwrite-scope: docs/**\n",
  );
  const done = await fx.run(["add", "eff/01", "--ticket-file", high], none);
  assert.equal(done.code, 1);
  assert.match(done.errors, /Risk: high/);
  assert.deepEqual(fx.mutations(), []);
  const hooks = ticket(
    tickets,
    "k.md",
    "# T\n\nStatus: ready\nRisk: low.\nwrite-scope: .claude/hooks/**\n",
  );
  const second = await fx.run(["add", "eff/02", "--ticket-file", hooks], none);
  assert.equal(second.code, 1);
  assert.match(second.errors, /reaches attention paths/);
  assert.deepEqual(fx.mutations(), []);
});

test("add reports what the start check refuses", async () => {
  const fx = fixture();
  const tickets = mkdtempSync(join(tmpdir(), "stack-tickets-"));
  const file = ticket(tickets, "e1.md", NORMAL());
  const done = await fx.run(["add", "eff/01", "--ticket-file", file], {
    limits: LIMITS,
    startProblems: () => ["parent eff/00 is not green: PENDING"],
  });
  assert.equal(done.code, 1);
  assert.match(done.errors, /parent eff\/00 is not green/);
  assert.deepEqual(fx.mutations(), []);
});

test("add builds three layers and refuses a fourth", async () => {
  const fx = fixture();
  const tickets = await stackOf(fx, 3);
  assert.deepEqual(
    fx.mutations().map((call) => call.slice(2, 3)[0]),
    ["init", "add", "add"],
  );
  const fourth = ticket(tickets, "e4.md", NORMAL("Stack-parent: eff/03\n"));
  const done = await fx.run(["add", "eff/04", "--ticket-file", fourth], {
    limits: LIMITS,
    startProblems: () => [],
  });
  assert.equal(done.code, 1);
  assert.match(done.errors, /at most 3 layers; stack\/eff-04 would be layer 4/);
  assert.equal(fx.mutations().length, 3);
});

test("add counts only this stack's layers, and only the unmerged ones", async () => {
  const fx = fixture();
  await stackOf(fx, 3);
  // Layer 1 reaches development: it has left the stack, so a new layer on top is the third again.
  land(fx, "stack/eff-01");
  const tickets = mkdtempSync(join(tmpdir(), "stack-tickets-"));
  fx.git("switch", "stack/eff-03");
  const file = ticket(tickets, "e4.md", NORMAL("Stack-parent: eff/03\n"));
  const done = await fx.run(["add", "eff/04", "--ticket-file", file], {
    limits: LIMITS,
    startProblems: () => [],
  });
  assert.equal(done.code, 0, done.errors);
});

test("add refuses a layer whose parent is not checked out, or not on top", async () => {
  const fx = fixture();
  const tickets = await stackOf(fx, 2);
  fx.git("switch", "stack/eff-01");
  const file = ticket(tickets, "e3.md", NORMAL("Stack-parent: eff/02\n"));
  const wrong = await fx.run(["add", "eff/03", "--ticket-file", file], {
    limits: LIMITS,
    startProblems: () => [],
  });
  assert.equal(wrong.code, 1);
  assert.match(wrong.errors, /stack\/eff-02 must be checked out/);
  const underneath = ticket(tickets, "e3b.md", NORMAL("Stack-parent: eff/01\n"));
  const notTop = await fx.run(["add", "eff/03", "--ticket-file", underneath], {
    limits: LIMITS,
    startProblems: () => [],
  });
  assert.equal(notTop.code, 1);
  assert.match(notTop.errors, /not the top layer/);
});

// ---- the rewriting verbs -------------------------------------------------------------------------------

for (const verb of ["rebase", "push", "submit"]) {
  test(`${verb} refuses on development, and on a branch outside the stack`, async () => {
    const fx = fixture();
    await stackOf(fx, 1);
    fx.git("switch", "development");
    const onTrunk = await fx.run([verb]);
    assert.equal(onTrunk.code, 1);
    assert.match(onTrunk.errors, /development is a protected branch/);
    fx.git("switch", "-c", "feature/x");
    const outside = await fx.run([verb]);
    assert.equal(outside.code, 1);
    assert.match(outside.errors, /feature\/x is not a layer branch/);
    assert.deepEqual(
      fx.mutations().map((call) => call[2]),
      ["init"],
    );
  });

  test(`${verb} refuses a stack of more than three layers`, async () => {
    const fx = fixture();
    await stackOf(fx, 3);
    fx.commit("extra.txt", "x\n");
    fx.git("switch", "-c", "stack/eff-04");
    fx.commit("fourth.txt", "four\n");
    const done = await fx.run([verb]);
    assert.equal(done.code, 1);
    assert.match(done.errors, /the stack has 4 layers; the limit is 3/);
    assert.equal(fx.mutations().length, 3);
  });

  test(`${verb} refuses when gh stack tracks a branch that is not a layer`, async () => {
    const fx = fixture();
    await stackOf(fx, 1);
    fx.git("branch", "foreign");
    fx.state.push("foreign");
    fx.writeState();
    const done = await fx.run([verb]);
    assert.equal(done.code, 1);
    assert.match(done.errors, /tracks foreign, which is not a layer branch/);
    assert.deepEqual(
      fx.mutations().map((call) => call[2]),
      ["init"],
    );
  });
}

test("push refuses when somebody else moved a layer on origin since the last fetch", async () => {
  const fx = fixture();
  await stackOf(fx, 2);
  const first = await fx.run(["push"]);
  assert.equal(first.code, 0, first.errors);
  // Another clone adds a commit to layer 1 on origin; this checkout has not fetched it.
  const other = join(fx.base, "other");
  realGit(["clone", fx.origin, other], fx.base);
  realGit(["switch", "stack/eff-01"], other);
  writeFileSync(join(other, "theirs.txt"), "theirs\n");
  realGit(["add", "."], other);
  realGit(["commit", "-m", "theirs"], other);
  realGit(["push", "origin", "stack/eff-01"], other);
  const before = fx.mutations().length;
  fx.git("switch", "stack/eff-02");
  const done = await fx.run(["push"]);
  assert.equal(done.code, 1);
  assert.match(done.errors, /stack\/eff-01 moved on origin since the last fetch/);
  assert.equal(fx.mutations().length, before);
});

test("rebase refuses over commits on origin that this checkout lacks", async () => {
  const fx = fixture();
  await stackOf(fx, 2);
  assert.equal((await fx.run(["push"])).code, 0);
  const other = join(fx.base, "other");
  realGit(["clone", fx.origin, other], fx.base);
  realGit(["switch", "stack/eff-01"], other);
  writeFileSync(join(other, "theirs.txt"), "theirs\n");
  realGit(["add", "."], other);
  realGit(["commit", "-m", "theirs"], other);
  realGit(["push", "origin", "stack/eff-01"], other);
  const before = fx.mutations().length;
  const done = await fx.run(["rebase"]);
  assert.equal(done.code, 1);
  assert.match(done.errors, /stack\/eff-01 has commits on origin that this checkout lacks/);
  assert.equal(fx.mutations().length, before);
});

test("a dirty working tree stops rebase, push and submit", async () => {
  const fx = fixture();
  await stackOf(fx, 1);
  writeFileSync(join(fx.work, "dirty.txt"), "x\n");
  for (const verb of ["rebase", "push", "submit"]) {
    const done = await fx.run([verb]);
    assert.equal(done.code, 1);
    assert.match(done.errors, /working tree is not clean/);
  }
});

test("a layer that has reached development is no longer part of the stack the door rewrites", async () => {
  const fx = fixture();
  await stackOf(fx, 2);
  land(fx, "stack/eff-01");
  const done = await fx.run(["status"]);
  assert.equal(done.code, 0, done.errors);
  assert.deepEqual(
    fx.lines.filter((line) => line.startsWith("stack of")),
    ["stack of stack/eff-02: 1 of at most 3 layers"],
  );
});

test("rebase and push take a fix in the lower layer up to the layers above, without a person", async (t) => {
  const fx = fixture();
  await stackOf(fx, 2);
  const pushed = await fx.run(["push"]);
  assert.equal(pushed.code, 0, pushed.errors);
  const upperBefore = fx.git("rev-parse", "stack/eff-02");
  // The fix goes in the lower layer.
  fx.git("switch", "stack/eff-01");
  fx.commit("layer1.txt", "layer 1, fixed\n", "fix in layer 1");
  const fixed = fx.git("rev-parse", "stack/eff-01");
  const rebased = await fx.run(["rebase"]);
  assert.equal(rebased.code, 0, rebased.errors);
  const upperAfter = fx.git("rev-parse", "stack/eff-02");
  assert.notEqual(upperAfter, upperBefore, "the upper layer was rewritten");
  assert.equal(fx.git("merge-base", fixed, upperAfter), fixed, "the upper layer contains the fix");
  assert.equal(fx.git("show", "stack/eff-02:layer1.txt"), "layer 1, fixed");
  assert.equal(fx.git("show", "stack/eff-02:layer2.txt"), "layer 2");
  const second = await fx.run(["push"]);
  assert.equal(second.code, 0, second.errors);
  for (const layer of ["stack/eff-01", "stack/eff-02"]) {
    assert.equal(
      realGit(["rev-parse", `refs/heads/${layer}`], fx.origin).stdout.trim(),
      fx.git("rev-parse", layer),
      layer,
    );
  }
  t.diagnostic(
    [
      "two layers through the door in a throwaway repository (fake gh, real git)",
      `gh calls: ${fx
        .mutations()
        .map((call) => call.slice(1).join(" "))
        .join(" | ")}`,
      `lower layer fix     ${fixed.slice(0, 10)}`,
      `upper layer before  ${upperBefore.slice(0, 10)}`,
      `upper layer after   ${upperAfter.slice(0, 10)} (contains the fix: yes)`,
      "origin equals local for both layers after the push: yes",
      ...fx.lines,
    ].join("\n"),
  );
});

// ---- submit and merge ---------------------------------------------------------------------------------------

test("submit refuses layers that rewrite each other's lines, and passes layers that do not", async () => {
  const fx = fixture();
  const tickets = mkdtempSync(join(tmpdir(), "stack-tickets-"));
  const none = { limits: LIMITS, startProblems: () => [] };
  await fx.run(["add", "eff/01", "--ticket-file", ticket(tickets, "a.md", NORMAL())], none);
  fx.commit(
    "a.txt",
    readFileSync(join(fx.work, "a.txt"), "utf8").replace("line 2\n", "line 2 changed below\n"),
  );
  await fx.run(
    ["add", "eff/02", "--ticket-file", ticket(tickets, "b.md", NORMAL("Stack-parent: eff/01\n"))],
    none,
  );
  fx.commit(
    "a.txt",
    readFileSync(join(fx.work, "a.txt"), "utf8").replace(
      "line 2 changed below\n",
      "line 2 changed above\n",
    ),
  );
  const clash = await fx.run(["submit"]);
  assert.equal(clash.code, 1);
  assert.match(clash.errors, /stack\/eff-02 rewrites lines of stack\/eff-01/);
  assert.equal(fx.mutations().filter((call) => call[2] === "submit").length, 0);
  // The second layer instead touches lines the first did not.
  fx.git("reset", "--hard", "HEAD~1");
  fx.commit(
    "a.txt",
    readFileSync(join(fx.work, "a.txt"), "utf8").replace("line 10\n", "line 10 changed above\n"),
  );
  const fine = await fx.run(["submit"]);
  assert.equal(fine.code, 0, fine.errors);
  assert.equal(fx.mutations().filter((call) => call[2] === "submit").length, 1);
});

test("submit runs from the top layer only", async () => {
  const fx = fixture();
  await stackOf(fx, 2);
  fx.git("switch", "stack/eff-01");
  const done = await fx.run(["submit"]);
  assert.equal(done.code, 1);
  assert.match(done.errors, /submit runs from the top layer/);
});

test("merge refuses a layer that is a draft, red, or has the wrong base, and merges nothing", async () => {
  const fx = fixture();
  await stackOf(fx, 2);
  assert.equal((await fx.run(["submit"])).code, 0);
  const top = fx.prs.get("stack/eff-02").number;
  const draft = await fx.run(["merge", String(top)]);
  assert.equal(draft.code, 1);
  assert.match(draft.errors, /is a draft/);
  for (const pr of fx.prs.values()) {
    pr.isDraft = false;
  }
  fx.checks.set(String(fx.prs.get("stack/eff-01").number), [{ name: "test", bucket: "fail" }]);
  const red = await fx.run(["merge", String(top)]);
  assert.equal(red.code, 1);
  assert.match(red.errors, /stack\/eff-01 .* is not green: RED/);
  fx.checks.clear();
  fx.prs.get("stack/eff-02").baseRefName = "development";
  const wrongBase = await fx.run(["merge", String(top)]);
  assert.equal(wrongBase.code, 1);
  assert.match(wrongBase.errors, /has base development, expected stack\/eff-01/);
  assert.equal(fx.mutations().filter((call) => call[2] === "merge").length, 0);
});

test("merge queues every layer up to the pull request when all are open, ready and green", async () => {
  const fx = fixture();
  await stackOf(fx, 2);
  assert.equal((await fx.run(["submit"])).code, 0);
  for (const pr of fx.prs.values()) {
    pr.isDraft = false;
  }
  const done = await fx.run(["merge", String(fx.prs.get("stack/eff-02").number)]);
  assert.equal(done.code, 0, done.errors);
  assert.deepEqual(fx.mutations().at(-1), [
    "gh",
    "stack",
    "merge",
    String(fx.prs.get("stack/eff-02").number),
    "--yes",
  ]);
});

test("merge refuses a pull request that is not a layer", async () => {
  const fx = fixture();
  fx.prs.set("feature/x", {
    number: 77,
    baseRefName: "development",
    headRefName: "feature/x",
    state: "OPEN",
    isDraft: false,
  });
  const done = await fx.run(["merge", "77"]);
  assert.equal(done.code, 1);
  assert.match(done.errors, /feature\/x, not a layer branch/);
  assert.equal(fx.mutations().length, 0);
});

test("an unknown verb or a missing argument is a usage error", async () => {
  const fx = fixture();
  const original = console.error;
  console.error = () => {};
  try {
    assert.equal(await main([], fx.io), 2);
    assert.equal(await main(["amend"], fx.io), 2);
  } finally {
    console.error = original;
  }
  assert.equal((await fx.run(["merge"])).code, 1);
  assert.equal((await fx.run(["add", "eff/01"])).code, 1);
});

test("the door never passes a flag that would let gh stack push without a lease or in part", async () => {
  const fx = fixture();
  await stackOf(fx, 2);
  await fx.run(["push"]);
  await fx.run(["submit", "--open"]);
  for (const call of fx.mutations()) {
    assert.ok(!call.some((word) => /no-atomic|force|--remote/.test(word)), call.join(" "));
  }
  appendFileSync(join(fx.base, "log"), "");
});

test("after a fix in the lowest layer the door still sees every layer above it", async () => {
  const fx = fixture();
  await stackOf(fx, 3);
  fx.git("switch", "-c", "stack/eff-04");
  fx.commit("fourth.txt", "four\n");
  fx.git("switch", "stack/eff-01");
  fx.commit("layer1.txt", "layer 1, fixed\n", "fix in layer 1");
  const done = await fx.run(["rebase"]);
  assert.equal(done.code, 1);
  assert.match(done.errors, /the stack has 4 layers; the limit is 3/);
  assert.equal(fx.mutations().filter((call) => call[2] === "rebase").length, 0);
});
