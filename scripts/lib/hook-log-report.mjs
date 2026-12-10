/**
 * The logic of scripts/hook-log-report.mjs (ops/02): which ISO week a line belongs to, which day
 * files to open, how a line is read, and how rows are counted and printed. Reads only the fields
 * `ts`, `hook`, `event`, `verdict` and `ms`; `command` and `reason` are never looked at, so they
 * cannot reach an output.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

const ZONE = "Europe/Copenhagen";
const DAY_MS = 86_400_000;
const VERDICTS = ["allow", "deny", "no-verdict"];

export class UsageError extends Error {}

const copenhagen = new Intl.DateTimeFormat("en-US", {
  timeZone: ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const pad = (n) => String(n).padStart(2, "0");

/** The Copenhagen calendar date of an instant, as `YYYY-MM-DD`. */
export function copenhagenDate(instant) {
  const parts = Object.fromEntries(copenhagen.formatToParts(instant).map((p) => [p.type, p.value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

const toUtcDay = (date) => {
  const [y, m, d] = date.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
};

const fromUtcDay = (ms) => new Date(ms).toISOString().slice(0, 10);

/** `date` moved by whole days (calendar arithmetic, no time zone involved). */
export const addDays = (date, days) => fromUtcDay(toUtcDay(date) + days * DAY_MS);

/** Monday of ISO week 1 of `year`: the week that holds 4 January. */
function firstMonday(year) {
  const jan4 = Date.UTC(year, 0, 4);
  const sinceMonday = (new Date(jan4).getUTCDay() + 6) % 7;
  return fromUtcDay(jan4 - sinceMonday * DAY_MS);
}

/** The ISO week-year and week number of a calendar date. */
export function isoWeekOf(date) {
  const day = toUtcDay(date);
  const sinceMonday = (new Date(day).getUTCDay() + 6) % 7;
  const thursday = day + (3 - sinceMonday) * DAY_MS;
  const year = new Date(thursday).getUTCFullYear();
  const week = Math.floor((thursday - toUtcDay(firstMonday(year))) / (7 * DAY_MS)) + 1;
  return { year, week };
}

export const weekName = ({ year, week }) => `${year}-W${pad(week)}`;

/** `YYYY-Www` to its Monday and Sunday dates; anything that is not a real ISO week is a usage error. */
export function parseWeek(text) {
  const match = /^(\d{4})-W(\d{2})$/.exec(text);
  if (match) {
    const year = Number(match[1]);
    const week = Number(match[2]);
    if (week >= 1) {
      const from = addDays(firstMonday(year), (week - 1) * 7);
      if (isoWeekOf(from).year === year) {
        return { name: weekName({ year, week }), from, to: addDays(from, 6) };
      }
    }
  }
  throw new UsageError(`--week takes an ISO week like 2026-W50, not "${text}"`);
}

/** The last full ISO week before `now`, by the Copenhagen date. */
export function lastFullWeek(now) {
  return parseWeek(weekName(isoWeekOf(addDays(copenhagenDate(now), -7))));
}

/** The day files that can hold the week: its seven days and one day either side. */
export function dayFiles(week) {
  const files = [];
  for (let offset = -1; offset <= 7; offset++) {
    files.push(`${addDays(week.from, offset)}.jsonl`);
  }
  return files;
}

/** A parsed line as `{ date, hook, event, verdict, ms }`, or null when it is not a verdict line. */
function readLine(text) {
  let record;
  try {
    record = JSON.parse(text);
  } catch {
    return null;
  }
  if (record === null || typeof record !== "object" || Array.isArray(record)) {
    return null;
  }
  const at = typeof record.ts === "string" ? new Date(record.ts) : null;
  if (!at || Number.isNaN(at.getTime())) {
    return null;
  }
  if (typeof record.hook !== "string" || record.hook === "" || !VERDICTS.includes(record.verdict)) {
    return null;
  }
  const timed = typeof record.ms === "number" && Number.isFinite(record.ms) && record.ms >= 0;
  return {
    date: copenhagenDate(at),
    hook: record.hook,
    event: typeof record.event === "string" && record.event !== "" ? record.event : null,
    verdict: record.verdict,
    ms: timed ? record.ms : null,
  };
}

/** Nearest rank: the value at rank ceil(p/100 * n) of the sorted values, or null with none. */
export function nearestRank(values, p) {
  if (values.length === 0) {
    return null;
  }
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.max(1, Math.ceil((p / 100) * sorted.length)) - 1];
}

/** Reads the week's day files in `dir`; returns the rows and the lines that could not be read. */
export function readWeek(dir, week) {
  const groups = new Map();
  const unreadable = [];
  let lines = 0;
  for (const file of dayFiles(week)) {
    let body;
    try {
      body = readFileSync(join(dir, file), "utf8");
    } catch (error) {
      if (error.code === "ENOENT" || error.code === "ENOTDIR") {
        continue;
      }
      throw error;
    }
    const all = body.split(/\r?\n/);
    if (all.at(-1) === "") {
      all.pop();
    }
    all.forEach((text, index) => {
      const entry = readLine(text);
      if (!entry) {
        unreadable.push({ file, line: index + 1 });
        return;
      }
      if (entry.date < week.from || entry.date > week.to) {
        return;
      }
      lines++;
      const key = JSON.stringify([entry.hook, entry.event]);
      const group = groups.get(key) ?? {
        hook: entry.hook,
        event: entry.event,
        counts: {},
        times: [],
      };
      group.counts[entry.verdict] = (group.counts[entry.verdict] ?? 0) + 1;
      if (entry.verdict !== "no-verdict" && entry.ms !== null) {
        group.times.push(entry.ms);
      }
      groups.set(key, group);
    });
  }
  const byName = (a, b) => a.localeCompare(b, "en");
  const rows = [...groups.values()]
    .map((g) => ({
      hook: g.hook,
      event: g.event,
      allow: g.counts.allow ?? 0,
      deny: g.counts.deny ?? 0,
      noVerdict: g.counts["no-verdict"] ?? 0,
      medianMs: nearestRank(g.times, 50),
      p95Ms: nearestRank(g.times, 95),
    }))
    .sort((a, b) => byName(a.hook, b.hook) || byName(a.event ?? "", b.event ?? ""));
  return { rows, unreadable, lines };
}

/** Left-aligned name columns, right-aligned number columns; two spaces between. */
const table = (rows) => {
  const widths = rows[0].map((_, i) => Math.max(...rows.map((r) => r[i].length)));
  return rows.map((r) =>
    r
      .map((cell, i) => (i < 2 ? cell.padEnd(widths[i]) : cell.padStart(widths[i])))
      .join("  ")
      .trimEnd(),
  );
};

/** The report as text: a table, or the reason there is none, then every unreadable line. */
export function renderText(report) {
  const out = [`Hook log ${report.week} (${report.from} to ${report.to}) in ${report.dir}`];
  if (report.noData) {
    out.push(
      report.folderFound
        ? `No hook verdicts in ${report.week}.`
        : `No Hook log folder at ${report.dir}, so no hook verdicts in ${report.week}.`,
    );
  } else {
    const ms = (n) => (n === null ? "-" : String(n));
    out.push(
      "",
      ...table([
        ["hook", "event", "allow", "deny", "no-verdict", "median ms", "p95 ms"],
        ...report.rows.map((r) => [
          r.hook,
          r.event ?? "-",
          String(r.allow),
          String(r.deny),
          String(r.noVerdict),
          ms(r.medianMs),
          ms(r.p95Ms),
        ]),
      ]),
    );
  }
  if (report.unreadable.length > 0) {
    const n = report.unreadable.length;
    out.push("", `${n} unreadable ${n === 1 ? "line" : "lines"}:`);
    out.push(...report.unreadable.map((u) => `  ${u.file}:${u.line}`));
  }
  return out.join("\n");
}
