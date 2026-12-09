// Factory ratchet (KIT-125): deny git add/commit of packages/db/migrations/NNNN_*.sql
// when origin/development already has a different file with that prefix.
// Also scans the worktree when the command only names the migrations directory.
import { commandOf, ere, grep, grepOnly, run } from "./lib/hook-text.mjs";

const ADD_OR_COMMIT = ere(String.raw`git[[:space:]]+(add|commit)\b`);
const MIGRATIONS = ere(String.raw`packages/db/migrations`);
const NAMED = ere(String.raw`packages/db/migrations/[0-9]{4}_[^[:space:]]+\.sql`, "g");
const MIGRATION_RE = /^packages\/db\/migrations\/([0-9]{4})_.+\.sql$/su;

// Both git lists are read NUL-separated (-z): without it git quotes a non-ASCII name
// ("9999_\303\246ble.sql") and it never matches.
const nulList = (stdout) => stdout.split("\0").slice(0, -1);

/**
 * @param {string} reading the hook payload
 * @param {{ root: string }} context
 * @returns {Promise<string | null>} the reason it denies
 */
export async function judge(reading, { root }) {
  const command = commandOf(reading);
  if (command === "" || !grep(command, ADD_OR_COMMIT) || !grep(command, MIGRATIONS)) {
    return null;
  }
  const git = (...args) => run("git", args, { cwd: root });
  if ((await git("rev-parse", "--verify", "origin/development")).status !== 0) {
    return null;
  }
  let candidates = grepOnly(command, NAMED);
  if (candidates.length === 0) {
    const files = await git(
      "ls-files",
      "-z",
      "-co",
      "--exclude-standard",
      "--",
      "packages/db/migrations",
    );
    candidates = nulList(files.stdout).filter((file) => MIGRATION_RE.test(file));
  }
  if (candidates.length === 0) {
    return null;
  }
  const lane = nulList(
    (
      await git(
        "ls-tree",
        "-r",
        "-z",
        "--name-only",
        "origin/development",
        "--",
        "packages/db/migrations",
      )
    ).stdout,
  );
  for (const added of candidates) {
    const prefix = MIGRATION_RE.exec(added)?.[1];
    if (prefix === undefined) {
      continue;
    }
    // Only the first lane file with this prefix counts, as before.
    const first = lane.find((file) => file.startsWith(`packages/db/migrations/${prefix}_`));
    if (first !== undefined && first !== added) {
      return `BLOCKED: migration prefix ${prefix} already exists on origin/development (${first}). Take the next prefix from git ls-tree origin/development -- packages/db/migrations, update _journal.json, and commit.`;
    }
  }
  return null;
}
