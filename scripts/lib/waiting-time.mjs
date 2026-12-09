/**
 * Waiting time (slack-bot/02): from what GitHub, T3 and the ticket history said, the matters that
 * waited on Nicklas and their median. Pure; `scripts/waiting-time.mjs` does the reading.
 *
 * A matter is { source, id, start, end } in milliseconds. `end` null means it is still open;
 * `start` null means no start could be found, and `reason` says why.
 */
import { createHash } from "node:crypto";

export const SOURCES = ["merges", "questions", "needs-decision"];

const HOUR = 3_600_000;
const ZONE = "Europe/Lisbon";

const wallClock = new Intl.DateTimeFormat("en-CA", {
  timeZone: ZONE,
  hourCycle: "h23",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});

function offsetAt(instant) {
  const part = Object.fromEntries(wallClock.formatToParts(instant).map((p) => [p.type, p.value]));
  const wall = Date.UTC(part.year, part.month - 1, part.day, part.hour, part.minute, part.second);
  return wall - instant;
}

function midnight(day) {
  return day - offsetAt(day - offsetAt(day));
}

/** The seven whole days from `date` (YYYY-MM-DD), or null when that is no date. */
export function week(date) {
  const day = /^\d{4}-\d{2}-\d{2}$/.test(date ?? "") ? Date.parse(`${date}T00:00:00Z`) : Number.NaN;
  if (Number.isNaN(day) || new Date(day).toISOString().slice(0, 10) !== date) return null;
  const after = day + 7 * 24 * HOUR;
  return {
    from: midnight(day),
    to: midnight(after),
    first: date,
    last: new Date(after - 24 * HOUR).toISOString().slice(0, 10),
  };
}

export function requiredChecks(rules) {
  return rules
    .filter((rule) => rule.type === "required_status_checks")
    .flatMap((rule) => rule.parameters.required_status_checks);
}

/**
 * A merged pull request waited from the moment the last required check first succeeded on the
 * merged head. Runs on other commits (an earlier head, the merge queue) say nothing about it.
 */
export function mergeMatter(pull, required, checkRuns, statuses) {
  const merged = Date.parse(pull.merged_at);
  const missing = [];
  let start = 0;
  for (const { context, integration_id: app } of required) {
    const successes = [
      ...checkRuns
        .filter((run) => run.head_sha === pull.head.sha && run.name === context)
        .filter((run) => run.conclusion === "success" && (app == null || run.app?.id === app))
        .map((run) => Date.parse(run.completed_at)),
      ...statuses
        .filter((status) => status.context === context && status.state === "success")
        .map((status) => Date.parse(status.created_at)),
    ].filter((at) => at <= merged);
    if (successes.length === 0) missing.push(context);
    else start = Math.max(start, Math.min(...successes));
  }
  const matter = { source: "merges", id: `#${pull.number}`, end: merged };
  if (missing.length === 0) return { ...matter, start };
  const reason = `${missing.join(", ")} did not succeed on the merged head before the merge`;
  return { ...matter, start: null, reason };
}

/** Every `ask` step of a run is a Question. One left unanswered stops waiting when its run ends. */
export function questionMatters({ run, steps }) {
  return steps
    .filter((step) => step.kind === "ask")
    .map((step) => {
      const ended = step.endedAt ?? run.endedAt;
      const matter = {
        source: "questions",
        id: `${run.runId}/${step.name}`,
        pull: /^merge-(\d+)$/.exec(step.name)?.[1],
        start: step.startedAt ? Date.parse(step.startedAt) : null,
        end: ended ? Date.parse(ended) : null,
      };
      if (matter.start === null) matter.reason = "the run has no time for when it was asked";
      return matter;
    });
}

/** Two merge Questions for one pull request are one matter, from the first asked to the last. */
function joinByPull(questions) {
  const joined = new Map();
  for (const next of [...questions].sort((a, b) => a.start - b.start)) {
    const key = next.pull ?? next.id;
    const first = joined.get(key);
    if (!first) joined.set(key, { ...next });
    else if (first.end !== null)
      first.end = next.end === null ? null : Math.max(first.end, next.end);
  }
  return [...joined.values()];
}

/**
 * One matter counts once: a merge Question gives way to its pull request's merge, unless that
 * merge has no start, and then the Question is what measures it.
 */
export function oneMatterEach(merges, questions) {
  const pulls = new Map(merges.map((merge) => [merge.id, merge]));
  const kept = [];
  for (const question of joinByPull(questions)) {
    const merge = pulls.get(`#${question.pull}`);
    if (merge && (merge.start !== null || question.start === null)) continue;
    pulls.delete(`#${question.pull}`);
    kept.push(question);
  }
  return [...pulls.values(), ...kept];
}

/** The first `Status:` line is the ticket's; a later one is prose. */
function status(lines) {
  for (const line of lines) {
    const found = /^Status:\s*(\S+)/.exec(line);
    if (found) return found[1].toLowerCase();
  }
  return undefined;
}

/** The file changes in a patch log with full context and a NUL before each commit's date. */
export function fileChanges(log, side) {
  return log
    .split("\0")
    .slice(1)
    .flatMap((commit) => {
      const at = Date.parse(commit.slice(0, commit.indexOf("\n")));
      return commit
        .split(/^diff --git /m)
        .slice(1)
        .map((diff) => {
          const body = diff.indexOf("\n@@ ");
          const head = body === -1 ? diff : diff.slice(0, body);
          const lines = body === -1 ? [] : diff.slice(body + 1).split("\n");
          const named = (pattern) => pattern.exec(head)?.[1].trimEnd();
          const version = (mark) =>
            status(lines.filter((l) => l[0] === " " || l[0] === mark).map((l) => l.slice(1)));
          return {
            side,
            at,
            from: named(/^rename from (.+)$/m) ?? named(/^--- a\/(.+)$/m),
            to: named(/^rename to (.+)$/m) ?? named(/^\+\+\+ b\/(.+)$/m),
            before: version("-"),
            after: version("+"),
          };
        });
    });
}

/** `<effort>/NN`, never words from the file name: the output may hold ids and hours only. */
function ticketRef(path) {
  const [, root, effort, name] = /^(.+?)\/([^/]+)\/issues\/([^/]+)\.md$/.exec(path);
  const space = root === "product/specs" ? "product/" : "";
  const number = /^(\d{1,3})-/.exec(name)?.[1];
  if (number) return `${space}${effort}/${number}`;
  const date = /^\d{4}-\d{2}-\d{2}/.exec(name)?.[0] ?? "";
  return `${space}${effort}/${date}#${createHash("sha1").update(name).digest("hex").slice(0, 6)}`;
}

/**
 * Follows each ticket file through copies from `.scratch/` to `tracker/` and through renames.
 * A removal counts only when no copy of the ticket is left.
 */
function ticketFiles(changes) {
  const named = new Map();
  const tickets = new Set();
  const name = (path) => path.replace(/^\.scratch\//, "tracker/");
  for (const change of [...changes].sort((a, b) => a.at - b.at)) {
    const { side, at, from, to, before, after } = change;
    if (!from && !to) continue;
    const ticket = named.get(name(from ?? to)) ?? { copies: new Set(), seen: [] };
    tickets.add(ticket);
    if (from) {
      ticket.copies.delete(`${side}:${from}`);
      if (to && to !== from) named.delete(name(from));
    }
    ticket.path = to ?? from;
    named.set(name(ticket.path), ticket);
    if (to) ticket.copies.add(`${side}:${to}`);
    const needs = after === "needs-decision";
    const was = before === "needs-decision";
    if (to && after && before !== after) ticket.seen.push({ side, at, needs, was });
    if (!to && ticket.copies.size === 0) ticket.seen.push({ side, at, removed: true });
  }
  return [...tickets];
}

function issueEvents({ timelineItems, closedAt }) {
  const side = "issue";
  const events = timelineItems.nodes.map((event) => ({
    side,
    at: Date.parse(event.createdAt),
    needs: event.status?.toLowerCase() === "needs decision",
    was: event.previousStatus?.toLowerCase() === "needs decision",
  }));
  if (closedAt) events.push({ side, at: Date.parse(closedAt) });
  return events;
}

/** Each stretch in Needs decision is one matter, wherever its two ends were recorded. */
function stretches(id, seen) {
  const matters = [];
  const matter = (start, end) => ({ source: "needs-decision", id, start, end });
  let since = null;
  let leftOn = null;
  for (const event of [...seen].sort((a, b) => a.at - b.at)) {
    if (event.needs) since ??= event.at;
    else if (since !== null) {
      matters.push(matter(since, event.at));
      since = null;
      leftOn = event.side;
    } else if (event.was && (leftOn === null || leftOn === event.side)) {
      const reason = "it left Needs decision, but nothing records when it was set";
      matters.push({ ...matter(null, event.at), reason });
    }
  }
  if (since !== null) matters.push(matter(since, null));
  return matters;
}

/** `map` is repo-boundary/13's list, old reference to issue number. */
export function needsDecisionMatters({ changes, issues, map }) {
  const tickets = new Map();
  const add = (key, id, seen) => {
    const ticket = tickets.get(key) ?? { id, seen: [] };
    ticket.seen.push(...seen);
    tickets.set(key, ticket);
  };
  for (const file of ticketFiles(changes)) {
    const ref = ticketRef(file.path);
    // A mapped ticket's file goes away because it became an issue, which is not an end.
    if (ref in map)
      add(
        ref,
        ref,
        file.seen.filter((event) => !event.removed),
      );
    else add(file, ref, file.seen);
  }
  const refs = new Map(Object.entries(map).map(([ref, number]) => [number, ref]));
  for (const issue of issues) {
    const id = refs.get(issue.number) ?? `#${issue.number}`;
    add(id, id, issueEvents(issue));
  }
  return [...tickets.values()].flatMap(({ id, seen }) => stretches(id, seen));
}

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  if (sorted.length === 0) return null;
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

const stamp = (at) => new Date(at).toISOString().replace(/\.\d{3}Z$/, "Z");

/**
 * A matter belongs to the week when it ended inside it, or began before it ended and is still
 * open; an open one counts up to `now`.
 */
export function report(matters, { from, to, first, last }, now, used) {
  const inWeek = matters
    .filter((m) => (m.end === null ? !(m.start >= to) : m.end >= from && m.end < to))
    .sort(
      (a, b) =>
        SOURCES.indexOf(a.source) - SOURCES.indexOf(b.source) || a.start - b.start || a.end - b.end,
    );
  const measured = inWeek.filter((m) => m.start !== null);
  const hours = (m) => ((m.end ?? now) - m.start) / HOUR;
  const middle = median(measured.map(hours));
  const count = (list, source) => list.filter((m) => m.source === source).length;
  const leftOut = SOURCES.filter((source) => !used.includes(source));
  const row = (cells) => cells.join("  ");
  return [
    `Waiting time ${first} to ${last} (${ZONE}), measured ${stamp(now)}`,
    row(["source", "id", "start", "end", "hours"]),
    ...measured.map((m) =>
      row([
        m.source,
        m.id,
        stamp(m.start),
        m.end === null ? `${stamp(now)} (open)` : stamp(m.end),
        hours(m).toFixed(2),
      ]),
    ),
    "",
    `median hours: ${middle === null ? "none" : middle.toFixed(2)} (${measured.length} matters)`,
    ...used.map(
      (source) =>
        `${source}: ${count(measured, source)} measured, ` +
        `${count(inWeek, source) - count(measured, source)} not measured`,
    ),
    `sources used: ${used.join(", ") || "none"}`,
    `sources left out: ${leftOut.join(", ") || "none"}`,
    "",
    "not measured:",
    ...inWeek.filter((m) => m.start === null).map((m) => row([m.source, m.id, m.reason])),
  ];
}
