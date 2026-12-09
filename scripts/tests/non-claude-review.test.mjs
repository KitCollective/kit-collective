import "./offline-github.mjs";
import assert from "node:assert/strict";
import { test } from "node:test";
import { changedSince, highRiskFiles, parseDiff, parseVerdict } from "../lib/review-risk.mjs";

test("verdict must be the single last line", () => {
  assert.equal(parseVerdict("ok\nVERDICT: APPROVE"), "approve");
  assert.equal(parseVerdict("VERDICT: CHANGES\n"), "changes");
  assert.equal(parseVerdict("VERDICT: APPROVE\nthanks"), "none");
  assert.equal(parseVerdict("VERDICT: APPROVE\nVERDICT: CHANGES"), "none");
  assert.equal(parseVerdict(""), "none");
});

test("high-risk paths", () => {
  assert.deepEqual(
    highRiskFiles(["apps/web/a.ts", ".github/workflows/ci.yml", "packages/db/migrations/0001.sql"]),
    [".github/workflows/ci.yml", "packages/db/migrations/0001.sql"],
  );
  assert.deepEqual(
    highRiskFiles(["apps/mobile/src/home.tsx", ".claude/settings.json", "AGENTS.md"]),
    [],
  );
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

test("a diff keeps each side's line numbers, and a hunk line is never read as a header", () => {
  const [file, quoted, renamed] = parseDiff(
    [
      "diff --git a/x.md b/x.md",
      "index 1..2 100644",
      "--- a/x.md",
      "+++ b/x.md",
      "@@ -4,2 +9,2 @@ heading",
      "--- a rule",
      "+++ a counter",
      " kept",
      "\\ No newline at end of file",
      'diff --git "a/\\303\\246.ts" "b/\\303\\246.ts"',
      "new file mode 100644",
      "--- /dev/null",
      '+++ "b/\\303\\246.ts"',
      "@@ -0,0 +1 @@",
      "+one",
      "diff --git a/old name b/new name",
      "similarity index 100%",
      "rename from old name",
      "rename to new name",
      "",
    ].join("\n"),
  );
  assert.deepEqual(file.lines, [
    { sign: "-", text: "-- a rule", line: 4 },
    { sign: "+", text: "++ a counter", line: 9 },
    { sign: " ", text: "kept", line: 10 },
  ]);
  assert.equal(quoted.path, "æ.ts");
  assert.deepEqual(quoted.lines, [{ sign: "+", text: "one", line: 1 }]);
  assert.deepEqual([renamed.oldPath, renamed.path, renamed.lines], ["old name", "new name", []]);
});

test("a window too big to compare exactly counts as changed, so it cannot run the job out of memory", () => {
  const diffOf = (count, edited) =>
    parseDiff(
      [
        "diff --git a/x.mjs b/x.mjs",
        "--- a/x.mjs",
        "+++ b/x.mjs",
        `@@ -0,0 +1,${count} @@`,
        ...Array.from(
          { length: count },
          (_, i) => `+${(i === 0 || i === count - 1) && edited ? "edited" : `line${i}`}`,
        ),
        "",
      ].join("\n"),
    );
  const changed = (count) => changedSince(diffOf(count, false), diffOf(count, true)).changed.size;
  assert.equal(changed(100), 2);
  assert.equal(changed(4100), 4100);
});
