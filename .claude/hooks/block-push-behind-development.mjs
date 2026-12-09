// Factory ratchet (KIT-23): deny git push when the pushed branch is behind origin/development.
// Prevents repeating checker fails from unmergeable PRs (branch never rebased after development moved).
// The pushed branch is evaluated in the directory the push runs in (hook input `cwd`, then
// `git -C <dir>` / `cd <dir> &&` prefixes), not in the hook's own working directory: a session in a
// git worktree pushes from the worktree while the hook runs in the main checkout.
// When the directory or the pushed ref cannot be determined with certainty, the base directory's
// HEAD is checked (never a more permissive result).
// Also (repo-boundary/02): a push from a public checkout where the pre-push hook is not in place is
// denied, so that however the hook was lost, the next push does not skip its check.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { run, shellValue } from "./lib/hook-text.mjs";

const CHECK = path.join(path.dirname(fileURLToPath(import.meta.url)), "private-paths.mjs");

/**
 * The plan for the input `d`: "" (not a push), else PUSH or DELETE, then one
 * "<dir><TAB><source ref>" line per target (empty source ref = the directory's HEAD). `hookCwd` is
 * the base directory when the input names none.
 */
function plan(d, hookCwd) {
  let j;
  try {
    j = JSON.parse(d);
  } catch {
    return "";
  }
  const command = String(j.command ?? j.tool_input?.command ?? "");
  if (!command) return "";
  // Only gate git push (not fetch, pull, or other git commands). `git -C <dir> push` and similar
  // prefixes are found by the parser below; the plain textual form also gates when unparsable.
  const textual = /git[ \t\r\n\f\v]+push\b/.test(command);
  if (!textual && !/\bgit\b[^;&|\n]*\bpush\b/.test(command)) return "";
  // A branch delete (`--delete`, `-d`, or an empty-source refspec `:branch`) uploads no commits,
  // so it cannot create an unmergeable PR. Deleting a merged branch must not need a rebase.
  const deletes =
    /(^|[ \t\r\n\f\v])(--delete|-d)([ \t\r\n\f\v]|$)|[ \t\r\n\f\v]:[^ \t\r\n\f\v]/.test(command);

  const base = typeof j.cwd === "string" && path.isAbsolute(j.cwd) ? j.cwd : hookCwd;

  const targets = [];
  let parsedAny = false;
  const scan = (command) => {
    // Conservative shell tokenizer: words and operators; unquoted expansions mark a word uncertain.
    const tokens = [];
    let cur = null;
    let i = 0;
    const push = () => {
      if (cur) {
        tokens.push(cur);
        cur = null;
      }
    };
    while (i < command.length) {
      const ch = command[i];
      if (ch === "\x27" || ch === '"') {
        const end = command.indexOf(ch, i + 1);
        cur ??= { v: "", u: false };
        if (end < 0) {
          cur.u = true;
          break;
        }
        const inner = command.slice(i + 1, end);
        if (ch === '"' && /[$`\\]/.test(inner)) cur.u = true;
        cur.v += inner;
        i = end + 1;
        continue;
      }
      if (/[ \t]/.test(ch)) {
        push();
        i++;
        continue;
      }
      if (/[;&|\n]/.test(ch)) {
        push();
        let op = ch;
        while (i + 1 < command.length && command[i + 1] === ch && ch !== "\n" && ch !== ";") {
          op += ch;
          i++;
        }
        tokens.push({ op });
        i++;
        continue;
      }
      cur ??= { v: "", u: false };
      if (/[$`\\(){}~*?<>]/.test(ch)) cur.u = true;
      cur.v += ch;
      i++;
    }
    push();

    let dir = base; // null = unknown
    const segments = [[]];
    for (const t of tokens) {
      if (t.op) segments.push([]);
      else segments.at(-1).push(t);
    }
    for (const seg of segments) {
      if (seg.length === 0) continue;
      if (seg[0].v === "cd" && !seg[0].u) {
        const arg = seg[1];
        if (dir !== null && seg.length === 2 && arg && !arg.u && arg.v !== "-" && arg.v !== "") {
          dir = path.resolve(dir, arg.v);
        } else {
          dir = null;
        }
        continue;
      }
      const gi = seg.findIndex((t) => t.v === "git" || t.v.endsWith("/git"));
      if (gi < 0) continue;
      let segDir = dir;
      let k = gi + 1;
      let unsure = false;
      for (; k < seg.length; k++) {
        const t = seg[k];
        if (t.v === "-C") {
          const a = seg[k + 1];
          if (!a || a.u || a.v === "" || segDir === null) {
            unsure = true;
            k++;
            continue;
          }
          segDir = path.resolve(segDir, a.v);
          k++;
        } else if (t.v === "-c" || t.v === "--namespace") {
          k++;
        } else if (/^--(git-dir|work-tree)/.test(t.v)) {
          unsure = true;
          if (!t.v.includes("=")) k++;
        } else if (t.v.startsWith("-")) {
          continue;
        } else break;
      }
      if (seg[k]?.v !== "push") continue;
      parsedAny = true;
      const valueOpts = new Set(["-o", "--push-option", "--repo", "--receive-pack", "--exec"]);
      const positional = [];
      let rest = false;
      for (let m = k + 1; m < seg.length; m++) {
        const t = seg[m];
        if (!rest && t.v === "--") {
          rest = true;
          continue;
        }
        if (!rest && t.v.startsWith("-")) {
          if (valueOpts.has(t.v)) m++;
          continue;
        }
        positional.push(t);
      }
      const useDir = unsure || segDir === null || /\t/.test(segDir) ? base : segDir;
      const refs = positional.slice(1);
      if (refs.length === 0) {
        targets.push([useDir, ""]);
        continue;
      }
      for (const r of refs) {
        if (r.u || /\t/.test(r.v)) {
          targets.push([useDir, ""]);
          continue;
        }
        const spec = r.v.replace(/^\+/, "");
        const colon = spec.indexOf(":");
        const src = colon >= 0 ? spec.slice(0, colon) : spec;
        if (src === "" || src.startsWith("-")) {
          targets.push([useDir, ""]);
          continue;
        }
        targets.push([useDir, src]);
      }
    }
  };
  // A Windows directory is written with backslashes, which the tokenizer cannot be sure of. Such a
  // command is read once more with forward slashes, and the targets of both readings are checked.
  // Whether the base directory is checked is settled by the command as written, before the second
  // reading, so that reading can add a target but never take that check away.
  scan(command);
  const unparsedAsWritten = textual && !parsedAny;
  if (command.includes("\\")) scan(command.replace(/\\/g, "/"));
  if (!parsedAny && !textual) return "";
  if (unparsedAsWritten || !parsedAny) targets.push([base, ""]);
  const out = [deletes ? "DELETE" : "PUSH", ...targets.map(([a, b]) => `${a}\t${b}`)];
  return out.join("\n") + "\n";
}

/** `IFS=$'\t' read -r DIR SRC` of one line. */
function fields(line) {
  const trimmed = line.replace(/^\t+|\t+$/g, "");
  const tab = trimmed.indexOf("\t");
  return tab < 0 ? [trimmed, ""] : [trimmed.slice(0, tab), trimmed.slice(tab).replace(/^\t+/, "")];
}

/**
 * @param {string} reading the hook payload
 * @param {{ root: string }} context
 * @returns {Promise<string | null>} the reason it denies
 */
export async function judge(reading, { root }) {
  const input = shellValue(reading);
  let planned;
  try {
    planned = plan(input, root);
  } catch {
    // The reader did not run: a command that mentions a push is not let through.
    return input.includes("push")
      ? "BLOCKED: this command mentions a push and the push check could not read it."
      : null;
  }
  const lines = shellValue(planned).split("\n");
  const kind = lines[0];
  if (kind === "") {
    return null;
  }
  for (const line of lines.slice(1)) {
    const [dir, src] = fields(line);
    if (dir === "" || kind !== "PUSH") {
      continue;
    }
    const git = (...args) => run("git", ["-C", dir, ...args], { cwd: root });
    // The ref being pushed in that directory. An unresolvable source is checked as HEAD.
    let ref = "HEAD";
    if (
      src !== "" &&
      src !== "HEAD" &&
      (await git("rev-parse", "--verify", "-q", `${src}^{commit}`)).status === 0
    ) {
      ref = src;
    }
    const branch =
      ref === "HEAD"
        ? shellValue((await git("rev-parse", "--abbrev-ref", "HEAD")).stdout)
        : ref.replace(/^refs\/heads\//, "");
    // Never block pushes of the integration lane itself.
    if (["development", "staging", "production"].includes(branch)) {
      continue;
    }
    // Fetch latest development ref (quiet, best-effort); skip this target when it fails, and when
    // origin/development does not exist locally.
    if ((await git("fetch", "origin", "development", "--quiet")).status !== 0) {
      continue;
    }
    if ((await git("rev-parse", "--verify", "origin/development")).status !== 0) {
      continue;
    }
    // Count commits on origin/development not reachable from the pushed ref.
    const counted = await git("rev-list", "--count", `${ref}..origin/development`);
    const behind = shellValue(counted.status === 0 ? counted.stdout : `${counted.stdout}0\n`);
    if (/^\s*[+-]?\d+\s*$/.test(behind) && Number(behind) > 0) {
      return `BLOCKED: branch ${branch || "HEAD"} in ${dir} is ${behind} commit(s) behind origin/development. Merge or rebase origin/development in that checkout before pushing to avoid unmergeable PRs.`;
    }
  }
  for (const line of lines.slice(1)) {
    const [dir] = fields(line);
    if (dir === "") {
      continue;
    }
    const checked = await run(process.execPath, [CHECK, "unhooked", dir], { cwd: root });
    if (checked.status !== 0) {
      return `BLOCKED: cannot check that the pre-push hook is in place in ${dir}.`;
    }
    const reason = shellValue(checked.stdout);
    if (reason !== "") {
      return reason;
    }
  }
  return null;
}
