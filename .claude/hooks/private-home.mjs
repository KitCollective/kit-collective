#!/usr/bin/env node
// SessionStart (repo-boundary/01): brings the private repository's local folder up to date and
// says where it is. When it cannot (offline, no access, a local conflict) it says so; it never
// blocks the session: exit 0.
import { loadPrivateHome, sync } from "../../scripts/private-home.mjs";

// Another session writing holds the folder's lock; the hook waits this long, then says `busy`.
const HOOK_LOCK_WAIT_MS = 5_000;
const GIT_TIMEOUT_MS = 20_000;

let home;
let line;
try {
  home = loadPrivateHome();
  const head = sync(home, GIT_TIMEOUT_MS, HOOK_LOCK_WAIT_MS);
  line = `Private repository ${home.repo}: ${home.dir}, up to date at ${head}. Read and write it with \`node scripts/private-home.mjs\`.`;
} catch (error) {
  line = `Private repository at ${home?.dir ?? "an unknown folder"} is not up to date: ${error.message}. Work that does not need it can go on; run \`node scripts/private-home.mjs fetch\` to retry.`;
}
process.stdout.write(
  `${JSON.stringify({
    systemMessage: line,
    hookSpecificOutput: { hookEventName: "SessionStart", additionalContext: line },
  })}\n`,
);
process.exit(0);
