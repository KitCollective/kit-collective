import assert from "node:assert/strict";
import test from "node:test";
import {
  VISION_EVAL_CLASSES,
  VISION_IMPROVE_KIND_OUTCOME,
  VISION_IMPROVE_KINDS,
  VISION_MISS_CLASSES,
  VISION_OUTCOME_WORDS,
} from "../dist/index.js";

test("every Vision eval class has its outcome word, and no other key has one", () => {
  assert.deepEqual(Object.keys(VISION_OUTCOME_WORDS).sort(), [...VISION_EVAL_CLASSES].sort());
  for (const evalClass of VISION_EVAL_CLASSES) {
    assert.ok(VISION_OUTCOME_WORDS[evalClass]?.trim(), `${evalClass} has no outcome word`);
  }
});

test("the outcome words are the five Staff reads (ticket 48)", () => {
  assert.deepEqual(VISION_OUTCOME_WORDS, {
    accepted: "Accepted",
    alias: "Unknown name",
    coverage: "Not in catalog",
    model: "Wrong guess",
    transport: "No suggestion",
  });
});

test("a miss is every outcome but Accepted", () => {
  assert.deepEqual([...VISION_MISS_CLASSES], ["alias", "coverage", "model", "transport"]);
});

test("each proposal kind fixes the miss that proposes it", () => {
  assert.deepEqual(
    Object.keys(VISION_IMPROVE_KIND_OUTCOME).sort(),
    [...VISION_IMPROVE_KINDS].sort(),
  );
  assert.deepEqual(VISION_IMPROVE_KIND_OUTCOME, {
    alias: "alias",
    seed: "coverage",
    prompt: "model",
  });
});
