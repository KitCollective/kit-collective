// Factory ratchet: deny git add/commit that introduces Danish *identifier* names.
// UI copy is not this gate.
import { findDanishCodeIdentifiers } from "./lib/danish-code-identifiers.mjs";
import { commandOf, ere, grep, run, shellValue } from "./lib/hook-text.mjs";

const ADD_OR_COMMIT = ere(String.raw`git[[:space:]]+(add|commit)\b`);

/**
 * @param {string} reading the hook payload
 * @param {{ root: string }} context
 * @returns {Promise<string | null>} the reason it denies
 */
export async function judge(reading, { root }) {
  const command = commandOf(reading);
  if (command === "" || !grep(command, ADD_OR_COMMIT)) {
    return null;
  }
  const top = shellValue(
    (await run("git", ["rev-parse", "--show-toplevel"], { cwd: root })).stdout,
  );
  if (top === "") {
    return null;
  }
  const diff = await run(
    "git",
    ["-C", top, "diff", "HEAD", "--", "*.ts", "*.tsx", "*.js", "*.mjs", "*.cts", "*.mts"],
    { cwd: root },
  );
  const hits = findDanishCodeIdentifiers(shellValue(diff.stdout));
  if (hits.length === 0) {
    return null;
  }
  const names = [...new Set(hits.map((hit) => hit.name))].join(", ");
  return `BLOCKED: Danish code identifiers (${names}). Use English for function/const/class/type names. UI copy may stay Danish. See .cursor/rules/code-english.mdc.`;
}
