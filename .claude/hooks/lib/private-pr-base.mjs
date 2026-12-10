// repository-boundary/14: the one pull request block-pr-lane lets into `main`.
// allowsPrivatePullRequest(command) is true only when the whole command is one readable
// `gh pr create` naming, with exactly one --repo/-R, a repository from `private.pullRequestRepos` in
// // factory.config.json, and exactly one `--base main`. Anything unread, unknown or broken is false,
// and the hook then denies as before.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const REPO_NAME = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;
const PLAIN = /^[A-Za-z0-9_./:+=-]+$/;
const VALUE_FLAGS = new Map(
  Object.entries({
    "--repo": "repo",
    "-R": "repo",
    "--base": "base",
    "--head": "head",
    "-H": "head",
    "--title": "title",
    "-t": "title",
    "--body": "body",
    "-b": "body",
    "--body-file": "body-file",
    "-F": "body-file",
    "--label": "label",
    "-l": "label",
    "--reviewer": "reviewer",
    "-r": "reviewer",
    "--assignee": "assignee",
    "-a": "assignee",
  }),
);
const BOOL_FLAGS = new Set(["--draft", "-d", "--fill", "-f"]);

/** The listed repositories, or null when one is malformed or is the product repository. */
function pullRequestRepos(config) {
  const product = config.github.ownerRepo.toLowerCase();
  const list = config.private.pullRequestRepos;
  const trusted = list.every((name) => REPO_NAME.test(name) && name.toLowerCase() !== product);
  return trusted ? list : null;
}

/**
 * Tab and printable text only: no line break or other control character, no backslash, and none
 * of U+2018 to U+201F, the quote lookalikes PowerShell reads as quotes.
 */
function readable(character) {
  const code = character.codePointAt(0);
  if (code === 0x09) {
    return true;
  }
  if (code < 0xa0) {
    return code >= 0x20 && code <= 0x7e && code !== 0x5c;
  }
  return code < 0x2018 || code > 0x201f;
}

/** Splits the command into { text, quoted } tokens, or null when any part is unreadable. */
function tokenize(command) {
  const text = command.replace(/^[ \t]+|[ \t]+$/g, "");
  if (![...text].every(readable)) {
    return null;
  }
  const tokens = [];
  let i = 0;
  while (i < text.length) {
    if (text[i] === " " || text[i] === "\t") {
      i += 1;
      continue;
    }
    let end;
    let token;
    const quote = text[i];
    if (quote === "'" || quote === '"') {
      end = text.indexOf(quote, i + 1);
      if (end === -1) {
        return null;
      }
      const inner = text.slice(i + 1, end);
      // Windows PowerShell drops an empty argument, which shifts every value after it.
      if (inner === "" || (quote === "'" ? inner.includes('"') : /[$`]/.test(inner))) {
        return null;
      }
      token = { text: inner, quoted: true };
      end += 1;
    } else {
      end = i;
      while (end < text.length && text[end] !== " " && text[end] !== "\t") {
        end += 1;
      }
      const word = text.slice(i, end);
      if (!PLAIN.test(word)) {
        return null;
      }
      token = { text: word, quoted: false };
    }
    if (end < text.length && text[end] !== " " && text[end] !== "\t") {
      return null;
    }
    tokens.push(token);
    i = end;
  }
  return tokens;
}

/** True only for one readable `gh pr create --repo <listed> --base main ...`. */
function isPrivatePullRequest(command, repos) {
  const tokens = tokenize(command);
  if (!tokens || tokens.length < 3) {
    return false;
  }
  const [program, pr, create] = tokens;
  if (program.quoted || !/^gh(\.exe)?$/i.test(program.text)) {
    return false;
  }
  if (pr.quoted || pr.text !== "pr" || create.quoted || create.text !== "create") {
    return false;
  }
  const values = { repo: [], base: [] };
  for (let n = 3; n < tokens.length; n += 1) {
    const token = tokens[n];
    if (token.quoted) {
      return false;
    }
    if (BOOL_FLAGS.has(token.text)) {
      continue;
    }
    let name = token.text;
    let value;
    const equals = name.indexOf("=");
    if (name.startsWith("--") && equals !== -1) {
      value = name.slice(equals + 1);
      name = name.slice(0, equals);
    }
    const kind = VALUE_FLAGS.get(name);
    if (!kind) {
      return false;
    }
    if (value === undefined) {
      n += 1;
      if (n >= tokens.length) {
        return false;
      }
      value = tokens[n].text;
    }
    values[kind]?.push(value);
  }
  return (
    values.repo.length === 1 &&
    repos.includes(values.repo[0]) &&
    values.base.length === 1 &&
    values.base[0] === "main"
  );
}

const here = dirname(fileURLToPath(import.meta.url));

/** True only for the one allowed command; a missing or broken config allows nothing. */
export function allowsPrivatePullRequest(command) {
  try {
    const config = JSON.parse(
      readFileSync(join(here, "..", "..", "..", "factory.config.json"), "utf8"),
    );
    const repos = pullRequestRepos(config);
    return Boolean(repos && isPrivatePullRequest(command, repos));
  } catch {
    return false;
  }
}
