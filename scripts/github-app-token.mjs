#!/usr/bin/env node
/**
 * Prints a one-hour GitHub App installation token for the agent app, for `GH_TOKEN`:
 *
 *   export GH_TOKEN="$(node scripts/github-app-token.mjs)"
 *
 * Env (names only; the key file is created by Nicklas and never lives in git or chat):
 *   KC_APP_ID, KC_APP_INSTALLATION_ID, KC_APP_PRIVATE_KEY_FILE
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

async function main() {
  const { KC_APP_ID, KC_APP_INSTALLATION_ID, KC_APP_PRIVATE_KEY_FILE } = process.env;
  if (!KC_APP_ID || !KC_APP_INSTALLATION_ID || !KC_APP_PRIVATE_KEY_FILE) {
    console.error("set KC_APP_ID, KC_APP_INSTALLATION_ID and KC_APP_PRIVATE_KEY_FILE");
    process.exit(2);
  }
  const jwt = appJwt(KC_APP_ID, readFileSync(KC_APP_PRIVATE_KEY_FILE, "utf8"));
  const res = await fetch(
    `https://api.github.com/app/installations/${KC_APP_INSTALLATION_ID}/access_tokens`,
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
