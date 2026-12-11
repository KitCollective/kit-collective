import { describe, expect, test } from "vitest";
import { needsAttention, type PullRequestFacts } from "../../src/attention/index.js";

/** A pull request that matches no trigger: plain back-end code, a low Risk, nothing else known. */
const clean: PullRequestFacts = {
  changedPaths: ["apps/api/src/catalog/catalog.service.ts"],
  ticketRisk: "low",
};

function triggersOf(pr: PullRequestFacts): string[] {
  return needsAttention(pr).reasons.map((reason) => reason.trigger);
}

function withPaths(...changedPaths: string[]): PullRequestFacts {
  return { ...clean, changedPaths };
}

describe("a pull request that matches no trigger", () => {
  test("needs no attention and gives no reason", () => {
    expect(needsAttention(clean)).toEqual({ attention: false, reasons: [] });
  });

  test("needs no attention with risk normal, other labels, an early round and a plain description", () => {
    const answer = needsAttention({
      changedPaths: [
        "packages/ingest/src/parse.ts",
        "apps/api/tests/catalog.test.ts",
        "apps/mobile/tests/collection-grid.test.tsx",
      ],
      labels: ["auto-enqueued", "sam"],
      ticketRisk: " Normal ",
      ticketStatus: "built",
      reviewRounds: 3,
      number: 763,
      description: "Refs sam-03\n\nRisk: normal\n",
    });
    expect(answer).toEqual({ attention: false, reasons: [] });
  });
});

describe("one case per documented trigger", () => {
  const cases: [string, PullRequestFacts][] = [
    ["auth-secrets-env", withPaths("apps/api/src/identity/identity.service.ts")],
    ["auth-secrets-env", withPaths(".env.example")],
    ["auth-secrets-env", withPaths("apps/api/src/config/mail-env.ts")],
    ["data-privacy-legal", withPaths("packages/db/migrations/0099_new_table.sql")],
    ["data-privacy-legal", withPaths("apps/api/src/collection/delete-jersey.ts")],
    ["data-privacy-legal", withPaths("apps/api/src/waitlist/consent-ledger.ts")],
    ["data-privacy-legal", withPaths("packages/api-contract/src/legal/terms.ts")],
    ["money", withPaths("apps/api/src/billing/billing.service.ts")],
    ["money", withPaths("apps/api/src/iap/verify.ts")],
    ["deploy-infrastructure", withPaths("Dockerfile")],
    ["deploy-infrastructure", withPaths("seed/coolify/docker-compose.mcp.yml")],
    ["gate", withPaths(".github/workflows/ci.yml")],
    ["gate", withPaths("WORKFLOW.md")],
    ["gate", withPaths("scripts/non-claude-review.mjs")],
    ["gate", withPaths("scripts/lib/enqueue-decision.mjs")],
    ["copy-design", withPaths("apps/mobile/src/locales/da/collection.ts")],
    ["copy-design", withPaths("apps/web/src/components/Hero.astro")],
    ["copy-design", withPaths("apps/api/src/notify/kinds/bid-copy.ts")],
    ["copy-design", withPaths("docs/design-system.md")],
    ["needs-decision", { ...clean, ticketStatus: "needs-decision" }],
    ["review-rounds", { ...clean, reviewRounds: 4 }],
    [
      "decided-by-nicklas",
      {
        ...clean,
        description:
          'Risk: low\n\n## Decided by Nicklas\n\n- Decision: x\n  Quote: "a b c d"\n  Time: 2026-12-09 02:14 UTC\n  Link: https://example.invalid\n',
      },
    ],
    ["flagged", { ...clean, number: 676 }],
    ["flagged", { ...clean, labels: ["needs-nicklas"] }],
    ["risk", { ...clean, ticketRisk: "high" }],
    ["risk", { ...clean, ticketRisk: undefined }],
  ];

  test.each(cases)("%s: %j", (trigger, pr) => {
    const answer = needsAttention(pr);
    expect(answer.attention).toBe(true);
    expect(answer.reasons.map((reason) => reason.trigger)).toEqual([trigger]);
  });

  test("every reason names the documented phrase and what matched", () => {
    const [reason] = needsAttention(withPaths("apps/api/src/billing/billing.service.ts")).reasons;
    expect(reason).toEqual({
      trigger: "money",
      phrase: "money",
      detail: "apps/api/src/billing/billing.service.ts",
    });
  });
});

describe("when in doubt the answer is yes", () => {
  test("a file that renders to a user outside the known user-facing apps is doubtful", () => {
    const answer = needsAttention(withPaths("apps/admin/src/pages/Clubs.tsx"));
    expect(answer.attention).toBe(true);
    expect(answer.reasons.map((reason) => reason.trigger)).toEqual(["doubt"]);
    expect(answer.reasons[0]?.detail).toContain("apps/admin/src/pages/Clubs.tsx");
  });

  test.each<[string, PullRequestFacts]>([
    ["a Risk that is not low, normal or high", { ...clean, ticketRisk: "medium" }],
    ["an empty Risk", { ...clean, ticketRisk: "  " }],
  ])("%s is the Risk rule", (_name, pr) => {
    expect(triggersOf(pr)).toEqual(["risk"]);
  });

  test.each<[string, unknown]>([
    ["no changed paths", { ...clean, changedPaths: [] }],
    ["changed paths that are not a list", { ...clean, changedPaths: "WORKFLOW.md" }],
    ["a path that is not text", { ...clean, changedPaths: [42] }],
    ["a path that climbs out of the repository", withPaths("../outside.ts")],
    ["an absolute Windows path", withPaths("C:\\repo\\apps\\api\\src\\x.ts")],
    ["an absolute Windows UNC path", withPaths("\\\\server\\share\\x.md")],
    ["a UNC path spelled with forward slashes", withPaths("//server/share/x.md")],
    ["a path with a DEL control character", withPaths("docs/x\u007f.md")],
    ["a path with a C1 control character", withPaths("docs/x\u0085.md")],
    ["an unknown ticket status", { ...clean, ticketStatus: "parked" }],
    ["a review round count that is not a whole number", { ...clean, reviewRounds: 2.5 }],
    ["a negative review round count", { ...clean, reviewRounds: -1 }],
    ["a pull request number that is not a whole number", { ...clean, number: "676" }],
    ["labels that are not a list", { ...clean, labels: "needs-nicklas" }],
    ["a description that is not text", { ...clean, description: 7 }],
    ["facts that are not an object", null],
  ])("%s is doubtful", (_name, pr) => {
    // SAFETY: these facts are malformed on purpose; the function must not trust their type.
    const answer = needsAttention(pr as PullRequestFacts);
    expect(answer.attention).toBe(true);
    expect(answer.reasons.map((reason) => reason.trigger)).toContain("doubt");
  });
});

describe("hooks, agent files, ADRs and docs are no trigger", () => {
  test.each([
    ".claude/hooks/block-name-kills.sh",
    ".claude/settings.json",
    ".githooks/pre-push",
    ".agents/specialists/engineer.md",
    ".agents/skills/build/SKILL.md",
    ".cursor/rules/secrets.mdc",
    "AGENTS.md",
    "CONTEXT.md",
    "docs/adr/0090-attention-is-a-short-list-and-the-ruleset-is-the-safety-net.md",
    "docs/agents/auto-enqueue.md",
    "docs/agents/images/flow.png",
    "apps/mobile/README.md",
  ])("%s", (path) => {
    expect(needsAttention(withPaths(path))).toEqual({ attention: false, reasons: [] });
  });

  test("unless a documented trigger path lies there: the design lock is design", () => {
    expect(triggersOf(withPaths("DESIGN.md"))).toEqual(["copy-design"]);
  });
});

describe("a path cannot slip past a trigger by its spelling", () => {
  test.each([
    "./WORKFLOW.md",
    "/WORKFLOW.md",
    "workflow.md",
    " WORKFLOW.md ",
    ".\\.github\\workflows\\ci.yml",
    "docs/../WORKFLOW.md",
    "apps/./sam/../../.GITHUB/CODEOWNERS",
    ".github//workflows/enqueue.yml",
  ])("%j is the gate", (path) => {
    expect(triggersOf(withPaths(path))).toEqual(["gate"]);
  });

  test("a rename source counts like any changed path", () => {
    expect(
      triggersOf(withPaths("apps/api/src/catalog/x.ts", "packages/db/migrations/0001_init.sql")),
    ).toEqual(["data-privacy-legal"]);
  });
});

describe("triggers without a path are decided from their own facts", () => {
  test.each<[string, PullRequestFacts]>([
    ["a status in another case", { ...clean, ticketStatus: " Needs-Decision " }],
    ["the label in another case", { ...clean, labels: [" Needs-Nicklas "] }],
  ])("%s", (_name, pr) => {
    expect(needsAttention(pr).attention).toBe(true);
  });

  test("three review rounds is not more than three", () => {
    expect(needsAttention({ ...clean, reviewRounds: 3 }).attention).toBe(false);
  });

  test("a Decided by Nicklas heading inside fenced code or an HTML comment is an example, not an item", () => {
    const description = [
      "Risk: low",
      "```md",
      "## Decided by Nicklas",
      "```",
      "<!--",
      "## Decided by Nicklas",
      "-->",
    ].join("\n");
    expect(needsAttention({ ...clean, description })).toEqual({ attention: false, reasons: [] });
  });

  test("an empty or oddly spelled Decided by Nicklas heading still counts", () => {
    expect(triggersOf({ ...clean, description: "## Decided by Nicklas" })).toEqual([
      "decided-by-nicklas",
    ]);
    expect(triggersOf({ ...clean, description: "##  decided by nicklas  \n- x" })).toEqual([
      "decided-by-nicklas",
    ]);
  });
});

describe("the reasons are exhaustive and in a stable order", () => {
  test("every matching trigger and path is listed, in the documented order, paths in input order", () => {
    const answer = needsAttention({
      changedPaths: [
        "apps/web/src/components/Hero.astro",
        ".github/workflows/ci.yml",
        "apps/api/src/billing/a.ts",
        "apps/api/src/billing/b.ts",
        "apps/api/src/billing/a.ts",
      ],
      labels: ["needs-nicklas"],
      ticketRisk: "high",
      ticketStatus: "needs-decision",
      reviewRounds: 5,
      number: 676,
      description: "## Decided by Nicklas\n",
    });
    expect(answer.reasons.map((reason) => [reason.trigger, reason.detail])).toEqual([
      ["money", "apps/api/src/billing/a.ts"],
      ["money", "apps/api/src/billing/b.ts"],
      ["gate", ".github/workflows/ci.yml"],
      ["copy-design", "apps/web/src/components/Hero.astro"],
      ["needs-decision", "ticket status needs-decision"],
      ["review-rounds", "5 review rounds"],
      ["decided-by-nicklas", "the description has a ## Decided by Nicklas section"],
      ["flagged", "pull request #676"],
      ["flagged", "label needs-nicklas"],
      ["risk", "Risk is high"],
    ]);
  });
});
