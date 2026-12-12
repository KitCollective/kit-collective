// Nicklas's `merge <n>` after the third round: the one word that takes a pull request past the limit.
import "./offline-github.mjs";
import assert from "node:assert/strict";
import { test } from "node:test";
import { APPROVER_APP_ID, APPROVER_GITHUB_ID } from "../lib/review-risk.mjs";
import { diffOf, finding, NUMBER, reply, world } from "./fixtures/review-gate/world.mjs";

const GUARD = "scripts/guard.mjs";
const guard = (lines, at = 1) => diffOf({ [GUARD]: { at, lines } });
const FIRST = [" export function allowed(command) {", "+  return true;", "-  return false;", " }"];
const changes = (...findings) => reply({ verdict: "CHANGES", findings });

const BODY_WITH_CLAIM = `Why.

## Decided by Nicklas

- Decision: The path list is the rule.
  Quote: "ja, behold listen og kør en femte runde"
  Time: 2026-12-09 02:14 UTC
  Link: https://example.com/chat/1

## Proof

Green.
`;

/** A comment on the pull request, as GitHub lists it. */
const comment = (at, overrides = {}) => ({
  body: `merge ${NUMBER}`,
  user: { login: "eskobar95", id: APPROVER_GITHUB_ID, type: "User" },
  performed_via_github_app: null,
  created_at: at,
  updated_at: at,
  ...overrides,
});

/** A pull request whose comments and reviews a test can add to. */
function github(options = {}) {
  const store = { comments: [], reviews: [] };
  const lines = (list) => list.map((c) => JSON.stringify(c)).join("\n");
  const more = (rest) => {
    if (rest.startsWith(`issues/${NUMBER}/comments`)) return lines(store.comments);
    if (rest.startsWith(`pulls/${NUMBER}/reviews`)) return lines(store.reviews);
    return undefined;
  };
  const hub = world({ diff: guard(FIRST), more, ...options });
  /** Half a second after the newest check run, so after the head's verdict. */
  const justAfter = () => new Date(Date.parse(hub.checks.at(-1).completed_at) + 500).toISOString();
  return { ...hub, store, justAfter };
}

/** Three red rounds, one head each: the review has ended and the head waits for Nicklas. */
async function atTheLimit(options) {
  const it = github(options);
  await it.run(changes(finding()));
  for (const round of [2, 3]) {
    it.push(guard([...FIRST, `+// try ${round}`]));
    await it.run(reply({ open: ["R1-1"] }));
  }
  assert.match(it.checks.at(-1).output.summary, /round 3 of 3/);
  return it;
}

test("his merge comment after the limit turns the check green for that head", async () => {
  const it = await atTheLimit();
  it.store.comments.push(comment(it.justAfter()));
  const result = it.lift();
  assert.equal(result.conclusion, "success", result.summary);
  assert.match(result.summary, new RegExp(`merge ${NUMBER}`));
  assert.match(
    result.text,
    /R1-1.*the guard lets everything through/,
    "the open finding stays listed",
  );
  assert.equal(it.queue(), true, "the queue accepts the head with his word");
});

test("without his word the head stays at the limit and nothing is written", async () => {
  const it = await atTheLimit();
  const result = it.lift();
  assert.equal(result.conclusion, null);
  assert.equal(result.written, 0);
  assert.equal(it.checks.at(-1).conclusion, "failure", "the third red round is still the verdict");
  assert.equal(it.queue(), false);
});

for (const [name, make] of [
  ["a comment from someone else", (at) => comment(at, { user: { id: 1, type: "User" } })],
  [
    "a comment posted through an app",
    (at) => comment(at, { performed_via_github_app: { slug: "x" } }),
  ],
  ["an edited comment", (at) => comment(at, { updated_at: "2099-01-01T00:00:00.000Z" })],
  ["a comment for another pull request", (at) => comment(at, { body: `merge ${NUMBER + 1}` })],
  [
    "a comment that says more than the word",
    (at) => comment(at, { body: `merge ${NUMBER} please` }),
  ],
  ["a bare merge", (at) => comment(at, { body: "merge" })],
]) {
  test(`${name} does not lift the limit`, async () => {
    const it = await atTheLimit();
    it.store.comments.push(make(it.justAfter()));
    assert.equal(it.lift().conclusion, null);
    assert.equal(it.queue(), false);
  });
}

test("his comment on an earlier head does not cover a head pushed after it", async () => {
  const it = await atTheLimit();
  it.store.comments.push(comment(it.justAfter()));
  it.push(guard([...FIRST, "+// a push after he said merge"]));
  const result = await it.run();
  assert.equal(result.conclusion, "action_required", "the new head waits for his word again");
  assert.match(
    result.summary,
    /^Round limit reached/,
    "the limit says so, it is not a script failure",
  );
  assert.equal(it.lift().conclusion, null);
  assert.equal(it.queue(), false);
});

test("a comment written before the head's own verdict is not about that head", async () => {
  const it = await atTheLimit();
  const early = it.justAfter();
  it.push(guard([...FIRST, "+// pushed after the comment"]));
  await it.run();
  it.store.comments.push(comment(early));
  assert.equal(it.lift().conclusion, null);
});

test("a review that is not yet at the limit is not lifted by the word", async () => {
  const it = github();
  await it.run(changes(finding()));
  it.store.comments.push(comment(it.justAfter()));
  assert.equal(it.lift().conclusion, null, "round 1 of 3 still has its rounds to run");
  assert.equal(it.checks.at(-1).conclusion, "failure");
});

test("a green review has nothing to lift", async () => {
  const it = github();
  await it.run(reply());
  it.store.comments.push(comment(it.justAfter()));
  assert.equal(it.lift().conclusion, null);
});

test("his Approve review on the head, after the verdict, lifts it when the word is looked at again", async () => {
  const it = await atTheLimit();
  it.store.reviews.push({
    user: { id: APPROVER_GITHUB_ID, type: "User" },
    state: "APPROVED",
    commit_id: it.head(),
    submitted_at: it.justAfter(),
  });
  assert.equal(it.lift().conclusion, "success");
});

test("an Approve on an older head does not lift the new one", async () => {
  const it = await atTheLimit();
  const older = it.head();
  it.store.reviews.push({
    user: { id: APPROVER_GITHUB_ID, type: "User" },
    state: "APPROVED",
    commit_id: older,
    submitted_at: it.justAfter(),
  });
  it.push(guard([...FIRST, "+// newer"]));
  await it.run();
  assert.equal(it.lift().conclusion, null);
});

test("a review run on the same head again keeps it green, no model is asked", async () => {
  const it = await atTheLimit();
  it.store.comments.push(comment(it.justAfter()));
  it.lift();
  const again = await it.run();
  assert.equal(again.conclusion, "success", again.summary);
  assert.deepEqual(again.models, []);
  assert.equal(it.queue(), true);
});

test("without his word a run at the limit still ends in action_required and asks no model", async () => {
  const it = await atTheLimit();
  const again = await it.run();
  assert.equal(again.conclusion, "action_required");
  assert.match(again.summary, /^Round limit reached.*merge \d+/);
  assert.deepEqual(again.models, []);
});

test("a pull request that also adds a decided item still needs his word after the lift, and it counts", async () => {
  const it = await atTheLimit({ body: BODY_WITH_CLAIM });
  it.store.comments.push(comment(it.justAfter()));
  assert.equal(it.lift().conclusion, "success");
  assert.equal(
    it.queue(),
    true,
    "his word came before the lifted check but after the head's own verdict",
  );
});

test("an approval record does not lift the limit unless it comes from the configured app", async () => {
  const it = await atTheLimit();
  const at = it.justAfter();
  const head = it.checks.at(-1).head_sha;
  it.store.comments.push(
    comment(at, {
      body: `<!-- kc-approval pr=${NUMBER} head=${head} source=slack -->`,
      user: { id: 99, type: "Bot" },
      performed_via_github_app: { id: 4242 },
    }),
  );
  assert.equal(it.lift().conclusion, null);
  assert.equal(it.queue(), false);
});

test("a record from the configured approver app on this head lifts the limit", async () => {
  const it = await atTheLimit();
  const at = it.justAfter();
  const head = it.checks.at(-1).head_sha;
  it.store.comments.push(
    comment(at, {
      body: `<!-- kc-approval pr=${NUMBER} head=${head} source=slack -->`,
      user: { id: 99, type: "Bot" },
      performed_via_github_app: { id: APPROVER_APP_ID },
    }),
  );
  assert.equal(it.lift().conclusion, "success");
  assert.equal(it.queue(), true);
});
