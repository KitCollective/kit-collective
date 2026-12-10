// Factory ratchet (KIT-34): deny git commits that hand-type dev-Postgres squad/club proof
// counts without referencing the committed verify script output path.
import { commandOf, ere, grep } from "./lib/hook-text.mjs";

// Only git commit messages on seed-proof branches/issues are gated.
const COMMIT = ere(String.raw`git[[:space:]]+commit`);
const SEED_PROOF = ere(
  String.raw`KIT-34|seed.*proof|verify-dev-catalog|squad.?rows|/14 clubs`,
  "i",
);
// A commit that references the verify script or its artifact output.
const VERIFIED = ere(String.raw`verify-dev-catalog|kit-34-verify-output\.json`);
// Hand-typed numeric proof.
const COUNTS = ere(
  String.raw`[0-9]{2,3}[[:space:]]*(squad[[:space:]]*)?rows|[0-9]{1,2}/14 clubs|fetched:[[:space:]]*0,[[:space:]]*skipped:[[:space:]]*14|[0-9]{3}[[:space:]]*/[[:space:]]*1[34][[:space:]]*clubs`,
);

/** @param {string} reading the hook payload @returns {string | null} the reason it denies */
export function judge(reading) {
  const command = commandOf(reading);
  if (
    command === "" ||
    !grep(command, COMMIT) ||
    !grep(command, SEED_PROOF) ||
    grep(command, VERIFIED) ||
    !grep(command, COUNTS)
  ) {
    return null;
  }
  return "BLOCKED: do not hand-type dev-Postgres squad/club counts in git commit messages. Run seed/mcp/scripts/verify-dev-catalog.mjs and commit referencing kit-34-verify-output.json or verify-dev-catalog instead.";
}
