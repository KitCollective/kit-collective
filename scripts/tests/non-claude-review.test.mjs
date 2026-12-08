import "./offline-github.mjs";
import assert from "node:assert/strict";
import { test } from "node:test";
import { decide, highRiskFiles, parseVerdict } from "../lib/review-risk.mjs";

test("verdict must be the single last line", () => {
  assert.equal(parseVerdict("ok\nVERDICT: APPROVE"), "approve");
  assert.equal(parseVerdict("VERDICT: CHANGES\n"), "changes");
  assert.equal(parseVerdict("VERDICT: APPROVE\nthanks"), "none");
  assert.equal(parseVerdict("VERDICT: APPROVE\nVERDICT: CHANGES"), "none");
  assert.equal(parseVerdict(""), "none");
});

test("high-risk paths", () => {
  assert.deepEqual(
    highRiskFiles(["apps/web/a.ts", ".github/workflows/ci.yml", ".claude/settings.json"]),
    [".github/workflows/ci.yml", ".claude/settings.json"],
  );
  assert.deepEqual(highRiskFiles(["apps/mobile/src/home.tsx"]), []);
});

test("normal PR needs one approval, high risk needs both, any CHANGES blocks", () => {
  const a = { model: "m1", verdict: "approve" };
  const n = { model: "m2", verdict: "none" };
  const c = { model: "m2", verdict: "changes" };
  assert.equal(decide([a], false).conclusion, "success");
  assert.equal(decide([a], true).conclusion, "failure");
  assert.equal(decide([a, { ...a, model: "m2" }], true).conclusion, "success");
  assert.equal(decide([a, c], false).conclusion, "failure");
  assert.equal(decide([n], false).conclusion, "failure");
});

test("app JWT has three parts and the app id as issuer", async () => {
  const { generateKeyPairSync } = await import("node:crypto");
  const { appJwt } = await import("../github-app-token.mjs");
  const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const jwt = appJwt("123", privateKey.export({ type: "pkcs8", format: "pem" }), 1_000_000);
  const [, body] = jwt.split(".");
  assert.equal(jwt.split(".").length, 3);
  assert.equal(JSON.parse(Buffer.from(body, "base64url")).iss, "123");
});

test("an empty answer is asked again with thinking off, then reported with detail", async () => {
  const { ask } = await import("../non-claude-review.mjs");
  const bodies = [];
  const answers = [
    { choices: [{ message: { content: "" }, finish_reason: "stop" }], provider: "P1", usage: {} },
    { choices: [{ message: { content: "fine\nVERDICT: APPROVE" } }] },
  ];
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (_url, init) => {
    bodies.push(JSON.parse(init.body));
    return { ok: true, json: async () => answers[bodies.length - 1] };
  };
  try {
    assert.match(await ask("m", "x"), /VERDICT: APPROVE/);
    assert.equal(bodies[0].reasoning, undefined);
    assert.deepEqual(bodies[1].reasoning, { enabled: false });
    bodies.length = 0;
    answers[1] = { choices: [{ message: { content: "" }, finish_reason: "stop" }], provider: "P2" };
    await assert.rejects(ask("m", "x"), /empty answer twice.*provider: P1.*retry.*provider: P2/);
  } finally {
    globalThis.fetch = realFetch;
  }
});
