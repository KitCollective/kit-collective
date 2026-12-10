import "./offline-github.mjs";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(new URL("../github-app-token.mjs", import.meta.url));

/** Runs the script with exactly the given environment (no network is reached: it stops first). */
function run(env) {
  return spawnSync(process.execPath, [script], {
    env: { PATH: process.env.PATH, ...env },
    encoding: "utf8",
  });
}

test("the app settings are read from the T3KC_ names", async () => {
  const { appEnv } = await import("../github-app-token.mjs");
  assert.deepEqual(
    appEnv({
      T3KC_APP_ID: "1",
      T3KC_INSTALLATION_ID: "2",
      T3KC_PRIVATE_KEY_PATH: "/k.pem",
    }),
    { appId: "1", installationId: "2", keyPath: "/k.pem" },
  );
});

test("the old KC_APP_ names are no longer read", async () => {
  const { appEnv } = await import("../github-app-token.mjs");
  assert.equal(
    appEnv({
      KC_APP_ID: "1",
      KC_APP_INSTALLATION_ID: "2",
      KC_APP_PRIVATE_KEY_FILE: "/k.pem",
    }),
    null,
  );
});

test("one missing name is a missing configuration", async () => {
  const { appEnv } = await import("../github-app-token.mjs");
  assert.equal(appEnv({ T3KC_APP_ID: "1", T3KC_INSTALLATION_ID: "2" }), null);
});

test("without the settings the script exits 2 and names the three variables, never a value", () => {
  const r = run({ KC_APP_ID: "old-value-9" });
  assert.equal(r.status, 2);
  for (const name of ["T3KC_APP_ID", "T3KC_INSTALLATION_ID", "T3KC_PRIVATE_KEY_PATH"]) {
    assert.match(r.stderr, new RegExp(name));
  }
  assert.doesNotMatch(r.stderr, /old-value-9/);
});

test("a token covers only the public repository unless the machine names more", async () => {
  const { tokenRepositories } = await import("../github-app-token.mjs");
  assert.deepEqual(tokenRepositories({}), ["kit-collective"]);
  assert.deepEqual(tokenRepositories({ T3KC_REPOSITORIES: "" }), ["kit-collective"]);
});

test("the Mac hub names the private repository next to the public one", async () => {
  const { tokenRepositories } = await import("../github-app-token.mjs");
  assert.deepEqual(
    tokenRepositories({ T3KC_REPOSITORIES: "kit-collective, kit-collective-private" }),
    ["kit-collective", "kit-collective-private"],
  );
});

test("a repository name must be a bare name: no owner, no wildcard, no empty entry", async () => {
  const { tokenRepositories } = await import("../github-app-token.mjs");
  for (const bad of ["KitCollective/kit-collective", "*", "kit-collective,,x", "a b", "../x"]) {
    assert.equal(tokenRepositories({ T3KC_REPOSITORIES: bad }), null, bad);
  }
});

test("the token request carries the repositories field", async () => {
  const { tokenRequestBody } = await import("../github-app-token.mjs");
  assert.equal(
    JSON.stringify(tokenRequestBody(["kit-collective"])),
    '{"repositories":["kit-collective"]}',
  );
});

test("a bad T3KC_REPOSITORIES exits 2 before any request, and the message names the variable only", () => {
  const r = run({
    T3KC_APP_ID: "1",
    T3KC_INSTALLATION_ID: "2",
    T3KC_PRIVATE_KEY_PATH: "/does/not/exist.pem",
    T3KC_REPOSITORIES: "Owner/secret-repo-name",
  });
  assert.equal(r.status, 2);
  assert.match(r.stderr, /T3KC_REPOSITORIES/);
  assert.doesNotMatch(r.stderr, /secret-repo-name/);
});
