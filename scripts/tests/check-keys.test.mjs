import "./offline-github.mjs";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { check, comment, LAST_EXEMPT_PR, MARKER, run } from "../check-keys.mjs";

const BASE = ["0001-a.md", "0002-b.md", "0092-z.md", "README.md"];

const pr = (over = {}) => ({
  number: LAST_EXEMPT_PR + 1,
  title: "ENG-65: x",
  body: "",
  author: "eskobar95",
  authorType: "User",
  baseRef: "development",
  ...over,
});

const problems = (over, files = BASE, baseFiles = BASE) =>
  check({ files, baseFiles, pr: pr(over) }).problems;

test("a title without a key fails", () => {
  for (const title of [
    "Add a guide",
    "harness-v2/44: what changed",
    "Fix for ENG-65: x",
    "ENG-65",
    "ENG-65:",
    "ENG-65:x",
    "eng-65: x",
    "NO-TICKET",
  ]) {
    assert.match(problems({ title }).join("\n"), /title does not start/, title);
  }
});

test("a title that starts with its key passes", () => {
  for (const title of ["ENG-65: x", "NO-TICKET: x", "ENG-65 · harness-v2/44: x"]) {
    assert.deepEqual(problems({ title }), [], title);
  }
});

test("an ADR reference that names no file fails, in the title and in the body", () => {
  assert.match(problems({ title: "ENG-65: ADR-9999" }).join("\n"), /ADR-9999 names no file/);
  assert.match(problems({ body: "Touches ADR-9999." }).join("\n"), /ADR-9999 names no file/);
  assert.match(problems({ body: "Touches `ADR-9999`." }).join("\n"), /ADR-9999 names no file/);
  assert.deepEqual(problems({ body: "Touches ADR-0002 and ADR-0092." }), []);
});

test("a fenced block or an HTML comment in the body is an example, not a reference", () => {
  assert.deepEqual(problems({ body: "```text\nADR-9999\n```\n<!-- ADR-9998 -->" }), []);
});

test("a duplicate ADR number fails, for every pull request and with none", () => {
  const files = [...BASE, "0002-other.md"];
  const expected = /ADR-0002 is used by 2 files: 0002-b\.md, 0002-other\.md/;
  assert.match(check({ files }).problems.join("\n"), expected);
  assert.match(problems({ number: 1 }, files).join("\n"), expected);
  assert.match(problems({ author: "dependabot[bot]" }, files).join("\n"), expected);
});

test("a file in docs/adr that is not NNNN-slug.md fails", () => {
  assert.match(check({ files: [...BASE, "93-short.md"] }).problems.join("\n"), /93-short\.md/);
});

test("a new ADR takes the next free number", () => {
  assert.deepEqual(problems({}, [...BASE, "0093-n.md"]), []);
  assert.deepEqual(problems({}, [...BASE, "0093-n.md", "0094-m.md"]), []);
  for (const name of ["0095-n.md", "0050-fills-a-gap.md"]) {
    assert.match(
      problems({}, [...BASE, name]).join("\n"),
      /is not the next free number \(0093\)/,
      name,
    );
  }
});

test("renaming a slug or renumbering a duplicate is not a new number out of turn", () => {
  assert.deepEqual(problems({}, ["0001-a.md", "0002-renamed.md", "0092-z.md"]), []);
  const twice = [...BASE, "0001-second.md"];
  assert.deepEqual(problems({}, [...BASE, "0093-second.md"], twice), []);
});

test("an old pull request and a bot are exempt from the title and reference rules", () => {
  const bad = { title: "Bump x", body: "ADR-9999" };
  assert.deepEqual(problems({ ...bad, number: LAST_EXEMPT_PR }), []);
  assert.deepEqual(problems({ ...bad, author: "dependabot[bot]", authorType: "Bot" }), []);
});

test("the factory's own agent app is not an exempt bot: its pull requests carry tickets", () => {
  const found = problems({ title: "Bump x", author: "t3-kc[bot]", authorType: "Bot" });
  assert.match(found.join("\n"), /title does not start/);
});

test("a promotion into another lane is not held to the title or next free number", () => {
  assert.deepEqual(problems({ title: "Promote", baseRef: "staging" }, [...BASE, "0099-n.md"]), []);
});

/** A throwaway repository with `docs/adr` on its first commit. */
function repo(files) {
  const root = mkdtempSync(join(tmpdir(), "keys-"));
  const git = (...args) =>
    execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", ...args], {
      cwd: root,
      stdio: "pipe",
    });
  mkdirSync(join(root, "docs", "adr"), { recursive: true });
  for (const name of files) writeFileSync(join(root, "docs", "adr", name), "x\n");
  git("init", "-q");
  git("add", "-A");
  git("commit", "-qm", "base");
  return root;
}

function runIn(root, env) {
  const lines = [];
  const code = run({ root, env, log: (line) => lines.push(line) });
  return { code, out: lines.join("\n") };
}

const prEnv = (over = {}) => ({
  PR_NUMBER: String(LAST_EXEMPT_PR + 1),
  PR_TITLE: "no key here",
  PR_BODY: "",
  PR_AUTHOR: "eskobar95",
  PR_AUTHOR_TYPE: "User",
  PR_BASE_REF: "development",
  ADR_BASE: "HEAD",
  ...over,
});

test("soft only warns, required fails, and another mode is refused", (t) => {
  const root = repo(["0001-a.md"]);
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const soft = runIn(root, prEnv({ KEY_CHECK_MODE: "soft", GITHUB_ACTIONS: "true" }));
  assert.equal(soft.code, 0);
  assert.match(soft.out, /^::warning title=Keys::.*title does not start/m);
  const required = runIn(root, prEnv({ KEY_CHECK_MODE: "required", GITHUB_ACTIONS: "true" }));
  assert.equal(required.code, 1);
  assert.match(required.out, /^::error title=Keys::/m);
  assert.equal(runIn(root, prEnv({ KEY_CHECK_MODE: "requried" })).code, 2);
  assert.equal(runIn(root, prEnv({ KEY_CHECK_MODE: "required", PR_TITLE: "ENG-65: x" })).code, 0);
});

test("the new-number rule reads the base from git", (t) => {
  const root = repo(["0001-a.md"]);
  t.after(() => rmSync(root, { recursive: true, force: true }));
  writeFileSync(join(root, "docs", "adr", "0005-new.md"), "x\n");
  const env = prEnv({ PR_TITLE: "ENG-65: x", KEY_CHECK_MODE: "required" });
  const found = runIn(root, env);
  assert.equal(found.code, 1);
  assert.match(found.out, /ADR-0005 is not the next free number \(0002\)/);
  assert.equal(runIn(root, { ...env, ADR_BASE: "no-such-ref" }).code, 2);
});

test("without a pull request only docs/adr is checked", (t) => {
  const root = repo(["0001-a.md", "0001-b.md"]);
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const found = runIn(root, { KEY_CHECK_MODE: "required", PR_TITLE: "no key here" });
  assert.equal(found.code, 1);
  assert.doesNotMatch(found.out, /title/);
});

/** A `gh api` that answers from fixtures and records what was written. */
function fakeGh({ pull = {}, files = [], comments = [] } = {}) {
  const writes = [];
  const lines = (list) => list.map((item) => JSON.stringify(item)).join("\n");
  const gh = (args) => {
    const path = args.find((arg) => arg.startsWith("repos/"));
    if (args.some((arg) => arg.startsWith("body="))) {
      writes.push({ path, body: args.at(-1).slice("body=".length) });
      return "{}";
    }
    if (/\/pulls\/\d+\/files/.test(path)) return lines(files);
    if (/\/pulls\/\d+$/.test(path)) {
      return JSON.stringify({
        number: LAST_EXEMPT_PR + 1,
        title: "no key here",
        body: null,
        user: { login: "eskobar95", type: "User" },
        base: { ref: "development" },
        ...pull,
      });
    }
    if (path.includes("/contents/docs/adr")) return JSON.stringify(BASE.map((name) => ({ name })));
    if (path.includes("/comments")) return lines(comments);
    throw new Error(`unexpected call: ${args.join(" ")}`);
  };
  return { gh, writes };
}

const commentOn = (fixtures) => {
  const { gh, writes } = fakeGh(fixtures);
  comment({ number: LAST_EXEMPT_PR + 1, repo: "o/r", gh, log: () => {} });
  return writes;
};

test("the comment is written once, and updated in place", () => {
  const first = commentOn({});
  assert.equal(first.length, 1);
  assert.equal(first[0].path, `repos/o/r/issues/${LAST_EXEMPT_PR + 1}/comments`);
  assert.ok(first[0].body.startsWith(MARKER));
  assert.match(first[0].body, /title does not start/);

  const mine = { id: 7, login: "github-actions[bot]", body: first[0].body };
  assert.deepEqual(commentOn({ comments: [mine] }), [], "the same text is not written again");

  const fixed = commentOn({ pull: { title: "ENG-65: x" }, comments: [mine] });
  assert.equal(fixed[0].path, "repos/o/r/issues/comments/7");
  assert.match(fixed[0].body, /nothing left/);
});

test("a clean pull request gets no comment, and a stranger's marker is not taken over", () => {
  assert.deepEqual(commentOn({ pull: { title: "ENG-65: x" } }), []);
  const forged = { id: 9, login: "someone", body: `${MARKER}\nhi` };
  assert.equal(
    commentOn({ comments: [forged] })[0].path.endsWith(`${LAST_EXEMPT_PR + 1}/comments`),
    true,
  );
});

test("an old pull request is not touched", () => {
  assert.deepEqual(commentOn({ pull: { number: LAST_EXEMPT_PR } }), []);
});

test("the comment reads the pull request's ADR files as added, removed and renamed", () => {
  const clean = commentOn({
    pull: { title: "ENG-65: ADR-0093" },
    files: [
      {
        filename: "docs/adr/0093-b.md",
        status: "renamed",
        previous_filename: "docs/adr/0002-b.md",
      },
    ],
  });
  assert.deepEqual(clean, []);
  const taken = commentOn({
    pull: { title: "ENG-65: x" },
    files: [{ filename: "docs/adr/0092-again.md", status: "added" }],
  });
  assert.match(taken[0].body, /ADR-0092 is used by 2 files/);
});

const workflow = (name) =>
  readFileSync(new URL(`../../.github/workflows/${name}`, import.meta.url), "utf8").replaceAll(
    "\r\n",
    "\n",
  );

test("the comment workflow runs the base branch's script and never the pull request's code", () => {
  const text = workflow("keys-comment.yml");
  assert.match(text, /^on:\n {2}pull_request_target:\n/m);
  assert.doesNotMatch(text, /^ {2}(pull_request|push|issue_comment):/m);
  assert.doesNotMatch(text, /github\.(head_ref|event\.pull_request\.head)/);
  assert.doesNotMatch(text, /^\s+ref:/m);
});

test("CI runs the check as its own job, and the switch is one line", () => {
  const text = workflow("ci.yml");
  assert.match(text, /^ {2}KEY_CHECK_MODE: (soft|required)$/m);
  assert.match(text, /^ {2}keys:\n/m);
  assert.match(text, /run: node scripts\/check-keys\.mjs$/m);
});
