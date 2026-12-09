// What a ratchet hook reads, the way its bash version read it (harness-v2/63). The hooks were bash
// scripts that ran `grep -E` in a UTF-8 locale on text bash had held; they now run inside the
// ratchet runner's process, and this module keeps their patterns and their input as they were.
import { execFile } from "node:child_process";

// grep's [[:space:]] in a UTF-8 locale: the ASCII ones and the Unicode spaces that do not keep two
// words together (no-break spaces are not space).
const SPACE = " \\t\\n\\v\\f\\r\\u1680\\u2000-\\u2006\\u2008-\\u200a\\u2028\\u2029\\u205f\\u3000";
const ALPHA = "\\p{Alphabetic}";
const ALNUM = `${ALPHA}\\p{Nd}`;
const WORD = `${ALNUM}_`;
const CLASSES = { space: SPACE, alpha: ALPHA, alnum: ALNUM, digit: "0-9" };
const WORD_EDGE = `(?:(?<=[${WORD}])(?![${WORD}])|(?<![${WORD}])(?=[${WORD}]))`;
const ESCAPES = {
  b: WORD_EDGE,
  B: `(?:(?<=[${WORD}])(?=[${WORD}])|(?<![${WORD}])(?![${WORD}]))`,
  w: `[${WORD}]`,
  W: `[^${WORD}]`,
  s: `[${SPACE}]`,
  S: `[^${SPACE}]`,
};
const LITERAL = "\\.[]()*+?{}|^$/";

const inClass = (c) => ("\\^-[]".includes(c) ? `\\${c}` : c);

/** A bracket expression from `start` (its `[`): the class in JavaScript and the index of its `]`. */
function bracket(source, start) {
  let i = start + 1;
  let negated = false;
  if (source[i] === "^") {
    negated = true;
    i += 1;
  }
  let body = "";
  for (let first = true; ; first = false) {
    const c = source[i];
    if (c === undefined) {
      throw new Error(`unterminated bracket in ${source}`);
    }
    if (c === "]" && !first) {
      return [`[${negated ? "^" : ""}${body}]`, i];
    }
    if (c === "[" && source[i + 1] === ":") {
      const end = source.indexOf(":]", i + 2);
      const name = source.slice(i + 2, end);
      if (end < 0 || !(name in CLASSES)) {
        throw new Error(`unsupported class [:${name}:] in ${source}`);
      }
      body += CLASSES[name];
      i = end + 2;
    } else if (c === "[" && (source[i + 1] === "." || source[i + 1] === "=")) {
      throw new Error(`unsupported bracket item in ${source}`);
    } else if (source[i + 1] === "-" && source[i + 2] !== undefined && source[i + 2] !== "]") {
      body += `${inClass(c)}-${inClass(source[i + 2])}`;
      i += 3;
    } else {
      body += inClass(c);
      i += 1;
    }
  }
}

/**
 * A POSIX extended regular expression, as GNU grep -E reads it in a UTF-8 locale, as a JavaScript
 * RegExp that matches the same lines. `flags` may hold `i` (grep -i) and `g` (grep -o).
 */
export function ere(source, flags = "") {
  let out = "";
  for (let i = 0; i < source.length; i += 1) {
    const c = source[i];
    if (c === "\\") {
      i += 1;
      const next = source[i];
      if (next in ESCAPES) {
        out += ESCAPES[next];
      } else if (next !== undefined && LITERAL.includes(next)) {
        out += `\\${next}`;
      } else if (next === "-") {
        out += "-";
      } else {
        throw new Error(`unsupported escape \\${next} in ${source}`);
      }
    } else if (c === "[") {
      const [cls, end] = bracket(source, i);
      out += cls;
      i = end;
    } else if (c === "{") {
      // An interval when one follows, else a brace.
      const interval = /^\{\d+(,\d*)?\}/.exec(source.slice(i));
      out += interval ? interval[0] : "\\{";
      i += interval ? interval[0].length - 1 : 0;
    } else if (c === "}" || c === "]" || c === "/") {
      out += `\\${c}`;
    } else {
      out += c;
    }
  }
  return new RegExp(out, `su${flags}`);
}

/** The lines grep reads from `printf '%s' "$text"`: none for empty text. */
export const lines = (text) => (text === "" ? [] : text.replace(/\n$/, "").split("\n"));

/** `printf '%s' "$text" | grep -qE -e p1 -e p2 ...`: does a line match any of `patterns`? */
export const grep = (text, ...patterns) =>
  lines(text).some((line) => patterns.some((pattern) => pattern.test(line)));

/** `printf '%s' "$text" | grep -oE pattern` (pattern compiled with `g`): every match, in order. */
export const grepOnly = (text, pattern) =>
  lines(text).flatMap((line) => [...line.matchAll(pattern)].map((match) => match[0]));

/**
 * The text bash holds after `x=$(...)` of what a program wrote: a NUL is dropped, trailing line
 * breaks are cut, and text that is not well formed is written as U+FFFD.
 */
export const shellValue = (text) =>
  Buffer.from(String(text).replace(/\0/g, ""), "utf8").toString("utf8").replace(/\n+$/, "");

/** COMMAND as most bash hooks read it from their input: "" when the input is not readable. */
export function commandOf(reading) {
  try {
    const payload = JSON.parse(shellValue(reading));
    return shellValue(String(payload.command ?? payload.tool_input?.command ?? ""));
  } catch {
    return "";
  }
}

/**
 * Runs a program as a hook's `$(program ... 2>/dev/null || true)` did: the exit status and all of
 * its output, never a throw. No limit on the output: a cut-off list could only allow more.
 */
export function run(program, args, { cwd }) {
  return new Promise((resolve) => {
    execFile(
      program,
      args,
      { cwd, encoding: "utf8", maxBuffer: Number.POSITIVE_INFINITY, windowsHide: true },
      (error, stdout) => {
        const status = error ? (typeof error.code === "number" ? error.code : 127) : 0;
        resolve({ status, stdout: stdout ?? "" });
      },
    );
  });
}
