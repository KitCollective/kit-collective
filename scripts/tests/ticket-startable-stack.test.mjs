// harness-v2/46: the start check knows a layer of a stack (`Stack-parent: <effort>/<NN>`). One test
// per refusal, each with its own reason, and one for the allowed case. GitHub is never reached: the
// stack rules get their limits, tickets and CI from the test.
import "./offline-github.mjs";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { stackLimits } from "../stack.mjs";
import { startProblems } from "../ticket-startable.mjs";

const REPOSITORIES = {
  publicRepository: "KitCollective/kit-collective",
  privateRepository: "KitCollective/kit-collective-private",
};

/** Tickets as files: `[ "eff/issues/02-b.md", { status, blockedBy, parent, ... } ]`. */
function tickets(entries) {
  const root = mkdtempSync(join(tmpdir(), "startable-stack-"));
  for (const [path, fields] of entries) {
    const file = join(root, path);
    mkdirSync(dirname(file), { recursive: true });
    const header = [
      "# T",
      "",
      `Status: ${fields.status ?? "ready"}`,
      "Milestone: 1. M",
      `Blocked by: ${fields.blockedBy ?? "none"}`,
      `write-scope: ${fields.scope ?? "docs/agents/**"}`,
      `Risk: ${fields.risk ?? "low."}`,
    ];
    if (fields.parent) {
      header.push(`Stack-parent: ${fields.parent}`);
    }
    if (fields.repository) {
      header.push(`Repository: ${fields.repository}`);
    }
    writeFileSync(file, `${header.join("\n")}\n`);
  }
  return root;
}

function context(root, { maxLayers = 3, green = { ok: true } } = {}) {
  const asked = [];
  return {
    asked,
    limits: { maxLayers },
    repositories: REPOSITORIES,
    findTicket(_from, ref) {
      const [effort, number] = ref.split("/");
      const dir = join(root, effort, "issues");
      const name = readdirSync(dir).find((n) => n.startsWith(`${number.padStart(2, "0")}-`));
      return name ? { path: join(dir, name), text: readFileSync(join(dir, name), "utf8") } : null;
    },
    parentGreen(ref, branch) {
      asked.push([ref, branch]);
      return green;
    },
  };
}

const problemsOf = (root, file, options) =>
  startProblems(join(root, file), { stack: context(root, options) });

test("a layer on a built parent with green checks may start, and the parent need not be merged", () => {
  const root = tickets([
    ["eff/issues/01-a.md", { status: "built" }],
    ["eff/issues/02-b.md", { blockedBy: "01", parent: "eff/01" }],
  ]);
  const stack = context(root);
  assert.deepEqual(startProblems(join(root, "eff/issues/02-b.md"), { stack }), []);
  assert.deepEqual(stack.asked, [["eff/01", "stack/eff-01"]]);
});

test("a ticket without a Stack-parent is judged as before and never reaches the stack rules", () => {
  const root = tickets([["eff/issues/02-b.md", {}]]);
  const stack = {
    get limits() {
      throw new Error("the stack rules ran");
    },
  };
  assert.deepEqual(startProblems(join(root, "eff/issues/02-b.md"), { stack }), []);
});

test("another blocker that is not merged still stops a layer", () => {
  const root = tickets([
    ["eff/issues/01-a.md", { status: "built" }],
    ["eff/issues/03-c.md", { status: "built" }],
    ["eff/issues/02-b.md", { blockedBy: "01, 03", parent: "eff/01" }],
  ]);
  assert.match(
    problemsOf(root, "eff/issues/02-b.md").join("\n"),
    /blocker 03 .* is built, needs merged/,
  );
});

test("a fourth layer is refused", () => {
  const root = tickets([
    ["eff/issues/01-a.md", { status: "built" }],
    ["eff/issues/02-b.md", { status: "built", parent: "eff/01" }],
    ["eff/issues/03-c.md", { status: "built", parent: "eff/02" }],
    ["eff/issues/04-d.md", { parent: "eff/03" }],
  ]);
  assert.deepEqual(problemsOf(root, "eff/issues/04-d.md"), [
    "this ticket would be layer 4 of a stack; the limit is 3 layers",
  ]);
});

test("a limit raised in the pull request that raises it does not make a fourth layer startable", () => {
  const root = tickets([
    ["eff/issues/01-a.md", { status: "built" }],
    ["eff/issues/02-b.md", { status: "built", parent: "eff/01" }],
    ["eff/issues/03-c.md", { status: "built", parent: "eff/02" }],
    ["eff/issues/04-d.md", { parent: "eff/03" }],
  ]);
  const config = (n) =>
    JSON.stringify({ lanes: { integration: "development" }, stack: { maxLayers: n } });
  const limits = stackLimits({ readWorking: () => config(9), readBase: () => config(3) });
  const stack = { ...context(root), limits };
  assert.match(
    startProblems(join(root, "eff/issues/04-d.md"), { stack }).join("\n"),
    /layer 4 of a stack; the limit is 3/,
  );
});

test("a ticket that is Risk: high is refused as a layer", () => {
  const root = tickets([
    ["eff/issues/01-a.md", { status: "built" }],
    ["eff/issues/02-b.md", { parent: "eff/01", risk: "high. Trust root." }],
  ]);
  assert.deepEqual(problemsOf(root, "eff/issues/02-b.md"), [
    "this ticket is Risk: high; a ticket that is attention is never in a stack",
  ]);
});

test("a stack that already has an attention ticket refuses the next layer", () => {
  const root = tickets([
    ["eff/issues/01-a.md", { status: "built", risk: "high. Trust root." }],
    ["eff/issues/02-b.md", { parent: "eff/01" }],
  ]);
  assert.deepEqual(problemsOf(root, "eff/issues/02-b.md"), [
    "eff/01 is Risk: high; a ticket that is attention is never in a stack",
  ]);
});

test("a write-scope that reaches an attention path is refused whatever the Risk line says", () => {
  const root = tickets([
    ["eff/issues/01-a.md", { status: "built" }],
    ["eff/issues/02-b.md", { parent: "eff/01", scope: ".github/workflows/**, docs/**" }],
  ]);
  assert.match(
    problemsOf(root, "eff/issues/02-b.md").join("\n"),
    /this ticket has a write-scope that reaches attention paths/,
  );
});

test("a ticket whose Risk line says it is attention is refused", () => {
  const root = tickets([
    ["eff/issues/01-a.md", { status: "built" }],
    ["eff/issues/02-b.md", { parent: "eff/01", risk: "normal, but attention (a gate)." }],
  ]);
  assert.match(problemsOf(root, "eff/issues/02-b.md").join("\n"), /this ticket is attention/);
});

test("a child in the private repository is refused", () => {
  const root = tickets([
    ["eff/issues/01-a.md", { status: "built" }],
    ["eff/issues/02-b.md", { parent: "eff/01", repository: REPOSITORIES.privateRepository }],
  ]);
  assert.deepEqual(problemsOf(root, "eff/issues/02-b.md"), [
    "this ticket builds in the private repository; stacks do not cross repositories",
  ]);
});

test("a parent in the private repository is refused", () => {
  const root = tickets([
    ["eff/issues/01-a.md", { status: "built", repository: REPOSITORIES.privateRepository }],
    ["eff/issues/02-b.md", { parent: "eff/01" }],
  ]);
  assert.deepEqual(problemsOf(root, "eff/issues/02-b.md"), [
    "eff/01 builds in the private repository; stacks do not cross repositories",
  ]);
});

test("a write-scope that names the same lines as the parent is refused; the same file is fine", () => {
  const root = tickets([
    ["eff/issues/01-a.md", { status: "built", scope: "scripts/x.mjs:10-40, docs/agents/**" }],
    ["eff/issues/02-b.md", { parent: "eff/01", scope: "scripts/x.mjs:40-60" }],
    ["eff/issues/03-c.md", { parent: "eff/01", scope: "scripts/x.mjs:41-60" }],
    ["eff/issues/04-d.md", { parent: "eff/01", scope: "scripts/x.mjs, docs/agents/**" }],
  ]);
  assert.deepEqual(problemsOf(root, "eff/issues/02-b.md"), [
    "write-scope overlaps the parent eff/01 on the same lines: scripts/x.mjs:10-40 and scripts/x.mjs:40-60",
  ]);
  assert.deepEqual(problemsOf(root, "eff/issues/03-c.md"), []);
  assert.deepEqual(problemsOf(root, "eff/issues/04-d.md"), []);
});

test("a parent whose required checks are not green is refused with the reason", () => {
  const root = tickets([
    ["eff/issues/01-a.md", { status: "built" }],
    ["eff/issues/02-b.md", { parent: "eff/01" }],
  ]);
  assert.deepEqual(
    problemsOf(root, "eff/issues/02-b.md", {
      green: { ok: false, reason: "PENDING (0 pass, 0 fail, 1 pending, 0 skipped): test" },
    }),
    ["parent eff/01 is not green: PENDING (0 pass, 0 fail, 1 pending, 0 skipped): test"],
  );
});

test("a parent that is not built is refused, and CI is not asked about it", () => {
  const root = tickets([
    ["eff/issues/01-a.md", { status: "in-progress" }],
    ["eff/issues/02-b.md", { parent: "eff/01" }],
  ]);
  const stack = context(root);
  assert.deepEqual(startProblems(join(root, "eff/issues/02-b.md"), { stack }), [
    "parent eff/01 is in-progress, needs built",
  ]);
  assert.deepEqual(stack.asked, []);
});

test("a parent that is already merged needs no stack", () => {
  const root = tickets([
    ["eff/issues/01-a.md", { status: "merged" }],
    ["eff/issues/02-b.md", { parent: "eff/01" }],
  ]);
  assert.deepEqual(problemsOf(root, "eff/issues/02-b.md"), []);
});

test("a Stack-parent that does not exist, names no ticket, or loops is refused", () => {
  const root = tickets([
    ["eff/issues/02-b.md", { parent: "eff/09" }],
    ["eff/issues/03-c.md", { parent: "later" }],
    ["eff/issues/04-d.md", { status: "built", parent: "eff/05" }],
    ["eff/issues/05-e.md", { status: "built", parent: "eff/04" }],
  ]);
  assert.deepEqual(problemsOf(root, "eff/issues/02-b.md"), ["Stack-parent eff/09 not found"]);
  assert.deepEqual(problemsOf(root, "eff/issues/03-c.md"), [
    'Stack-parent "later" names no ticket (use <effort>/<NN>)',
  ]);
  assert.match(problemsOf(root, "eff/issues/04-d.md").join("\n"), /Stack-parent chain loops/);
});

test("each reason is its own line, not merged into one", () => {
  const root = tickets([
    ["eff/issues/01-a.md", { status: "built", repository: REPOSITORIES.privateRepository }],
    ["eff/issues/02-b.md", { parent: "eff/01", risk: "high." }],
  ]);
  assert.equal(
    problemsOf(root, "eff/issues/02-b.md", { green: { ok: false, reason: "RED" } }).length,
    3,
  );
});
