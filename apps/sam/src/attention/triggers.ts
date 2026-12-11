/**
 * The attention triggers, worded exactly as `WORKFLOW.md` lists them (sam-03). A test reads
 * `WORKFLOW.md` and fails when this list and the documented one differ in either direction.
 *
 * Path patterns run against a normalised, lower-case path relative to the repository root. They
 * cover `scripts/lib/review-risk.mjs` `HIGH_RISK_PATTERNS` and `.github/CODEOWNERS` (a test proves
 * it from those files), and the per-category paths of ADR-0087 for the categories `WORKFLOW.md`
 * still names. `named` patterns are a second net on file and folder names; they skip tests and
 * the no-trigger areas.
 */

export type TriggerId =
  | "auth-secrets-env"
  | "data-privacy-legal"
  | "money"
  | "deploy-infrastructure"
  | "gate"
  | "copy-design"
  | "needs-decision"
  | "review-rounds"
  | "decided-by-nicklas"
  | "flagged";

export interface Trigger {
  readonly id: TriggerId;
  /** The item exactly as the documented list in `WORKFLOW.md` words it. */
  readonly phrase: string;
  /** Paths that are this trigger wherever they lie. */
  readonly paths: readonly RegExp[];
  /** File or folder names that are this trigger outside tests and the no-trigger areas. */
  readonly named: readonly RegExp[];
}

/** A word in a path: bounded by the start, the end or a character that is not a letter. */
const word = (alternatives: string): RegExp => new RegExp(`(^|[^a-z])(${alternatives})([^a-z]|$)`);

export const DOCUMENTED_TRIGGERS: readonly Trigger[] = [
  {
    id: "auth-secrets-env",
    phrase: "auth, secrets and env",
    paths: [
      /^apps\/(admin|mobile|api)\/src\/auth\//,
      /^apps\/api\/src\/(identity|e2e|config)\//,
      /^apps\/api\/src\/admin\/admin-auth/,
      /^apps\/api\/src\/ingest\/ingest-hmac\.guard\.ts$/,
      /^apps\/mobile\/src\/api\/identity\.ts$/,
      /^apps\/mobile\/src\/first-session\/(code-|door)/,
      /^packages\/api-contract\/src\/identity\//,
      /^packages\/domain\/src\/identity\.ts$/,
      /(^|\/)\.env/,
      /(^|\/)[^/]*\.env$/,
      /-env\.(ts|js|mjs|cjs|sh)$/,
      /^apps\/mobile\/(app\.config\.js|eas\.json|\.maestro\/local\.env\.sh)$/,
      /^scripts\/[^/]*secrets[^/]*$/,
      /^scripts\/[^/]*-env[^/]*\.sh$/,
      /^scripts\/github-app-token\.mjs$/,
    ],
    named: [word("auth|oauth|identity|secrets?|credentials?"), /\.(pem|key|p12|keystore)$/],
  },
  {
    id: "data-privacy-legal",
    phrase: "data, migrations, deletion, privacy and legal",
    paths: [
      /^packages\/db\//,
      /^apps\/api\/src\/(db|waitlist|moderation|audit)\//,
      /^apps\/api\/src\/admin\/admin-(collection|report)/,
      /^apps\/api\/src\/collection\/(collection\.service\.ts$|[^/]*delete)/,
      /^apps\/api\/src\/vision\/(create-vision\.adapter|gemini-vision\.adapter|openrouter-vision)\.ts$/,
      /^apps\/mobile\/src\/consent\//,
      /^apps\/mobile\/app\/(.*\/)?(data-consent|privatlivsindstillinger)\.tsx$/,
      /^apps\/mobile\/src\/first-session\/cookie-/,
      /^packages\/domain\/src\/consent\.ts$/,
      /^scripts\/private-home\.mjs$/,
      /^apps\/mobile\/src\/links\/legal-links\.ts$/,
      /^apps\/mobile\/src\/locales\/[^/]+\/(first-session|premium|settings)\.ts$/,
      /^apps\/web\/src\/components\/closing\.astro$/,
      /^apps\/web\/src\/pages\/nyhedsbrev\//,
    ],
    named: [
      word(
        "migrations?|delete|deletion|privacy|privatliv[a-z]*|consent|cookies?|gdpr|legal|terms|vilkaar|betingelser",
      ),
    ],
  },
  {
    id: "money",
    phrase: "money",
    paths: [
      /^apps\/api\/src\/(billing|iap)\//,
      /^apps\/api\/src\/config\/entitlement-gate\.ts$/,
      /^apps\/api\/src\/admin\/admin-billing/,
      /^apps\/mobile\/src\/premium\//,
      /^apps\/mobile\/src\/api\/billing\.ts$/,
      /^apps\/mobile\/src\/first-session\/first-session-entitlement\.ts$/,
      /^packages\/api-contract\/src\/billing\//,
      /^packages\/api-contract\/src\/admin\/(billing|offer)\.ts$/,
      /^packages\/domain\/src\/billing\.ts$/,
      /^apps\/admin\/src\/pages\/offer/,
    ],
    named: [
      word("billing|payments?|iap|premium|entitlements?|subscriptions?|stripe|pricing|invoices?"),
    ],
  },
  {
    id: "deploy-infrastructure",
    phrase: "deploy and infrastructure",
    paths: [
      /(^|\/)dockerfile[^/]*$/,
      /(^|\/)\.dockerignore$/,
      /(^|\/)docker-(compose|entrypoint)[^/]*$/,
      /(^|\/)coolify\//,
      /^apps\/mobile\/eas\.json$/,
      /^apps\/web\/public\/_(redirects|headers)$/,
    ],
    named: [word("deploy|coolify|docker|wrangler|terraform|nixpacks"), /\.tf$/],
  },
  {
    id: "gate",
    phrase:
      "changes to a gate, the ruleset, branch protection or the CI workflows that enforce them (`.github/**`, `scripts/non-claude-review.mjs`, the merge scripts, this file)",
    paths: [
      /^\.github\//,
      /^workflow\.md$/,
      /^scripts\/(gate|land-approved|auto-land|auto-enqueue|merge-lock|check-agent-files|check-pr-write-scope|check-workflow-secrets|non-claude-review)\.mjs$/,
      /^scripts\/lib\/(gate[^/]*|land-[^/]*|auto-land|review-risk|enqueue-decision)\.mjs$/,
    ],
    named: [],
  },
  {
    id: "copy-design",
    phrase: "user-facing copy and design",
    paths: [/^docs\/design-system\.md$/, /^design\.md$/],
    named: [],
  },
  { id: "needs-decision", phrase: "a ticket in `needs-decision`", paths: [], named: [] },
  { id: "review-rounds", phrase: "more than three review rounds", paths: [], named: [] },
  {
    id: "decided-by-nicklas",
    phrase: "a `## Decided by Nicklas` item added or changed",
    paths: [],
    named: [],
  },
  { id: "flagged", phrase: "#676 and anything Nicklas flags", paths: [], named: [] },
];

/** Where the user-facing copy and design live: any file here but a test or a README. */
export const USER_FACING = [
  /^apps\/mobile\//,
  /^apps\/web\//,
  /^apps\/api\/src\/notify\//,
  /^apps\/api\/assets\/email\//,
];

export const README = /(^|\/)readme\.md$/;

/**
 * Hooks, agent files, ADRs and docs: no `named` match and no doubt here. A `paths` pattern or a
 * `USER_FACING` folder still counts (`WORKFLOW.md`, the design lock, a Markdown page of the site).
 */
export const NO_TRIGGER_AREAS = [
  /^\.(agents|claude|cursor|grok|githooks|scratch)\//,
  /^docs\//,
  /\.md$/,
];

/** Tests and their fixtures: they change no copy and no behaviour a user meets. */
export const TEST_PATHS = [
  /(^|\/)(tests?|__tests__|__mocks__|\.maestro|fixtures)\//,
  /\.(test|spec)\.[^/]+$/,
];

/**
 * A file that may put words or pixels in front of a user: markup, styles, images, fonts, video,
 * and text kept for translation. Outside `USER_FACING`, such a file is doubtful.
 */
export const RENDERS_TO_A_USER = [
  /\.(tsx|jsx|astro|vue|svelte|html?|css|scss|sass|less|mjml|hbs)$/,
  /\.(svg|png|jpe?g|gif|webp|avif|ico|ttf|otf|woff2?|mp4|webm|mov)$/,
  /(^|\/)(locales?|i18n|l10n|translations)\//,
  /(^|[-_/])copy\.(ts|js|json)$/,
];
