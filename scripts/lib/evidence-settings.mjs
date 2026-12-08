/**
 * Where the private issue of screen evidence is named (harness-v2/43). This is the one place that
 * spells the settings and their order, so the command line, the device run and the docs agree:
 * the flag, then the shell (E2E_* before EVIDENCE_*), then the env file (the same names). A value
 * that is empty counts as absent at every step.
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseEnv } from "node:util";

export const PRIVATE_SETTINGS = Object.freeze({
  repo: ["E2E_PRIVATE_REPO", "EVIDENCE_PRIVATE_REPO"],
  issue: ["E2E_PRIVATE_ISSUE", "EVIDENCE_PRIVATE_ISSUE"],
});

const present = (value) => (typeof value === "string" && value.trim() ? value.trim() : undefined);
const firstPresent = (values) => values.map(present).find(Boolean);

/**
 * @param {{ flags?: { repo?: string, issue?: string }, env?: Record<string, string | undefined>, fileEnv?: Record<string, string | undefined> }} sources
 * @returns {{ repo: string | undefined, issue: string | undefined }}
 */
export function resolvePrivateTarget({ flags = {}, env = {}, fileEnv = {} }) {
  const pick = (flag, names) =>
    firstPresent([flag, ...names.map((name) => env[name]), ...names.map((name) => fileEnv[name])]);
  return {
    repo: pick(flags.repo, PRIVATE_SETTINGS.repo),
    issue: pick(flags.issue, PRIVATE_SETTINGS.issue),
  };
}

/** @returns {Record<string, string>} the lines of an env file; a missing file is empty */
export function readEnvFile(path) {
  return path && existsSync(path) ? parseEnv(readFileSync(path, "utf8")) : {};
}

/** E2E_ENV_FILE, else the `.env` of the main checkout (a worktree gets no copy of it). */
export function envFilePath(env) {
  if (present(env.E2E_ENV_FILE)) {
    return env.E2E_ENV_FILE;
  }
  try {
    const common = execFileSync(
      "git",
      ["rev-parse", "--path-format=absolute", "--git-common-dir"],
      { cwd: dirname(fileURLToPath(import.meta.url)), encoding: "utf8" },
    ).trim();
    return join(common, "..", ".env");
  } catch {
    return undefined;
  }
}
