/**
 * Which paths make a pull request an attention item (project rule: hooks, gates, CI, deploy,
 * auth, data, agent files). Mirrors `.github/CODEOWNERS`: the same list decides who must approve
 * (CODEOWNERS, enforced by the ruleset) and how many non-Claude reviewers run (this file).
 */
export const HIGH_RISK_PATTERNS = [
  /^\.claude\//,
  /^\.agents\//,
  /^\.github\//,
  /^AGENTS\.md$/,
  /^WORKFLOW\.md$/,
  /^CONTEXT\.md$/,
  /^docs\/adr\//,
  /^factory\.config\.json$/,
  /^Dockerfile$/,
  /^scripts\/(gate|land-approved|auto-land|merge-lock|check-agent-files|check-pr-write-scope|check-workflow-secrets|non-claude-review|github-app-token)\.mjs$/,
  /^scripts\/lib\/(gate|gates|gate-io|land-policy|land-approved|auto-land|review-risk)\.mjs$/,
  /^packages\/db\/migrations\//,
  /^apps\/(admin|mobile)\/src\/auth\//,
  /^apps\/api\/src\/(auth|iap)\//,
  /(^|\/)\.env/,
];

/** @param {string[]} files */
export function highRiskFiles(files) {
  return files.filter((file) => HIGH_RISK_PATTERNS.some((re) => re.test(file)));
}

/** Nicklas on GitHub (`eskobar95`). The numeric id survives a rename of the login. */
export const APPROVER_GITHUB_ID = 156617034;

// `## Decided by Nicklas` (ADR-0088): decisions the stateless reviewer must not reopen.
const DECIDED_HEADING = "## Decided by Nicklas";
const DECIDED_TIME = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2} UTC$/;
export const ADR_PATH = /^docs\/adr\/[\w-]+\.md$/;
const COMMENT_LINK =
  /^https:\/\/github\.com\/([\w.-]+\/[\w.-]+)\/(?:pull|issues)\/\d+#issuecomment-(\d+)$/;

/** The section's lines apart from the rest. HTML comments and fenced examples are no section. */
function splitSection(text) {
  const section = [];
  const rest = [];
  let fence = null;
  let inside = false;
  let headings = 0;
  const visible = String(text ?? "")
    .replace(/\r\n?/g, "\n")
    .replace(/<!--[\s\S]*?(-->|$)/g, "");
  for (const line of visible.split("\n")) {
    const mark = /^ {0,3}(`{3,}|~{3,})/.exec(line)?.[1];
    if (mark) {
      if (!fence) fence = mark;
      else if (mark[0] === fence[0] && mark.length >= fence.length) fence = null;
    } else if (!fence && line.trimEnd() === DECIDED_HEADING) {
      headings += 1;
      inside = true;
      continue;
    } else if (!fence && /^#{1,2}(\s|$)/.test(line)) {
      inside = false;
    }
    (inside ? section : rest).push(line);
  }
  const problem = headings > 1 ? "the heading appears twice" : null;
  return { section: section.join("\n").trim(), rest: rest.join("\n"), problem };
}

/** `- Decision:` followed by indented `Quote:`, `Time:` and `Link:`. Null: not that shape. */
function parseItems(section) {
  const items = [];
  for (const line of section.split("\n")) {
    if (!line.trim()) continue;
    const start = /^- Decision:(.*)$/.exec(line);
    if (start) {
      items.push({ decision: start[1].trim() });
      continue;
    }
    const field = /^\s+(Quote|Time|Link):(.*)$/.exec(line);
    const key = field?.[1].toLowerCase();
    const item = items.at(-1);
    if (!field || !item || key in item) return null;
    const value = field[2].trim();
    item[key] =
      key === "quote"
        ? value.replace(/^["“](.*)["”]$/, "$1")
        : key === "link"
          ? value.replace(/^<(.*)>$/, "$1")
          : value;
  }
  return items;
}

/**
 * @param {string} text a pull request description or an ADR
 * @returns {{ section: string, rest: string, items: object[], problem: string | null }}
 *   `section` is "" when there is none; a `problem` means no item of it is used.
 */
export function readDecided(text) {
  const { section, rest, problem } = splitSection(text);
  const items = problem ? null : parseItems(section);
  return {
    section,
    rest,
    items: items ?? [],
    problem: items ? null : (problem ?? "a line that is not part of an item"),
  };
}

/** Why a GitHub comment is not proof of Nicklas's own words, or null when it is. */
export function notFromApprover(comment) {
  if (comment.user?.id !== APPROVER_GITHUB_ID || comment.user.type !== "User") {
    return "the comment is not written by Nicklas";
  }
  if (comment.performed_via_github_app) return "the comment was posted through an app";
  // Anyone with write access can edit another person's comment, so an edited one proves nothing.
  if (comment.updated_at !== comment.created_at) return "the comment was edited after posting";
  return null;
}

/**
 * Deterministic check of one item, before any model sees it.
 * @param {{ decision?: string, quote?: string, time?: string, link?: string }} item
 * @param {{ repo: string, comment: (id: string) => object | null,
 *   baseFile: (path: string) => string | null }} read
 * @returns {string | null} why it does not count, or null when it does
 */
export function whyNotDecided(item, { repo, comment, baseFile }) {
  const { decision, quote, time, link } = item;
  if (!decision || decision.length > 300) return "no decision in one sentence";
  if (!quote) return "no quote";
  if (quote.split(/\s+/).length < 4) return "the quote is shorter than 4 words";
  if (!DECIDED_TIME.test(time ?? "")) return "no timestamp (YYYY-MM-DD HH:MM UTC)";
  if (!link) return "no link";
  if (ADR_PATH.test(link)) {
    // The base branch only: the pull request's own copy is the author's text.
    const record = readDecided(baseFile(link)).items.find(
      (r) => r.decision === decision && r.quote === quote,
    );
    if (!record) return "not recorded in that ADR on the base branch";
    // An agent writes ADRs too, so the record's own link must lead to Nicklas's comment.
    return COMMENT_LINK.test(record.link ?? "")
      ? whyNotDecided(record, { repo, comment, baseFile })
      : "that ADR's record has no comment from Nicklas behind it";
  }
  const [, linkRepo, id] = COMMENT_LINK.exec(link) ?? [];
  if (linkRepo?.toLowerCase() !== repo.toLowerCase()) {
    return "this link cannot be checked (only a comment on this repository or an ADR file)";
  }
  const found = comment(id);
  if (!found) return "no comment at the link";
  if (found.html_url?.toLowerCase() !== link.toLowerCase()) return "the comment is on another page";
  // The whole comment, so a few words cannot be cut out of a sentence that says the opposite.
  return (
    notFromApprover(found) ??
    (found.body?.trim() === quote ? null : "the quote is not the whole comment")
  );
}

/** Reviewer models, in order. High risk runs both; otherwise the first that answers. */
export const REVIEWERS = ["z-ai/glm-5.3-flash", "deepseek/deepseek-v4.1-flash-1017"];

/**
 * Last line of the model's answer must be exactly `VERDICT: APPROVE` or `VERDICT: CHANGES`.
 * Anything else (no verdict, both, prose after it) is NOT an approval.
 * @param {string} text
 * @returns {"approve" | "changes" | "none"}
 */
export function parseVerdict(text) {
  const lines = String(text ?? "")
    .trim()
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const last = lines.at(-1) ?? "";
  const hits = lines.filter((l) => /^VERDICT:\s*(APPROVE|CHANGES)$/.test(l));
  if (hits.length !== 1 || hits[0] !== last) return "none";
  return last.endsWith("APPROVE") ? "approve" : "changes";
}

/**
 * @param {{ model: string, verdict: "approve" | "changes" | "none" }[]} results
 * @param {boolean} highRisk
 * @returns {{ conclusion: "success" | "failure", summary: string }}
 */
export function decide(results, highRisk) {
  const need = highRisk ? REVIEWERS.length : 1;
  const approvals = results.filter((r) => r.verdict === "approve");
  const blocked = results.filter((r) => r.verdict === "changes");
  const line = results.map((r) => `${r.model}: ${r.verdict}`).join("; ");
  if (blocked.length > 0) return { conclusion: "failure", summary: `Changes requested (${line})` };
  if (approvals.length >= need) return { conclusion: "success", summary: `Approved (${line})` };
  return { conclusion: "failure", summary: `Not enough approvals, need ${need} (${line})` };
}
