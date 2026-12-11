/**
 * Does a pull request need Nicklas's `merge <n>`? (sam-03). Facts in, one answer out: no I/O, no
 * clock, no environment. The caller reads every fact itself. When in doubt the answer is yes; only
 * an accepted Risk with no trigger and no doubt gives no.
 */
import {
  DOCUMENTED_TRIGGERS,
  NO_TRIGGER_AREAS,
  README,
  RENDERS_TO_A_USER,
  TEST_PATHS,
  type Trigger,
  type TriggerId,
  USER_FACING,
} from "./triggers.js";

/** The Risk rule, as `WORKFLOW.md` words it. */
export const RISK_RULE = "A missing line, or `high`, makes the pull request attention.";
/** The Risk values that are not attention, in the order `WORKFLOW.md` names them. */
export const ACCEPTED_RISKS: readonly string[] = ["low", "normal"];
/** What is no trigger, as `WORKFLOW.md` words it. */
export const NO_TRIGGER_RULE = "Hooks, agent files, ADRs and docs are no trigger";
/** The doubt rule, as `WORKFLOW.md` words it. */
export const DOUBT_RULE = "When unsure, ask Nicklas; do not auto-merge.";

/** The ticket statuses a caller may pass (`factory.config.json` `tracker.statuses`). */
const STATUSES = [
  "triage",
  "draft",
  "ready",
  "in-progress",
  "built",
  "merged",
  "needs-decision",
  "canceled",
];
const MAX_ROUNDS = 3;
const FLAGGED_NUMBER = 676;
const FLAG_LABEL = "needs-nicklas";
const DECIDED_HEADING = /^ {0,3}##[ \t]+decided[ \t]+by[ \t]+nicklas[ \t]*$/i;

export interface PullRequestFacts {
  /** Every changed path, rename sources included, relative to the repository root. Required. */
  readonly changedPaths: readonly string[];
  readonly labels?: readonly string[] | null;
  /** The ticket's Risk. Missing is attention, as the Risk rule says. */
  readonly ticketRisk?: string | null;
  readonly ticketStatus?: string | null;
  /** Review rounds with a usable verdict so far. */
  readonly reviewRounds?: number | null;
  readonly number?: number | null;
  /** The pull request description. */
  readonly description?: string | null;
}

export interface Reason {
  readonly trigger: TriggerId | "risk" | "doubt";
  /** The documented wording of the rule that matched. */
  readonly phrase: string;
  /** What matched: a path, or the fact. */
  readonly detail: string;
}

export interface Answer {
  readonly attention: boolean;
  readonly reasons: readonly Reason[];
}

const matches = (patterns: readonly RegExp[], path: string): boolean =>
  patterns.some((pattern) => pattern.test(path));

/** The path relative to the repository root, or null when it cannot be judged. */
function normalisePath(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  // biome-ignore lint/suspicious/noControlCharactersInRegex: a control character makes a path unjudgeable.
  if (/[\u0000-\u001f\u007f-\u009f]/.test(raw)) return null;
  const path = raw.trim().replace(/\\/g, "/");
  // A drive letter or a UNC path (two leading separators) is absolute, not relative to the root.
  if (/^[a-z]:/i.test(path) || path.startsWith("//")) return null;
  const segments: string[] = [];
  for (const segment of path.split("/")) {
    if (segment === "" || segment === ".") continue;
    if (segment === "..") {
      if (segments.pop() === undefined) return null;
    } else {
      segments.push(segment);
    }
  }
  return segments.length > 0 ? segments.join("/") : null;
}

/** Whether a path (lower case) is this trigger. */
function judgePath(path: string, trigger: Trigger): boolean {
  if (matches(trigger.paths, path)) return true;
  const ordinary = !matches(TEST_PATHS, path) && !matches(NO_TRIGGER_AREAS, path);
  if (ordinary && matches(trigger.named, path)) return true;
  return (
    trigger.id === "copy-design" &&
    matches(USER_FACING, path) &&
    !matches(TEST_PATHS, path) &&
    !README.test(path)
  );
}

/** Whether a path (lower case) may hold user-facing copy or design where none is known to live. */
function isDoubtfulPath(path: string): boolean {
  return (
    !matches(USER_FACING, path) &&
    !matches(TEST_PATHS, path) &&
    !matches(NO_TRIGGER_AREAS, path) &&
    matches(RENDERS_TO_A_USER, path)
  );
}

/** The description without fenced code and HTML comments, as `enqueue-decision.mjs` reads it. */
function visibleLines(text: string): string[] {
  const lines: string[] = [];
  let fence: string | null = null;
  for (const line of text
    .replace(/\r\n?/g, "\n")
    .replace(/<!--[\s\S]*?(-->|$)/g, "")
    .split("\n")) {
    const mark = /^ {0,3}(`{3,}|~{3,})/.exec(line)?.[1];
    if (mark) {
      if (fence === null) fence = mark;
      else if (mark[0] === fence[0] && mark.length >= fence.length) fence = null;
    } else if (fence === null) {
      lines.push(line);
    }
  }
  return lines;
}

const isWholeNumber = (value: unknown): value is number =>
  typeof value === "number" && Number.isInteger(value) && value >= 0;
const given = (value: unknown): boolean => value !== undefined && value !== null;
const clean = (value: string): string => value.trim().toLowerCase();

/** Yes or no, with every reason: documented triggers in list order, then the Risk rule, then doubt. */
export function needsAttention(pr: PullRequestFacts): Answer {
  const found = new Map<string, Reason[]>();
  const add = (trigger: Reason["trigger"], phrase: string, detail: string): void => {
    found.set(trigger, [...(found.get(trigger) ?? []), { trigger, phrase, detail }]);
  };
  const phraseOf = (id: TriggerId): string =>
    DOCUMENTED_TRIGGERS.find((trigger) => trigger.id === id)?.phrase ?? id;
  const doubt = (detail: string): void => add("doubt", DOUBT_RULE, detail);

  if (typeof pr !== "object" || pr === null) {
    doubt("the facts are not an object");
    return answer(found);
  }

  const paths: string[] = [];
  if (!Array.isArray(pr.changedPaths)) doubt("the changed paths are not a list");
  else if (pr.changedPaths.length === 0) doubt("no changed paths");
  else {
    for (const raw of pr.changedPaths) {
      const path = normalisePath(raw);
      if (path === null) doubt(`a path that cannot be judged: ${JSON.stringify(raw)}`);
      else if (!paths.some((seen) => seen.toLowerCase() === path.toLowerCase())) paths.push(path);
    }
  }
  for (const trigger of DOCUMENTED_TRIGGERS) {
    for (const path of paths) {
      if (judgePath(path.toLowerCase(), trigger)) add(trigger.id, trigger.phrase, path);
    }
  }
  for (const path of paths) {
    if (isDoubtfulPath(path.toLowerCase())) doubt(`may hold user-facing copy or design: ${path}`);
  }

  if (given(pr.ticketStatus)) {
    if (typeof pr.ticketStatus !== "string" || !STATUSES.includes(clean(pr.ticketStatus))) {
      doubt(`an unknown ticket status: ${JSON.stringify(pr.ticketStatus)}`);
    } else if (clean(pr.ticketStatus) === "needs-decision") {
      add("needs-decision", phraseOf("needs-decision"), "ticket status needs-decision");
    }
  }

  if (given(pr.reviewRounds)) {
    if (!isWholeNumber(pr.reviewRounds))
      doubt(`review rounds that cannot be counted: ${JSON.stringify(pr.reviewRounds)}`);
    else if (pr.reviewRounds > MAX_ROUNDS) {
      add("review-rounds", phraseOf("review-rounds"), `${pr.reviewRounds} review rounds`);
    }
  }

  if (given(pr.description)) {
    if (typeof pr.description !== "string") doubt("a description that is not text");
    else if (visibleLines(pr.description).some((line) => DECIDED_HEADING.test(line))) {
      add(
        "decided-by-nicklas",
        phraseOf("decided-by-nicklas"),
        "the description has a ## Decided by Nicklas section",
      );
    }
  }

  if (given(pr.number)) {
    if (!isWholeNumber(pr.number))
      doubt(`a pull request number that is not a whole number: ${JSON.stringify(pr.number)}`);
    else if (pr.number === FLAGGED_NUMBER)
      add("flagged", phraseOf("flagged"), `pull request #${FLAGGED_NUMBER}`);
  }
  if (given(pr.labels)) {
    if (!Array.isArray(pr.labels) || pr.labels.some((label) => typeof label !== "string")) {
      doubt("labels that are not a list of text");
    } else if (pr.labels.some((label) => clean(label) === FLAG_LABEL)) {
      add("flagged", phraseOf("flagged"), `label ${FLAG_LABEL}`);
    }
  }

  const risk = typeof pr.ticketRisk === "string" ? clean(pr.ticketRisk) : "";
  if (!ACCEPTED_RISKS.includes(risk)) {
    add("risk", RISK_RULE, risk === "" ? "Risk is missing" : `Risk is ${risk}`);
  }

  return answer(found);
}

function answer(found: Map<string, Reason[]>): Answer {
  const order = [...DOCUMENTED_TRIGGERS.map((trigger) => trigger.id), "risk", "doubt"];
  const reasons = order.flatMap((id) => found.get(id) ?? []);
  return { attention: reasons.length > 0, reasons };
}
