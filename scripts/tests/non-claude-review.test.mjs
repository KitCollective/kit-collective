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
