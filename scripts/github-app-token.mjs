#!/usr/bin/env node
/**
 * Prints a one-hour GitHub App installation token for the agent app, for `GH_TOKEN`:
 *
 *   export GH_TOKEN="$(node scripts/github-app-token.mjs)"
 *
 * Env (names only; the key file is created by Nicklas and never lives in git or chat):
 *   T3KC_APP_ID, T3KC_INSTALLATION_ID, T3KC_PRIVATE_KEY_PATH
 * Everything the agent does with that token shows up as the app's bot account.
 */
import { createSign } from "node:crypto";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const b64 = (v) => Buffer.from(typeof v === "string" ? v : JSON.stringify(v)).toString("base64url");

/** @param {string} appId @param {string} pem @param {number} [now] seconds */
export function appJwt(appId, pem, now = Math.floor(Date.now() / 1000)) {
  const head = b64({ alg: "RS256", typ: "JWT" });
  const body = b64({ iat: now - 60, exp: now + 540, iss: appId });
  const sig = createSign("RSA-SHA256").update(`${head}.${body}`).sign(pem, "base64url");
  return `${head}.${body}.${sig}`;
}

/**
 * The app settings from the environment, or null when one is missing. Only the T3KC_ names are read.
 * @param {Record<string, string | undefined>} env
 */
export function appEnv(env) {
  const { T3KC_APP_ID, T3KC_INSTALLATION_ID, T3KC_PRIVATE_KEY_PATH } = env;
  if (!T3KC_APP_ID || !T3KC_INSTALLATION_ID || !T3KC_PRIVATE_KEY_PATH) return null;
  return { appId: T3KC_APP_ID, installationId: T3KC_INSTALLATION_ID, keyPath: T3KC_PRIVATE_KEY_PATH };
}

async function main() {
  const cfg = appEnv(process.env);
  if (!cfg) {
    console.error("set T3KC_APP_ID, T3KC_INSTALLATION_ID and T3KC_PRIVATE_KEY_PATH");
    process.exit(2);
  }
  const jwt = appJwt(cfg.appId, readFileSync(cfg.keyPath, "utf8"));
  const res = await fetch(
    `https://api.github.com/app/installations/${cfg.installationId}/access_tokens`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${jwt}`,
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
      },
    },
  );
  if (!res.ok) {
    console.error(`github-app-token: HTTP ${res.status}`);
    process.exit(1);
  }
  process.stdout.write(`${(await res.json()).token}\n`);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await main();
