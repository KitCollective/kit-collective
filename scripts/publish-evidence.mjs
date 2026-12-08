#!/usr/bin/env node
/**
 * Publishes screenshots and recordings so they are seen on the pull request or on the ticket's
 * private issue, with nobody downloading a run's artifact (harness-v2/43).
 *
 *   node scripts/publish-evidence.mjs --ticket <id> --pr <number> --head <40-char sha> \
 *     --surface app|admin|web [--real-data] (--from <folder> | <file>...)
 *     [--repo owner/name] [--private-repo owner/name --private-issue <number>]
 *   node scripts/publish-evidence.mjs --stamp <folder>
 *
 * Where it goes is decided by the surface (none given means unknown, which is private): only `web`, with no real people's data, posts on the
 * public pull request; every other surface goes to the private issue, named by --private-repo and
 * --private-issue, else E2E_PRIVATE_REPO and E2E_PRIVATE_ISSUE (or EVIDENCE_PRIVATE_*) in the shell,
 * else the same names in the env file (E2E_ENV_FILE, or the main checkout's .env); an empty value
 * counts as absent (scripts/lib/evidence-settings.mjs). The pull request gets a line that names
 * the issue by number only. What it prints for the session is marked PRIVATE when it names the
 * private issue, its files or links; only the line `Safe for the public pull request:` may be
 * pasted on a public pull request. Files are compressed first (images at most 1000 wide,
 * recordings H.264 at most 720 wide without sound), then attached with `gh` (2.99.0 or newer),
 * read back signed in, and reported only when size and type match and they are shown.
 *
 * Each file must carry the head it was made from: the device run stamps its output folder, and
 * `--stamp <folder>` stamps a folder of files made by hand from this checkout's HEAD.
 *
 * Exit: 0 published or already there, 2 usage, 3 a tool is missing or too old, 4 refused,
 * 5 posting or the read-back failed.
 */
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { findArtifacts } from "./e2e/artifacts.mjs";
import { envFilePath, readEnvFile, resolvePrivateTarget } from "./lib/evidence-settings.mjs";
import { publishEvidence, STAMP_FILE, systemRun } from "./lib/publish-evidence.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const USAGE =
  "usage: node scripts/publish-evidence.mjs --ticket <id> --pr <number> --head <sha> --surface app|admin|web [--real-data] (--from <folder> | <file>...) [--repo owner/name] [--private-repo owner/name --private-issue <number>]\n       node scripts/publish-evidence.mjs --stamp <folder>";

let args;
try {
  args = parseArgs({
    allowPositionals: true,
    options: {
      ticket: { type: "string" },
      pr: { type: "string" },
      head: { type: "string" },
      surface: { type: "string" },
      "real-data": { type: "boolean", default: false },
      from: { type: "string", multiple: true },
      repo: { type: "string" },
      "private-repo": { type: "string" },
      "private-issue": { type: "string" },
      stamp: { type: "string" },
    },
  });
} catch (error) {
  process.stderr.write(`${error.message}\n${USAGE}\n`);
  process.exit(2);
}
const { values, positionals } = args;

if (values.stamp) {
  const head = execFileSync("git", ["rev-parse", "HEAD"], { cwd: ROOT, encoding: "utf8" }).trim();
  writeFileSync(join(resolve(values.stamp), STAMP_FILE), `${head}\n`);
  process.stdout.write(`Stamped ${values.stamp} with head ${head}\n`);
  process.exit(0);
}

const config = JSON.parse(readFileSync(join(ROOT, "factory.config.json"), "utf8"));
const number = (value) => (/^\d+$/.test(value ?? "") ? Number(value) : undefined);
const target = resolvePrivateTarget({
  flags: { repo: values["private-repo"], issue: values["private-issue"] },
  env: process.env,
  fileEnv: readEnvFile(envFilePath(process.env)),
});
const files = [...positionals, ...findArtifacts(values.from ?? []).map((found) => found.path)];

if (!values.pr || !values.head || !values.ticket) {
  process.stderr.write(`${USAGE}\n`);
  process.exit(2);
}

const result = await publishEvidence(
  {
    ticket: values.ticket,
    pr: number(values.pr),
    head: values.head,
    surface: values.surface ?? "unknown",
    holdsRealPeopleData: values["real-data"],
    files,
    repo: values.repo ?? config.github.ownerRepo,
    privateRepo: target.repo,
    privateIssue: number(target.issue),
  },
  {
    run: systemRun,
    log: (line) => process.stdout.write(`${line}\n`),
    error: (line) => process.stderr.write(`${line}\n`),
    platform: process.platform,
  },
);
process.exit(result.exit);
