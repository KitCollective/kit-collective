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
