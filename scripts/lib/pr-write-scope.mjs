import { changedFilesArgs } from "./git-files.mjs";

/**
 * Pure helpers for the PR write-scope ratchet (KIT-39).
 * Imported by scripts/check-pr-write-scope.mjs and its unit tests.
 */

/** Documented ratchet-exception prefixes (hooks, rules). */
export const RATCHET_EXCEPTION_PREFIXES = [".claude/hooks/", ".cursor/rules/"];

/**
 * Code beside the ratchets in `.claude/hooks/` that is not a ratchet: it lived there before the
 * ratchets moved in, or runs them. A change to it must be inside write-scope.
 */
export const NOT_RATCHETS = new Set([
  ".claude/hooks/agent-links.mjs",
  ".claude/hooks/auto-land-allow.mjs",
  ".claude/hooks/holdout-guard.mjs",
  ".claude/hooks/ratchets.mjs",
  ".claude/hooks/shell-command.mjs",
]);

/** Exact paths exempt per docs/agents/write-scope.md. */
export const RATCHET_EXCEPTION_EXACT = ["docs/agents/error-ratcheting.md"];

/**
 * Scripts that implement committed ratchets (see docs/agents/error-ratcheting.md).
 * Add a path when a new ratchet lands — do not use directory-wide script prefixes.
 */
export const RATCHET_SCRIPT_PATHS = new Set([
  "scripts/check-admin-design-tokens.mjs",
  "scripts/check-admin-stamdata-navigation.mjs",
  "scripts/check-factory-ci-tests.mjs",
  "scripts/check-seed-workspace-graph.mjs",
  "scripts/run-ratchets.mjs",
  "scripts/select-checks.mjs",
  "scripts/device-flows-plan.mjs",
  "scripts/lib/mobile-screens.mjs",
  "scripts/tests/select-checks.test.mjs",
  "scripts/check-import-boundaries.mjs",
  "scripts/tests/check-import-boundaries.test.mjs",
  "scripts/tests/check-image-workspace.test.mjs",
  "scripts/check-migration-prefixes.mjs",
  "scripts/lib/migration-prefix.mjs",
  "scripts/tests/check-migration-prefixes.test.mjs",
  "scripts/check-mobile-add-confirm-redirect.mjs",
  "scripts/check-mobile-add-form-wiring.mjs",
  "scripts/check-mobile-add-upload-files.mjs",
  "scripts/check-mobile-collection-ui-evidence.mjs",
  "scripts/check-mobile-drag-reorder.mjs",
  "scripts/check-mobile-design-tokens.mjs",
  "scripts/check-mobile-fixed-height.mjs",
  "scripts/mobile-fixed-height-baseline.json",
  "scripts/check-mobile-profile-settings-hub.mjs",
  "scripts/check-mobile-tab-bar.mjs",
  "scripts/check-mobile-peer-stub-typography.mjs",
  "scripts/check-mobile-paywall-iap.mjs",
  "scripts/check-pr-write-scope.mjs",
  "scripts/check-seed-fkapi-test-isolation.mjs",
  "scripts/check-seed-fkapi-test-database-isolation.mjs",
  "scripts/tests/check-seed-fkapi-test-isolation.test.mjs",
  "scripts/check-seed-apify-test-database-isolation.mjs",
  "scripts/check-kit-db-test-database-isolation.mjs",
  "scripts/check-seed-development-proof-scripts.mjs",
  "scripts/check-seed-mcp-stdio-catalog-owner.mjs",
  "scripts/check-seed-scope-isolation-test.mjs",
  "scripts/tests/check-seed-mcp-stdio-catalog-owner.test.mjs",
  "scripts/check-vision-log-save-action.mjs",
  "scripts/check-workflow-api-boot-env.mjs",
  "scripts/check-workflow-secrets.mjs",
  "scripts/lib/pr-write-scope.mjs",
  "scripts/lint-workflows.sh",
  "scripts/tests/check-mobile-tab-bar.test.mjs",
  "scripts/tests/check-mobile-peer-stub-typography.test.mjs",
  "scripts/tests/check-mobile-add-confirm-redirect.test.mjs",
  "scripts/tests/check-mobile-add-form-wiring.test.mjs",
  "scripts/tests/check-mobile-add-upload-files.test.mjs",
  "scripts/tests/check-mobile-collection-ui-evidence.test.mjs",
  "scripts/tests/check-mobile-drag-reorder.test.mjs",
  "scripts/tests/check-mobile-design-tokens.test.mjs",
  "scripts/tests/check-mobile-fixed-height.test.mjs",
  "scripts/tests/check-mobile-profile-settings-hub.test.mjs",
  "scripts/tests/check-mobile-paywall-iap.test.mjs",
  "scripts/tests/check-pr-write-scope.test.mjs",
  "scripts/tests/check-factory-ci-tests.test.mjs",
  "scripts/check-code-english.mjs",
  "scripts/check-doc-references.mjs",
  "scripts/lib/doc-references.mjs",
  "scripts/tests/check-code-english.test.mjs",
  "scripts/tests/check-doc-references.test.mjs",
  "scripts/review-matrix.mjs",
  "scripts/lib/review-matrix.mjs",
  "scripts/tests/review-matrix.test.mjs",
  "scripts/classify-fix-diff.mjs",
  "scripts/lib/fix-diff.mjs",
  "scripts/tests/fix-diff.test.mjs",
  "scripts/wait-for-checks.mjs",
  "scripts/lib/pr-checks.mjs",
  "scripts/tests/pr-checks.test.mjs",
]);

/**
 * Git args for listing the files a feature branch changed, as GitHub shows them on the PR.
 * Three-dot `...` diffs from the merge base, so changes that reached the lane after the
 * branch left it (or after it last merged the lane) are not counted as the branch's own.
 * The two-dot range used before compared the two tips: every PR that was behind the lane
 * failed the scope check on files it never touched (KIT-283 and KIT-295, 2026-10-13/14).
 * KIT-117 had chosen two dots after a three-dot list of 84 files for a 22-file PR; a list
 * like that needs a stale `origin/development`, which inflates both ranges, so fetch first.
 */
export function changedFilesDiffArgs(baseRef = "origin/development") {
  return changedFilesArgs(`${baseRef}...HEAD`);
}

export function matchesGlob(filePath, glob) {
  const regexSource = `^${glob
    .replace(/[.+^${}()|[\]\\]/g, "\\$&")
    .replace(/\*\*/g, "\0")
    .replace(/\*/g, "[^/]*")
    .replace(/\0/g, ".*")}$`;
  // "s" so `**` also spans a newline inside a file name
  return new RegExp(regexSource, "s").test(filePath);
}

export function isRatchetException(filePath) {
  if (NOT_RATCHETS.has(filePath)) {
    return false;
  }
  if (RATCHET_EXCEPTION_PREFIXES.some((prefix) => filePath.startsWith(prefix))) {
    return true;
  }
  if (RATCHET_EXCEPTION_EXACT.includes(filePath)) {
    return true;
  }
  if (filePath.startsWith(".github/workflows/")) {
    return true;
  }
  return RATCHET_SCRIPT_PATHS.has(filePath);
}

/** Write-scope is optional; only enforce when the PR declares globs. */
export function shouldEnforceWriteScope(globs) {
  return Array.isArray(globs) && globs.length > 0;
}

/**
 * Linear (and other markdown editors) escape glob characters on save: `scripts/tests/**` comes
 * back as `scripts/tests/\*\*`. A backslash before a markdown punctuation character is removed.
 */
export function unescapeMarkdown(text) {
  return text.replace(/\\([\\`*_{}[\]()<>#+\-.!~|])/g, "$1");
}

/**
 * Globs of the `write-scope:` line. Each glob may be wrapped in code backticks
 * (`` `apps/api/**` ``), which are stripped so the glob matches a file path.
 */
export function parseWriteScopeGlobs(text) {
  const match = text.match(/^write-scope:[ \t]*(.+)$/m);
  if (!match) {
    return null;
  }
  return unescapeMarkdown(match[1])
    .split(",")
    .map((glob) =>
      glob
        .trim()
        .replace(/^`+|`+$/g, "")
        .trim(),
    )
    .filter(Boolean);
}

/**
 * Test files under apps/ and packages/, and the issue's own slice flow: a slice's tests may live
 * next to code outside its globs, and its flow (apps/mobile/.maestro/slices/<KEY>.yaml) is named
 * after the issue, so no other run writes it. A clash between two runs on a test file is a merge
 * conflict, which the trial merge and the queue catch. scripts/** is not a companion: the factory's
 * own tests stay inside the declared scope (ADR-0064).
 * @param {string} filePath
 * @param {string} [issue] the issue key, e.g. KIT-292
 */
export function isCompanionPath(filePath, issue) {
  if (issue && filePath === `apps/mobile/.maestro/slices/${issue}.yaml`) {
    return true;
  }
  if (!/^(apps|packages)\//.test(filePath)) {
    return false;
  }
  return /\/tests\//.test(filePath) || /\.test\.[cm]?[jt]sx?$/.test(filePath);
}

/** The first issue key in a PR's title, body or branch name, for the companion slice flow. */
export function issueKeyIn(text) {
  return /\b([A-Z][A-Z0-9]+-\d+)\b/i.exec(String(text ?? ""))?.[1]?.toUpperCase();
}

export function findWriteScopeViolations(changedFiles, globs, { issue } = {}) {
  const files = Array.isArray(changedFiles) ? changedFiles : [];
  const packageJsonInScope = files.some(
    (file) =>
      (file === "package.json" || /(^|\/)package\.json$/.test(file)) &&
      (isRatchetException(file) || globs.some((glob) => matchesGlob(file, glob))),
  );
  const violations = [];
  for (const file of files) {
    if (isRatchetException(file)) {
      continue;
    }
    if (packageJsonInScope && file === "pnpm-lock.yaml") {
      continue;
    }
    if (isCompanionPath(file, issue)) {
      continue;
    }
    const inScope = globs.some((glob) => matchesGlob(file, glob));
    if (!inScope) {
      violations.push(file);
    }
  }
  return violations;
}

/**
 * New committed ratchets look like this. The image allowlist lags the worktree;
 * only these paths may be waived by the worktree copy of this module.
 *
 * @param {string} filePath
 */
export function isRatchetShapedPath(filePath) {
  return (
    /^scripts\/check-[^/]+\.mjs$/.test(filePath) ||
    /^scripts\/tests\/check-[^/]+\.test\.mjs$/.test(filePath)
  );
}

/**
 * Image allowlist is the floor. A worktree `findWriteScopeViolations` may waive
 * only ratchet-shaped check scripts (so a new ratchet can land). Product and
 * harness paths stay violations even if the worktree module returns [].
 *
 * @param {string[]} changedFiles
 * @param {string[]} globs
 * @param {(files: string[], scope: string[]) => unknown} [worktreeFind]
 */
export function resolveWriteScopeViolations(changedFiles, globs, worktreeFind) {
  const bundled = findWriteScopeViolations(changedFiles, globs);
  if (typeof worktreeFind !== "function") {
    return bundled;
  }
  let worktree;
  try {
    worktree = worktreeFind(changedFiles, globs);
  } catch {
    return bundled;
  }
  if (!Array.isArray(worktree)) {
    return bundled;
  }
  const worktreeSet = new Set(worktree);
  return bundled.filter((file) => !isRatchetShapedPath(file) || worktreeSet.has(file));
}
