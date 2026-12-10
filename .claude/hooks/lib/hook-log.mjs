// The Hook log (ops/01): one JSON line per hook verdict, in a folder on this machine that no
// checkout holds and git never sees. The ratchet runner, the Holdout guard and the guard files check
// call `record`; none of them may change its answer because of it, so every error here is swallowed.
//
// Folder: ~/.kc/hook-log/, or $KC_HOOK_LOG_DIR. One file per Copenhagen day, `<YYYY-MM-DD>.jsonl`,
// whatever zone the machine is in. The first write of a day removes day files more than 30 days
// old (day 30 is kept). A hook loads this module with a dynamic import() inside its own try, apart
// from its other modules, so a missing or broken file is no failure of the hook.
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
} from "node:fs";
import { homedir, hostname } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

// <root>/.claude/hooks/lib/hook-log.mjs
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const KEEP_DAYS = 30;
const DAY_FILE = /^(\d{4})-(\d{2})-(\d{2})\.jsonl$/;

let copenhagen;
let checkout;

/** The Copenhagen day and the ISO time with that zone's offset, for one instant. */
function clock(now) {
  copenhagen ??= new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Copenhagen",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
    timeZoneName: "longOffset",
  });
  const at = Object.fromEntries(copenhagen.formatToParts(now).map((p) => [p.type, p.value]));
  const day = `${at.year}-${at.month}-${at.day}`;
  const ms = String(now.getUTCMilliseconds()).padStart(3, "0");
  const time = `${at.hour}:${at.minute}:${at.second}.${ms}${at.timeZoneName.replace("GMT", "")}`;
  return { day, ts: `${day}T${time}` };
}

const dayNumber = (year, month, day) => Date.UTC(year, month - 1, day) / 86_400_000;

function prune(dir, today) {
  const [year, month, day] = today.split("-").map(Number);
  for (const name of readdirSync(dir)) {
    const [, y, m, d] = DAY_FILE.exec(name) ?? [];
    if (y && dayNumber(year, month, day) - dayNumber(+y, +m, +d) > KEEP_DAYS) {
      rmSync(join(dir, name), { force: true });
    }
  }
}

/**
 * The main checkout, read from `<root>/.git` and no process: a folder means this is the main
 * checkout, a file `gitdir: <main>/.git/worktrees/<name>` names it, anything else (also a pipe or a
 * device, which is never read) leaves it empty.
 */
function mainCheckout() {
  try {
    const dotGit = join(ROOT, ".git");
    const kind = statSync(dotGit);
    if (kind.isDirectory()) {
      return ROOT;
    }
    // Reading a named pipe with no writer never returns: only a plain file is read.
    if (!kind.isFile()) {
      return "";
    }
    const pointer = /^gitdir:\s*(.+?)\s*$/m.exec(readFileSync(dotGit, "utf8"))?.[1];
    return (
      /^(.*)[\\/]\.git[\\/]worktrees[\\/][^\\/]+[\\/]?$/.exec(
        pointer ? resolve(ROOT, pointer) : "",
      )?.[1] ?? ""
    );
  } catch {
    return "";
  }
}

const text = (value) => (typeof value === "string" ? value : "");

/**
 * What one hook call is, from its payload: the tool, the session, and the command text for a shell
 * tool, the file path for an editing or reading tool, the pattern and path for Grep.
 */
export function describe(payload) {
  try {
    const tool = text(payload?.tool_name);
    const input = payload?.tool_input ?? {};
    const command =
      tool === "Grep"
        ? [text(input.pattern), text(input.path)].filter(Boolean).join(" ")
        : text(input.command) || text(input.file_path) || text(input.notebook_path);
    return { tool, session: text(payload?.session_id), command };
  } catch {
    return { tool: "", session: "", command: "" };
  }
}

/**
 * Appends one line for `entry` (event, hook, reading, verdict, ms, reason and what `describe`
 * gives; `ts`, `machine` and `checkout` are added here). `now` is for tests.
 */
export function record(entry, now = new Date()) {
  try {
    const dir = process.env.KC_HOOK_LOG_DIR || join(homedir(), ".kc", "hook-log");
    const { day, ts } = clock(now);
    const file = join(dir, `${day}.jsonl`);
    if (!existsSync(file)) {
      mkdirSync(dir, { recursive: true });
      try {
        prune(dir, day);
      } catch {
        // an old file that cannot be removed does not stop today's line
      }
    }
    checkout ??= mainCheckout();
    const line = {
      ts,
      machine: hostname(),
      checkout,
      session: text(entry.session),
      tool: text(entry.tool),
      event: text(entry.event),
      hook: text(entry.hook),
      reading: text(entry.reading),
      verdict: text(entry.verdict),
      ms: Number.isFinite(entry.ms) ? entry.ms : 0,
      reason: text(entry.reason).split(/\r?\n/)[0],
      command: text(entry.command),
    };
    appendFileSync(file, `${JSON.stringify(line)}\n`);
  } catch {
    // the log never changes a verdict
  }
}
