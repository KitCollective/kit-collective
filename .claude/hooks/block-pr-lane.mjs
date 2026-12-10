// Factory ratchet (KIT-102): issue PRs must target development.
// gh pr create without --base used to inherit the repo default (was production).
import { commandOf, ere, grep } from "./lib/hook-text.mjs";
import { allowsPrivatePullRequest } from "./lib/private-pr-base.mjs";

const CREATE = ere(String.raw`gh[[:space:]]+pr[[:space:]]+create\b`);
const CREATE_ANY_SPELLING = ere(
  String.raw`gh(\.(exe|cmd|bat|com|ps1))?[[:space:]]+pr[[:space:]]+create`,
  "i",
);
const BASE_DEVELOPMENT = ere(String.raw`--base(=|[[:space:]]+)development([[:space:]]|$)`);
const BASE_STAGING = ere(String.raw`--base(=|[[:space:]]+)staging([[:space:]]|$)`);
const HEAD_DEVELOPMENT = ere(
  String.raw`--head(=|[[:space:]]+)(origin/)?development([[:space:]]|$)`,
);
const BASE_PRODUCTION = ere(String.raw`--base(=|[[:space:]]+)production([[:space:]]|$)`);
const HEAD_STAGING = ere(String.raw`--head(=|[[:space:]]+)(origin/)?staging([[:space:]]|$)`);

/**
 * repository-boundary/14: the text without quotes, backticks, backslashes, cmd carets, PowerShell
 * block comments and line breaks, so every spelling the runner's PowerShell rewrite turns into
 * `gh pr create` is judged as written too.
 */
const squashed = (command) =>
  command
    .replace(/[\r\n]/g, " ")
    .replace(/<#([^#]|#[^>])*#>/gsu, " ")
    .replace(/["'`^\\]/g, "");

/** @param {string} reading the hook payload @returns {string | null} the reason it denies */
export function judge(reading) {
  const command = commandOf(reading);
  if (
    command === "" ||
    (!grep(command, CREATE) && !grep(squashed(command), CREATE_ANY_SPELLING)) ||
    grep(command, BASE_DEVELOPMENT) ||
    (grep(command, BASE_STAGING) && grep(command, HEAD_DEVELOPMENT)) ||
    (grep(command, BASE_PRODUCTION) && grep(command, HEAD_STAGING)) ||
    // A private repository's main, only in the one form the module can read.
    allowsPrivatePullRequest(command)
  ) {
    return null;
  }
  return "BLOCKED: gh pr create requires --base development. Promotion is --base staging --head development or --base production --head staging only. A pull request into a private repository's main is allowed only as one single-line gh pr create --repo <repo from private.pullRequestRepos in factory.config.json> --base main command.";
}
