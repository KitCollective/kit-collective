/**
 * Which paths make a pull request an attention item (project rule: gates, CI, deploy,
 * auth, secrets, data). Mirrors `.github/CODEOWNERS`: the same list decides who must approve
 * (CODEOWNERS, enforced by the ruleset) and how strict the review prompt is (this file). It never
 * changes how many models review: one model per round (ADR-0089).
 *
 * The rest of the file is the review's rules, without any I/O: what counts as an answer, what
 * counts as proof, and what changed since the previous verdict.
 */
export const HIGH_RISK_PATTERNS = [
  /^\.github\//,
  /^WORKFLOW\.md$/,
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

/**
 * The branch a pull request's trust is read from: what the files, the ADRs and the decided items
 * are compared with. A pull request in a stack (`pull_request.stack`, which GitHub fills in) is a
 * layer on the layer below, so its own base is that layer's branch, and an agent writes that
 * branch. The stack's base is the branch the layers end up on. A pull request in no stack has its
 * own base, as ever.
 * @param {{ base: { ref: string }, stack?: { base?: { ref?: string } } | null }} pr
 * @returns {string}
 * @throws a stack that names no base: nothing is read from the layer below instead
 */
export function baseOf(pr) {
  if (pr.stack === undefined || pr.stack === null) return pr.base.ref;
  const ref = pr.stack.base?.ref;
  if (typeof ref !== "string" || ref === "") {
    throw new Error("the pull request is in a stack that names no base branch");
  }
  return ref;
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

/**
 * The GitHub App that records the product owner's button press in Slack. Set to the App ID once
 * the app exists; while null no approval record counts (fail closed).
 */
export const APPROVER_APP_ID = 6183816;
export const APPROVAL_RE = /^<!-- kc-approval pr=(\d+) head=([0-9a-f]{40}) source=([a-z-]+) -->/;

/**
 * True only for a comment the approver app wrote about exactly this pull request and head.
 * GitHub sets performed_via_github_app itself; an edited comment proves nothing; a push moves
 * the head and so voids the record.
 */
export function isApprovalRecord(comment, number, head, appId = APPROVER_APP_ID) {
  if (!Number.isInteger(appId)) return false;
  if (comment?.user?.type !== "Bot" || comment.performed_via_github_app?.id !== appId) return false;
  if (comment.updated_at !== comment.created_at) return false;
  const m = APPROVAL_RE.exec(comment.body ?? "");
  return Boolean(m) && Number(m[1]) === Number(number) && m[2] === head;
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

const UNCHECKABLE =
  "this link cannot be checked (only a comment on this repository or an ADR file)";

/**
 * Sorts one item into `verified` (counts as a decision), `unverified` (well formed, but the link
 * is of a kind nobody can check from here, such as the project chat: the reviewer is told it is
 * only the author's claim) or `dropped` (fails a check, never shown as a decision).
 * @returns {{ status: "verified" | "unverified" | "dropped", why?: string }}
 */
export function checkDecidedItem(item, read) {
  const why = whyNotDecided(item, read);
  if (!why) return { status: "verified" };
  return { status: why === UNCHECKABLE ? "unverified" : "dropped", why };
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
    return UNCHECKABLE;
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

/**
 * The first gives the verdict. The second is asked only when the first gave no usable answer, never
 * beside it.
 */
export const REVIEWERS = ["z-ai/glm-5.3-flash", "deepseek/deepseek-v4.1-flash-1017"];

/** A round is a verdict from a usable answer. After this many, a red one ends the review. */
export const MAX_ROUNDS = 3;
/** The most findings one answer may hold; the round state keeps all of them (see keptFinding). */
export const MAX_FINDINGS = 250;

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

const isRecord = (value) => value !== null && typeof value === "object" && !Array.isArray(value);

/**
 * A usable answer, or why it is none. The findings stand in one JSON block directly before the
 * verdict line. Only a plain approval may leave the block out, and only when there is no earlier
 * finding to answer for.
 * @param {string} text
 * @param {string[]} earlier ids of the open findings; each must be named in `open` or `fixed`
 * @returns {{ verdict: string, findings: object[], open: string[] } | { problem: string }}
 */
export function parseAnswer(text, earlier = []) {
  const verdict = parseVerdict(text);
  if (verdict === "none") return { problem: "no verdict line at the end" };
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith("```"));
  const marks = (mark) => lines.flatMap((l, i) => (l === mark ? [i] : []));
  const begins = marks("BEGIN FINDINGS");
  const ends = marks("END FINDINGS");
  if (begins.length === 0 && ends.length === 0) {
    if (verdict === "changes" || earlier.length) return { problem: "no findings block" };
    return { verdict, findings: [], open: [] };
  }
  if (begins.length !== 1 || ends.length !== 1 || ends[0] !== lines.length - 2) {
    return { problem: "not one findings block directly before the verdict line" };
  }
  let data;
  try {
    data = JSON.parse(lines.slice(begins[0] + 1, ends[0]).join("\n"));
  } catch {
    return { problem: "the findings block is not JSON" };
  }
  const { findings, open = [], fixed = [] } = isRecord(data) ? data : {};
  if (!Array.isArray(findings) || !findings.every(isRecord)) {
    return { problem: "the findings block has no list of findings" };
  }
  if (!Array.isArray(open) || !Array.isArray(fixed)) {
    return { problem: "`open` and `fixed` must be lists" };
  }
  // The round state keeps every open finding, so an answer with more than it can hold is no answer.
  if (findings.length > MAX_FINDINGS) return { problem: `more than ${MAX_FINDINGS} findings` };
  const unanswered = earlier.find((id) => open.includes(id) === fixed.includes(id));
  if (unanswered) return { problem: `does not say whether ${unanswered} is fixed` };
  return { verdict, findings, open: earlier.filter((id) => open.includes(id)) };
}

/** A path as git writes it in a diff header: perhaps quoted, with octal bytes. */
function diffPath(raw) {
  let path = raw.replace(/\t$/, "");
  if (path.startsWith('"') && path.endsWith('"')) {
    const escapes = { t: "\t", n: "\n" };
    const parts = path.slice(1, -1).matchAll(/\\([0-7]{3})|\\(.)|([^\\]+)/g);
    const bytes = [...parts].map(([, octal, escaped, plain]) =>
      octal
        ? Buffer.from([Number.parseInt(octal, 8)])
        : Buffer.from(plain ?? escapes[escaped] ?? escaped),
    );
    path = Buffer.concat(bytes).toString("utf8");
  }
  return path === "/dev/null" ? null : path.replace(/^[ab]\//, "");
}

/**
 * A unified diff as files with numbered lines. A removed line carries the old file's number, every
 * other line the new file's.
 * @param {string} diff
 */
export function parseDiff(diff) {
  const files = [];
  let file = null;
  let oldNo = 0;
  let newNo = 0;
  let oldLeft = 0;
  let newLeft = 0;
  for (const row of diff.split("\n")) {
    // Inside a hunk the counts decide, so a removed line that starts with `--` is not a header.
    if (oldLeft > 0 || newLeft > 0) {
      if (row.startsWith("\\")) continue;
      const sign = row.startsWith("+") || row.startsWith("-") ? row[0] : " ";
      file.lines.push({ sign, text: row.slice(1), line: sign === "-" ? oldNo : newNo });
      if (sign !== "+") {
        oldNo += 1;
        oldLeft -= 1;
      }
      if (sign !== "-") {
        newNo += 1;
        newLeft -= 1;
      }
      continue;
    }
    const header = /^diff --git ("?a\/.*?"?) ("?b\/.*?"?)$/.exec(row);
    if (header) {
      file = { oldPath: diffPath(header[1]), path: diffPath(header[2]), meta: [], lines: [] };
      files.push(file);
      continue;
    }
    if (!file) continue;
    const hunk = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/.exec(row);
    if (hunk) {
      [oldNo, newNo] = [Number(hunk[1]), Number(hunk[3])];
      [oldLeft, newLeft] = [Number(hunk[2] ?? 1), Number(hunk[4] ?? 1)];
    } else if (row.startsWith("--- ")) {
      file.oldPath = diffPath(row.slice(4)) ?? file.oldPath;
    } else if (row.startsWith("+++ ")) {
      file.path = diffPath(row.slice(4)) ?? file.path;
    } else if (row.startsWith("rename from ")) {
      file.oldPath = diffPath(row.slice("rename from ".length));
    } else if (row.startsWith("rename to ")) {
      file.path = diffPath(row.slice("rename to ".length));
    } else if (row && !row.startsWith("\\")) {
      file.meta.push(row);
    }
  }
  return files;
}

const MAX_COMPARED_CELLS = 16_000_000;

/**
 * The lines two versions of a file's diff share, as two sets of indexes (longest common
 * subsequence). Context weighs double, so that a changed line that moved past a context line counts
 * as changed.
 */
function sharedLines(before, after) {
  const same = (i, j) => before[i].sign === after[j].sign && before[i].text === after[j].text;
  const weight = (i) => (before[i].sign === " " ? 2 : 1);
  const kept = [new Set(), new Set()];
  const keep = (i, j) => {
    kept[0].add(i);
    kept[1].add(j);
  };
  let from = 0;
  while (from < before.length && from < after.length && same(from, from)) {
    keep(from, from);
    from += 1;
  }
  let n = before.length;
  let m = after.length;
  while (n > from && m > from && same(n - 1, m - 1)) {
    n -= 1;
    m -= 1;
    keep(n, m);
  }
  // A window this big is not compared exactly: all of it counts as changed, which only widens
  // what may block. It keeps the job from running out of memory on a diff of many short lines.
  if ((n - from) * (m - from) > MAX_COMPARED_CELLS) return kept;
  const width = m - from + 1;
  const best = new Uint32Array((n - from + 1) * width);
  const at = (i, j) => (i - from) * width + (j - from);
  for (let i = n - 1; i >= from; i -= 1) {
    for (let j = m - 1; j >= from; j -= 1) {
      const skip = Math.max(best[at(i + 1, j)], best[at(i, j + 1)]);
      best[at(i, j)] = same(i, j) ? Math.max(skip, best[at(i + 1, j + 1)] + weight(i)) : skip;
    }
  }
  let i = from;
  let j = from;
  while (i < n && j < m) {
    if (same(i, j) && best[at(i, j)] === best[at(i + 1, j + 1)] + weight(i)) {
      keep(i, j);
      i += 1;
      j += 1;
    } else if (best[at(i, j)] === best[at(i + 1, j)]) i += 1;
    else j += 1;
  }
  return kept;
}

/** What identifies a file beside its lines: names, mode and, without lines, the blob ids. */
const fileMeta = (file) =>
  JSON.stringify([
    file.oldPath,
    file.lines.length
      ? file.meta.filter((row) => !/^(index|similarity|dissimilarity) /.test(row))
      : file.meta,
  ]);

/**
 * What changed in the pull request's own diff between two heads. Both diffs are against the base,
 * so lines that came in with a merge of the base are in neither.
 * @returns {{ changed: Set<object>, withdrawn: object[], same: boolean }} `changed` holds the
 *   added and removed lines of `after` that `before` did not hold; `withdrawn` the lines `before`
 *   added that are gone again.
 */
export function changedSince(before, after) {
  const changed = new Set();
  const withdrawn = [];
  let same = before.length === after.length;
  const earlier = new Map(before.map((file) => [file.path, file]));
  const takeBack = (file, line) => {
    same = false;
    if (line.sign === "+") withdrawn.push({ ...line, sign: "-", file: file.path, gone: true });
  };
  for (const file of after) {
    const old = earlier.get(file.path);
    earlier.delete(file.path);
    if (!old || fileMeta(old) !== fileMeta(file)) same = false;
    const [oldKept, newKept] = sharedLines(old?.lines ?? [], file.lines);
    file.lines.forEach((line, i) => {
      if (line.sign !== " " && !newKept.has(i)) changed.add(line);
    });
    old?.lines.forEach((line, i) => {
      if (line.sign !== " " && !oldKept.has(i)) takeBack(old, line);
    });
  }
  for (const file of earlier.values()) {
    for (const line of file.lines) if (line.sign !== " ") takeBack(file, line);
  }
  return { changed, withdrawn, same: same && changed.size === 0 };
}

/** The diff as the reviewer reads it: every line with its number, `*` on what changed. */
export function numberedDiff(files, changed) {
  return files
    .map((file) =>
      [
        `diff --git a/${file.oldPath} b/${file.path}`,
        ...file.meta,
        ...file.lines.map((l) => `${changed?.has(l) ? "*" : ""}${l.sign} ${l.line}|${l.text}`),
      ].join("\n"),
    )
    .join("\n");
}

const SIGNS = { added: "+", removed: "-" };
const word = (value) => (typeof value === "string" ? value.trim() : "");

const MARKERS = /BEGIN FINDINGS|END FINDINGS|^\s*VERDICT:/im;
const PROOF_FIELDS = ["text", "input", "expected", "actual"];

/**
 * The proof check. No code of the pull request and no command the model wrote is ever run: the
 * finding must point at a real added or removed line and say how to reproduce it.
 * @param {object} finding
 * @param {{ files: object[], since: ReturnType<typeof changedSince> | null }} diff `since` is null
 *   when the whole diff is under review
 * @returns {string | null} why it is only a comment, or null when it blocks
 */
export function whyOnlyComment(finding, { files, since }) {
  const named = files.filter((f) => f.path === finding.file || f.oldPath === finding.file);
  const gone = since?.withdrawn.filter((l) => l.file === finding.file) ?? [];
  if (named.length === 0 && gone.length === 0) return "the file is not in the diff";
  const sign = SIGNS[finding.side];
  if (!sign) return "the side is not added or removed";
  const there = [...named.flatMap((f) => f.lines), ...gone].filter(
    (l) => l.sign === sign && l.line === Number(finding.line),
  );
  if (there.length === 0) return `no ${finding.side} line ${finding.line} in that file`;
  const quoted = word(finding.text);
  const hits = there.filter((l) => {
    const text = l.text.trim();
    return text && (quoted === text || quoted === `${sign}${l.text}`.trim());
  });
  if (hits.length === 0) return "the line text does not match";
  // Text the diff's author wrote must not pass for the proof by looking like the answer's own block.
  if (MARKERS.test(PROOF_FIELDS.map((key) => String(finding[key] ?? "")).join("\n"))) {
    return "the proof quotes the markers of the answer";
  }
  const [input, expected, actual] = [finding.input, finding.expected, finding.actual].map(word);
  if (!input || !expected || !actual) return "no reproduction (input, expected, actual)";
  if (expected === actual) return "expected and actual are the same";
  if (since && !hits.some((l) => l.gone || since.changed.has(l))) {
    return "on a line unchanged since the previous verdict";
  }
  return null;
}

const FINDING_FIELDS = ["title", "file", "side", "text", "input", "expected", "actual"];
/** What stays of a finding when nothing else fits: where it is, so the model can still look. */
const PLACE = { file: 80, side: 8 };

/**
 * A finding as it is kept between rounds: the known fields only, each at most `cap` long. With
 * a `cap` of 0 only the place stays (file, side, line); the rest is left out, not emptied.
 */
export function keptFinding(id, finding, cap = 300) {
  const fields = FINDING_FIELDS.flatMap((key) => {
    const room = cap || PLACE[key];
    return room ? [[key, word(finding[key]).slice(0, Math.max(room, PLACE[key] ?? 0))]] : [];
  });
  return { id, line: Number(finding.line), ...Object.fromEntries(fields) };
}

// ---- which check run is the review's verdict (harness-v2/74) ----
//
// One function for every place that believes a verdict: the review script (`verdicts`, round
// memory), the merge queue's job and the enqueue decision, so they cannot judge differently.
//
// Why a check run alone is no proof: the ruleset's required check is bound to the GitHub Actions
// app, and every workflow with `checks: write` is that app. Any of them can write a check run
// with this name, title and a success, and GitHub files it in the first check suite of the head,
// which is the review workflow's own (scripts/tests/fixtures/review-gate/recorded). So neither the
// app nor the suite tells a verdict from a forgery. Nor does a check run that names the review's
// run in `external_id`: a run's id is public, and the same token can write a later check run that
// cites it and says anything, in its text as well as in its conclusion.
//
// What a pull request cannot write is another run's own log. The review runs on
// `pull_request_target`, from the base branch, so a pull request cannot change the file that
// judges it, and the script prints the id of the one check run it wrote (`verdict-check-run: <id>`)
// into the log of its job. A check run is the verdict of a run only when:
//
//   - the run is of `.github/workflows/non-claude-review.yml`, on the `pull_request_target` event,
//     on this very head (the run's head_sha is the pull request's head),
//   - the check run names that run in `external_id`, and
//   - the log of that run's `review` job names exactly that check run, and no other.
//
// Of the verdicts of a head, the latest run's counts. The head passes only when that run ended in
// `success` and so did its verdict. A forged check run, early or late, citing a run or not, is
// never the verdict of any run, and cannot make a run succeed.
//
// One exception, Nicklas's word at the round limit. The run that reached the limit wrote a verdict
// of its own that says so (its round state, a blocking finding open after the last round) and
// ended without success. Nothing a check run says lifts it: the caller looks for his word itself
// (`passes`), counted from the head's first verdict.

export const CHECK_NAME = "non-claude-review";
export const REVIEW_WORKFLOW_FILE = "non-claude-review.yml";
export const REVIEW_WORKFLOW_PATH = `.github/workflows/${REVIEW_WORKFLOW_FILE}`;
export const REVIEW_EVENT = "pull_request_target";
export const REVIEW_JOB = "review";
export const STATE_LINE = "review-state: ";
/** What the script prints, in the log of the job that wrote a verdict, ahead of anything else. */
export const LOG_LINE = "verdict-check-run: ";
/** The summary of a verdict at the round limit begins with this. */
export const LIMIT_SUMMARY = "Round limit reached: ";

const str = (value) => String(value ?? "");
const byCreated = (a, b) => str(a.created_at).localeCompare(str(b.created_at)) || a.id - b.id;
export const byCompleted = (a, b) =>
  str(a.completed_at).localeCompare(str(b.completed_at)) || a.id - b.id;

/** The round state on the first line of a verdict's text, or null. */
export function readState(output) {
  const first = str(output).split("\n", 1)[0];
  if (!first.startsWith(STATE_LINE)) return null;
  try {
    return JSON.parse(first.slice(STATE_LINE.length));
  } catch {
    return null;
  }
}

/**
 * The check run a job log names, or null. Exactly one line counts: a log that names two (text a
 * pull request got the job to print) or none is no proof of any check run.
 */
export function checkIdOfLog(log) {
  const named = [];
  for (const line of str(log).split("\n")) {
    // A timestamp, then what the script printed; colour codes are not part of it.
    // biome-ignore lint/suspicious/noControlCharactersInRegex: the escape character of a colour code
    const plain = line.replace(/\u001b\[[0-9;]*m/g, "").trimEnd();
    const match = new RegExp(`^\\S+Z ${LOG_LINE}(\\d+)$`).exec(plain);
    if (match) named.push(match[1]);
  }
  return named.length === 1 ? named[0] : null;
}

/**
 * The log of the `review` job of one run, through `gh` (the arguments after `gh api`). Null when
 * it cannot be read: a verdict that cannot be tied to a log is not believed.
 */
export function readRunLog(gh, repo, runId) {
  try {
    const { jobs } = JSON.parse(gh([`repos/${repo}/actions/runs/${runId}/jobs`]));
    const job = (jobs ?? []).find((candidate) => candidate.name === REVIEW_JOB);
    if (!job) return null;
    return gh(["--allow-escape-sequences", `repos/${repo}/actions/jobs/${job.id}/logs`]);
  } catch {
    return null;
  }
}

/** A check run shaped like a verdict: the name, the title and the app. Whose it is, is not known. */
const looksLikeVerdict = (check) =>
  check.app?.slug === "github-actions" &&
  check.name === CHECK_NAME &&
  check.output?.title === CHECK_NAME;

/**
 * The runs with `verdict_check_id` set: the check run their own log names, for the runs a check
 * run cites. Other runs are left alone, so no log is read that nothing points to.
 * @param {(runId: number | string) => string | null} readLog
 */
export function withVerdictIds(workflowRuns, checkRuns, readLog) {
  const cited = new Set(checkRuns.filter(looksLikeVerdict).map((check) => str(check.external_id)));
  return workflowRuns.map((run) =>
    cited.has(str(run.id)) && run.verdict_check_id === undefined
      ? { ...run, verdict_check_id: checkIdOfLog(readLog(run.id)) }
      : run,
  );
}

/** The runs of the review workflow that judged this head, oldest first. */
export function reviewRunsOf(workflowRuns, sha) {
  return workflowRuns
    .filter(
      (run) =>
        run.event === REVIEW_EVENT &&
        str(run.path).split("@")[0] === REVIEW_WORKFLOW_PATH &&
        run.head_sha === sha,
    )
    .sort(byCreated);
}

/**
 * The check runs that are a run's own verdict, oldest first. Their conclusion is not looked at.
 * `workflowRuns` must carry `verdict_check_id` (`withVerdictIds`); without it nothing counts.
 */
export function verdictsOf(checkRuns, workflowRuns, sha) {
  const named = new Map(
    reviewRunsOf(workflowRuns, sha).map((run) => [str(run.id), str(run.verdict_check_id)]),
  );
  return checkRuns
    .filter(
      (check) =>
        looksLikeVerdict(check) &&
        named.has(str(check.external_id)) &&
        named.get(str(check.external_id)) === str(check.id),
    )
    .sort(byCompleted);
}

/**
 * What the head's verdict is: the latest review run on the head and the verdict that run wrote, or
 * null when either is missing.
 * @returns {null | {
 *   run: object, check: object, state: object | null, after: string,
 *   passed: boolean, lifted: boolean,
 * }}
 *   `passed`: the run succeeded and so did its verdict. `lifted`: the run stopped at the round
 *   limit; only Nicklas's word takes the head further, and that word is for the caller to see,
 *   see `passes`. `after`: when a word of his counts from: the head's first verdict at the limit,
 *   this verdict otherwise.
 */
export function judgeReview({ checkRuns, workflowRuns, sha }) {
  const run = reviewRunsOf(workflowRuns, sha).at(-1);
  if (!run) return null;
  const all = verdictsOf(checkRuns, workflowRuns, sha);
  const check = all.filter((candidate) => str(candidate.external_id) === str(run.id)).at(-1);
  if (!check) return null;
  const state = readState(check.output.text);
  const ended = Boolean(run.conclusion) && run.conclusion !== "success";
  // The run's own verdict says it is at the limit: a blocking finding open after the last round.
  const lifted =
    ended &&
    check.conclusion !== "success" &&
    Number(state?.round) >= MAX_ROUNDS &&
    Array.isArray(state?.open) &&
    state.open.length > 0;
  return {
    run,
    check,
    state,
    after: lifted ? all[0].completed_at : check.completed_at,
    passed: check.conclusion === "success" && run.conclusion === "success",
    lifted,
  };
}

/** True when the head may pass. `wordSaid` is asked only for a head at the round limit. */
export function passes(judgement, wordSaid = () => false) {
  if (!judgement) return false;
  return judgement.passed || (judgement.lifted && wordSaid(judgement) === true);
}
