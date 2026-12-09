import "./offline-github.mjs";
import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { parseAnswer, REVIEWERS } from "../lib/review-risk.mjs";
import { ask } from "../non-claude-review.mjs";

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

/** Answers every request with `choice`, and returns the request bodies sent. */
function answerWith(choice) {
  const sent = [];
  globalThis.fetch = async (_url, init) => {
    sent.push(JSON.parse(init.body));
    return { ok: true, status: 200, json: async () => ({ choices: [choice] }) };
  };
  return sent;
}

const askModel = () => ask("m", "text", (answer) => parseAnswer(answer), { sleep: async () => {} });

// Both reviewers spend more than 25,000 tokens thinking before they write on a small diff.
test("the answer limit leaves room for the model's thinking", async () => {
  const sent = answerWith({ finish_reason: "stop", message: { content: "VERDICT: APPROVE" } });
  assert.equal((await askModel()).answer, "VERDICT: APPROVE");
  assert.ok(sent[0].max_tokens >= 64_000, `max_tokens is ${sent[0].max_tokens}`);
});

test("an empty answer is no answer, and every one of the three calls says why", async () => {
  for (const content of ["", "  \n", null, undefined]) {
    const sent = answerWith({ finish_reason: "stop", message: { content } });
    const { parsed, failures } = await askModel();
    assert.equal(parsed, undefined);
    assert.equal(sent.length, 3);
    assert.equal(failures.length, 3);
    assert.match(failures[0], /^m call 1: empty answer \(finish_reason: stop, .*\)$/);
  }
});

// Nicklas allows these two reviewer models only, DeepSeek by its dated id.
test("the reviewers are GLM and the dated DeepSeek", () => {
  assert.deepEqual(REVIEWERS, ["z-ai/glm-5.3-flash", "deepseek/deepseek-v4.1-flash-1017"]);
});

test("every request has a time limit, and a timeout is reported in words", async () => {
  let signal;
  globalThis.fetch = async (_url, init) => {
    signal = init.signal;
    throw new DOMException("The operation was aborted due to timeout", "TimeoutError");
  };
  const { failures } = await askModel();
  assert.equal(failures[2], "m call 3: no answer within 10 minutes");
  assert.ok(signal instanceof AbortSignal);
});
