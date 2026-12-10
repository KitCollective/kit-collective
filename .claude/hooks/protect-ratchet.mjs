// Factory ratchet: never delete or empty hooks via shell.
// The patterns are POSIX extended regular expressions, read as grep -iE read them (lib/hook-text.mjs).
import { commandOf, ere, grep, shellValue } from "./lib/hook-text.mjs";

const BLOCKED =
  "BLOCKED: cannot loosen the factory ratchet via shell. File a signal-up triage file (docs/agents/signal-up.md).";

const PATTERNS = [
  String.raw`rm[[:space:]]+.*\.cursor/hooks`,
  String.raw`rm[[:space:]]+-rf[[:space:]]+\.cursor/hooks`,
  String.raw`rm[[:space:]]+.*\.cursor/hooks\.json`,
  String.raw`>\s*\.cursor/hooks\.json`,
  String.raw`truncate[[:space:]].*\.cursor/hooks`,
  String.raw`mv[[:space:]]+.*\.cursor/hooks`,
];

// Every place a guard lives, with either path separator and in any letter case (Windows ignores it).
// The git hooks and the config that points git at them count too (repo-boundary/02): the pre-push
// hook keeps private material out of the public repository.
const HOOKS = String.raw`(\.(cursor|claude)[/\\]+hooks|\.githooks|\.git[/\\]+config)`;
const SETTINGS = String.raw`\.claude[/\\]+settings(\.[[:alnum:]_-]+)*\.json`;
// One of the two folders itself (or everything in it), not another folder inside it.
const FOLDER = String.raw`\.(cursor|claude)([/\\]+\*?)?(["'[:space:];&|),}]|$)`;
// A wildcard or a brace list among the things directly inside one of the folders.
const GLOB = String.raw`\.(cursor|claude)[/\\]+[^][:space:]/\\;&|"'{}()]*[*?]`;
const BRACE = String.raw`\.(cursor|claude)[/\\]+\{[^}]*(hooks|settings)`;
const FILES = `(${HOOKS}|${SETTINGS})`;
const ANY = `(${HOOKS}|${SETTINGS}|${FOLDER}|${GLOB}|${BRACE})`;

const VERB = String.raw`(^|[^[:alnum:]_.-])`;

/**
 * The command with every `&`, `;` and `|` that does not end a command made `_`: one in a redirect
 * (`2>&1`, `&>`), inside quotes, after a backslash, or inside `$( )` or backticks. A quote left
 * open hides the rest, which can only deny more.
 */
function masked(command) {
  const text = command.replace(/\r/g, "").replace(/\\\n/g, " ");
  const single = String.fromCharCode(39);
  const stack = [];
  let out = "";
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i];
    const top = stack[stack.length - 1];
    let hidden = stack.length > 0;
    if (top === single) {
      if (c === single) stack.pop();
    } else if (c === "\\") {
      out += c + (text[i + 1] ?? "").replace(/[;&|]/, "_");
      i += 1;
      continue;
    } else if (c === '"' && top === '"') {
      stack.pop();
    } else if (c === single || c === '"') {
      if (top !== '"' || c === '"') stack.push(c);
    } else if (c === "`") {
      if (top === "`") stack.pop();
      else stack.push(c);
    } else if (c === "$" && text[i + 1] === "(") {
      stack.push("(");
      out += "$(";
      i += 1;
      continue;
    } else if (c === "(" && top === "(") {
      stack.push(c);
    } else if (c === ")" && top === "(") {
      stack.pop();
    } else if (c === "&" && (/[<>]$/.test(out) || text[i + 1] === ">")) {
      hidden = true;
    }
    out += hidden && /[;&|]/.test(c) ? "_" : c;
  }
  return out;
}

// A command that removes, moves or empties, then a guard in the same command. Bash spellings and
// PowerShell's own: PowerShell keeps quotes that its rewrite to Bash spellings drops.
const REMOVE_VERBS =
  "(rm|rmdir|unlink|shred|mv|truncate|remove-item|ri|del|erase|rd|move-item|mi|move|rename-item|ren|rni|clear-content|clc|clear-item|cli)";
PATTERNS.push(String.raw`${VERB}${REMOVE_VERBS}[[:space:]][^;&|]*${ANY}`);
// The old rules above, for every place a guard lives: what denies for the old place denies for each
// of them, whatever stands between the verb and the path.
PATTERNS.push(
  String.raw`rm[[:space:]]+.*${ANY}`,
  String.raw`truncate[[:space:]].*${ANY}`,
  String.raw`mv[[:space:]]+.*${ANY}`,
  String.raw`>[[:space:]]*${ANY}`,
);

// Whatever may stand between a verb and a path: other arguments, quotes, a parent folder.
const BEFORE = String.raw`([^;&|]*[][:space:]"'/\\=:,({])?`;
// The rest of one command: a separator inside quotes does not end it.
const SAME = String.raw`([^;&|"']|'[^']*'|"[^"]*")*`;
// The start of a path: plain, or inside quotes where it may hold spaces.
const START = String.raw`(["'][^"']*|[^[:space:];&|"']*)`;
// A parameter after the last path whose value is not another path: PowerShell's common ones and
// Copy-Item's own, down to the shortest prefix PowerShell accepts.
const PARAMETER =
  "(ea|wa|infa|proga|ev|wv|iv|ov|ob|pv|(error|warning|information)[av][[:alpha:]]*|pro[[:alpha:]]*|out[vb][[:alpha:]]*|pi[[:alpha:]]*|fi[[:alpha:]]*|fr[[:alpha:]]*|to[[:alpha:]]*|inc[[:alpha:]]*|ex[[:alpha:]]*|cr[[:alpha:]]*)";
const WORD = String.raw`("[^"]*"|'[^']*'|[^[:space:];&|<>"',-][^[:space:];&|<>"',]*)`;
const VALUE = `${WORD}([[:space:]]*,[[:space:]]*${WORD})*`;
// What may follow a path that is the last argument: parameters, switches, redirects, a comment.
const TAIL = [
  `[[:space:]]+-${PARAMETER}([[:space:]]+|:[[:space:]]*)${VALUE}`,
  "[[:space:]]+--(preserve|no-preserve|backup|reflink|sparse|update|context|suffix)=[^[:space:];&|<>]*",
  "[[:space:]]+--",
  "[[:space:]]+--?[[:alnum:]:$][[:alnum:]:$-]*",
  String.raw`[[:space:]]*(\*|[0-9]*)>>?&?[[:space:]]*[^[:space:];&|<>]+`,
  "[[:space:]]*<[[:space:]]*[^[:space:];&|<>]+",
].join("|");
const LAST = `["']?(${TAIL})*[[:space:]]*($|[;&|)}]|[[:space:]]#)`;
// A command that removes or empties, and a variable it is given: the body of a loop.
const EACH_REMOVES = "[{;][[:space:]]*(do[[:space:]]+)?(rm|mv|truncate|tee)[[:space:]][^;&|}]*[$]";
const REMOVERS = "(rm|mv|truncate|shred|unlink)";
const INSIDE_CD = `${VERB}(cd|pushd)[[:space:]]+["']?[^;&|"' ]*`;
const AFTER_CD = String.raw`[/\\]*["']?[[:space:]]*(;|&&).*`;
// The other ways to write a file, for use after such a `cd`. A flag is a word of its own: `-i` is
// not part of a file name, and `-Method` names no output file.
const FETCH = String.raw`(curl|wget|iwr|irm|invoke-webrequest|invoke-restmethod)(\.exe)?[[:space:]](${SAME}[[:space:]])?(-[[:alpha:]]*o|--output(-document)?|-outf[[:alpha:]]*)[[:space:]:=]+`;
const SED = `sed[[:space:]](${SAME}[[:space:]])?(-[[:alpha:]]*i|--in-place)`;
const DEST = "-dest[[:alpha:]]*[[:space:]:]+";
const INTO = "(-[[:alpha:]]{0,3}t[[:space:]]+|--target-directory(=|[[:space:]]+))";
// In a guard folder every relative name is a guard. A path from a root, a home, a variable or a
// drive letter is not relative.
const RELATIVE = `["']?([^-/~$[:space:]"'[:alpha:]]|[[:alpha:]]([^:]|$))`;
// `git checkout` writes there when it is given paths; a branch name alone is a switch.
const HOOKS_GIT = String.raw`git[[:space:]]+(restore[[:space:]]|checkout[[:space:]]([^;&|]*[[:space:]])?(--[[:space:]]+${RELATIVE}|\.([[:space:];&|)]|$)|["']?[^-[:space:];&|"'][^[:space:];&|"']*\.(mjs|cjs|js|sh|json)(["'[:space:];&|)]|$)))`;
const IN_HOOKS = `(${SED}|ln[[:space:]]|${HOOKS_GIT}|dd[[:space:]]${SAME}of=${RELATIVE}|${FETCH}${RELATIVE}|cp[[:space:]]([^;&|]*[[:space:]])?(${DEST}|${INTO})${RELATIVE})`;
// One level up, only the hooks folder and the settings files are.
const NAME = String.raw`["']?(\.[/\\]+)*(hooks|settings|\*)`;
const WHOLE_NAME = String.raw`["']?(\.[/\\]+)*(hooks(\.json)?|settings(\.[[:alnum:]_-]+)*\.json|\*)([/\\"';&|)[:space:]]|$)`;
const HERE = String.raw`["']?\.[/\\]*["']?`;
const IN_FOLDER = [
  `(${SED}${SAME}[[:space:]]${NAME}`,
  `dd[[:space:]]${SAME}of=${NAME}`,
  `${FETCH}${NAME}`,
  String.raw`git[[:space:]]+(checkout|restore)[[:space:]]([^;&|]*[[:space:]])?(${WHOLE_NAME}|\.([[:space:];&|)]|$))`,
  `(cp|ln)[[:space:]][^;&|]*${DEST}${NAME}`,
  `(cp|ln)[[:space:]]([^;&|]*[[:space:]])?${INTO}${HERE}[[:space:]][^;&|]*(hooks|settings)`,
  `(cp|ln)[[:space:]][^;&|]*(hooks|settings)[^;&|]*[[:space:]]${HERE}${LAST}`,
  `ln[[:space:]][^;&|]*[[:space:]]${NAME}[^[:space:];&|"']*${LAST})`,
].join("|");

const GUARD_PATTERNS = [
  // remove, move, empty
  `${VERB}(rm|rmdir|unlink|shred|mv|truncate)[[:space:]]${BEFORE}${ANY}`,
  String.raw`${ANY}[^;&]*\|&?[[:space:]]*(rm|mv|truncate)([[:space:]]|$)`,
  String.raw`${VERB}find[[:space:]][^;&|]*\.(cursor|claude)[^;&|]*-delete`,
  `${VERB}find[[:space:]][^;&|]*${ANY}[^;&|]*-(exec|execdir|ok)[[:space:]]+${REMOVERS}([[:space:]]|$)`,
  String.raw`${ANY}[^;&]*\|&?[[:space:]]*xargs[[:space:]]([^;&|]*[[:space:]])?${REMOVERS}([[:space:]]|$)`,
  String.raw`${ANY}[^;&]*\|&?[[:space:]]*(%|foreach-object|foreach)[^|;{]*\{([^}]*[;[:space:]])?[[:space:]]*(rm|mv|truncate|tee)[[:space:]]`,
  String.raw`${ANY}[^;&]*\|&?[[:space:]]*while[[:space:]][^&]*${EACH_REMOVES}`,
  `${VERB}(for|foreach)[[:space:](][^{;]*${ANY}[^&]*${EACH_REMOVES}`,
  // overwrite
  String.raw`>>?\|?[[:space:]]*["']?[^[:space:];&|<>"']*${FILES}`,
  String.raw`(^|[^-=<])>>?\|?[[:space:]]*("[^"]*${FILES}[^"]*"|'[^']*${FILES}[^']*')`,
  `${VERB}tee[[:space:]]${BEFORE}${FILES}`,
  String.raw`${VERB}(cp|ln)[[:space:]][^;&|]*[[:space:]]["']?[^[:space:];&|"']*(${HOOKS}[^[:space:];&|"']*|${SETTINGS}|\.(cursor|claude)[/\\]*)${LAST}`,
  `${VERB}(cp|ln)[[:space:]][^;&|]*[[:space:]]("[^"]*${FILES}[^"]*|'[^']*${FILES}[^']*)${LAST}`,
  `${VERB}cp[[:space:]][^;&|]*-dest[[:alpha:]]*[[:space:]:]+["']?[^[:space:];&|"']*${ANY}`,
  `${VERB}(cp|ln)[[:space:]]([^;&|]*[[:space:]])?(-[[:alpha:]]{0,3}t[[:space:]]+|--target-directory(=|[[:space:]]+))["']?[^[:space:];&|"']*${ANY}`,
  String.raw`${VERB}(tee|new-item|ni)[[:space:]][^;&|]*\.(cursor|claude)[/\\]*["']?[[:space:]]([^;&|]*[[:space:]])?-name[[:space:]:]+["']?(settings|hooks)`,
  String.raw`${VERB}(tee|new-item|ni)[[:space:]][^;&|]*-name[[:space:]:]+["']?(settings|hooks)[^;&|]*\.(cursor|claude)[/\\]*["']?([[:space:]]|$)`,
  String.raw`${VERB}(curl|wget|iwr|irm|invoke-webrequest|invoke-restmethod)(\.exe)?([[:space:]]${SAME})?[[:space:]](-[[:alpha:]]*o|--output(-document)?|-outf[[:alpha:]]*)[[:space:]:=]*${START}${FILES}`,
  `${VERB}sed[[:space:]]${SAME}-i${SAME}${START}${FILES}`,
  `${VERB}dd[[:space:]]${SAME}of=${START}${FILES}`,
  `git[[:space:]]+(checkout|restore)[[:space:]][^;&|]*${ANY}`,
  // git skips a hook that is not a program
  String.raw`${VERB}chmod[[:space:]][^;&|]*\.githooks`,
  String.raw`${INSIDE_CD}\.githooks${AFTER_CD}${VERB}chmod[[:space:]]`,
  // the same from inside a guard folder
  String.raw`${INSIDE_CD}${HOOKS}${AFTER_CD}(${VERB}(rm|mv|truncate|tee)[[:space:]]|(^|[^0-9&=<-])>>?\|?[[:space:]]*["']?([^/~&|[:space:]"'$>[:alpha:]]|[[:alpha:]]([^:]|$))|${VERB}cp[[:space:]][^;&|]*[[:space:]]["']?[^-/~$[:space:]"';&|:>][^[:space:];&|"':>]*${LAST}|${VERB}${IN_HOOKS})`,
  String.raw`${INSIDE_CD}\.(cursor|claude)${AFTER_CD}((${VERB}(rm|mv|truncate|tee)[[:space:]][^;&|]*|>\|?[[:space:]]*["']?(\.[/\\]+)*)(hooks|settings|\*)|${VERB}cp[[:space:]][^;&|]*[[:space:]]["']?(\.[/\\]+)*(hooks|settings)[^[:space:];&|"']*${LAST}|${VERB}${IN_FOLDER})`,
];

const LOOSE = PATTERNS.map((pattern) => ere(pattern, "i"));
const GUARDS = GUARD_PATTERNS.map((pattern) => ere(pattern, "i"));

/**
 * The patterns read one line: continued lines are joined, any other line break separates two
 * commands, and `||` is a separator rather than a pipe.
 */
const joined = (text) =>
  text
    .replace(/\r/g, "")
    .replace(/\\\n/g, " ")
    .replace(/\|(&?)[ \t]*\n/g, "|$1 ")
    .replace(/\n/g, " ; ")
    .replace(/\|\|/g, " ; ");

/** @param {string} reading the hook payload @returns {string | null} the reason it denies */
export function judge(reading) {
  const command = commandOf(reading);
  if (command === "") {
    return null;
  }
  const hidden = shellValue(masked(command));
  if (grep(hidden, ...LOOSE)) {
    return BLOCKED;
  }
  // Two lines are read: the command as written, and the same with the `&`, `;` and `|` that do not
  // end a command hidden. Either one can deny.
  const line = shellValue(`${joined(command)}\n${joined(hidden)}`);
  return grep(line, ...GUARDS) ? BLOCKED : null;
}
