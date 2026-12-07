/**
 * Publishes screen evidence (harness-v2/43): screenshots and recordings are compressed, attached
 * to a comment with `gh` (>= 2.99.0, `--attach`), read back signed in, and only then reported.
 * Where they go is decided by `evidence-route.mjs`; how they are shrunk by `evidence-files.mjs`.
 *
 * `deps.run(command, args)` is the one door to `gh` and `ffmpeg`: it resolves to
 * `{ code, stdout: Buffer, stderr: string, missing?: true }` and never rejects. Tests replace it.
 *
 * Exit: 0 published or already there, 2 usage, 3 a tool is missing or too old, 4 refused (head,
 * stamp, size, privacy), 5 posting or the read-back failed.
 */
import { execFile } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import {
  checkUploadSize,
  contentTypeOf,
  ffmpegArgs,
  formatSizeLine,
  imageWidth,
  planFile,
} from "./evidence-files.mjs";
import { ROUTES, routeEvidence } from "./evidence-route.mjs";

export const MIN_GH_VERSION = "2.99.0";
/** The file that says which commit a folder of evidence was made from. */
export const STAMP_FILE = "evidence-head";

const FULL_SHA = /^[0-9a-f]{40}$/;
const REPO = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;
const TICKET = /^[A-Za-z0-9][A-Za-z0-9._/-]*$/;
const STAMP_LEVELS = 6;
const ASSET_URL = /https:\/\/github\.com\/user-attachments\/assets\/[A-Za-z0-9-]+/g;

/** The real `run`: `gh` and `ffmpeg` as child processes. */
export function systemRun(command, args) {
  return new Promise((done) => {
    execFile(
      command,
      args,
      { encoding: "buffer", maxBuffer: 512 * 1024 * 1024, windowsHide: true },
      (error, stdout, stderr) => {
        const missing = error?.code === "ENOENT";
        const code = error ? (typeof error.code === "number" ? error.code : 127) : 0;
        done({
          code,
          stdout: stdout ?? Buffer.alloc(0),
          stderr: String(stderr ?? "") || (missing ? "ENOENT" : (error?.message ?? "")),
          ...(missing ? { missing: true } : {}),
        });
      },
    );
  });
}

/**
 * @param {string} versionText the output of `gh --version`
 * @returns {string | null} what is wrong, or null
 */
export function checkGhVersion(versionText) {
  const found = /gh version (\d+)\.(\d+)\.(\d+)/.exec(versionText ?? "");
  if (!found) {
    return "could not read the version of gh from `gh --version`: install or update gh";
  }
  const have = found.slice(1, 4).map(Number);
  const need = MIN_GH_VERSION.split(".").map(Number);
  const first = have.findIndex((part, at) => part !== need[at]);
  if (first === -1 || have[first] > need[first]) {
    return null;
  }
  return `gh ${have.join(".")} is older than ${MIN_GH_VERSION}, the first version that can attach files to a comment: update it (Windows: \`winget upgrade GitHub.cli\`, macOS: \`brew upgrade gh\`)`;
}

const INSTALL_FFMPEG = {
  win32: "`winget install Gyan.FFmpeg`",
  darwin: "`brew install ffmpeg`",
};

/** @param {{ kind: "evidence" | "pointer", pr: number, head: string }} key */
export const evidenceMarker = ({ kind, pr, head }) =>
  `<!-- kit-evidence ${kind} pr=${pr} head=${head} -->`;

/**
 * @param {{ body?: string | null }[]} comments
 * @param {{ kind: "evidence" | "pointer", pr: number, head: string }} key
 */
export const hasMarker = (comments, key) => {
  const marker = evidenceMarker(key);
  return comments.some((comment) => (comment.body ?? "").includes(marker));
};

/**
 * Every GitHub attachment URL in a comment, in order, with how it is shown.
 * @param {string} body
 * @returns {{ url: string, shownAs: "image" | "player" | "link" }[]}
 */
export function extractAttachments(body) {
  const found = [];
  for (const match of body.matchAll(ASSET_URL)) {
    const before = body.slice(0, match.index);
    const after = body.slice(match.index + match[0].length);
    const lineStart = before.lastIndexOf("\n") + 1;
    const lineEnd = after.indexOf("\n");
    const head = before.slice(lineStart);
    const line = head + match[0] + (lineEnd === -1 ? after : after.slice(0, lineEnd));
    let shownAs = "link";
    if (
      (/!\[[^\]]*\]\($/.test(head) && after.startsWith(")")) ||
      /<img\b[^>]*\bsrc="$/.test(head)
    ) {
      shownAs = "image";
    } else if (/<(video|source)\b[^>]*\bsrc="$/.test(head) || line.trim() === match[0]) {
      shownAs = "player";
    }
    found.push({ url: match[0], shownAs });
  }
  return found;
}

/**
 * The head a file was made from: the stamp in its folder or the nearest folder above.
 * @param {string} path
 * @returns {string | null}
 */
export function findStamp(path) {
  let dir = dirname(resolve(path));
  for (let level = 0; level < STAMP_LEVELS; level++) {
    const stampPath = join(dir, STAMP_FILE);
    if (existsSync(stampPath)) {
      const value = readFileSync(stampPath, "utf8").trim();
      return FULL_SHA.test(value) ? value : null;
    }
    const parent = dirname(dir);
    if (parent === dir) {
      break;
    }
    dir = parent;
  }
  return null;
}

const text = (result) => result.stdout.toString("utf8").trim();
const firstLine = (value) =>
  String(value)
    .split("\n")
    .find((line) => line.trim()) ?? "";

/** The status, type and body of a `gh api --include` answer. */
function parseHttpAnswer(buffer) {
  const split = buffer.indexOf("\r\n\r\n");
  if (split === -1) {
    return null;
  }
  const headers = buffer.subarray(0, split).toString("latin1").split("\r\n");
  const status = Number(/^HTTP\/\S+ (\d{3})/.exec(headers[0])?.[1]);
  const type = headers.map((line) => /^content-type:\s*([^;\s]+)/i.exec(line)?.[1]).find(Boolean);
  return { status, type: type?.toLowerCase() ?? null, body: buffer.subarray(split + 4) };
}

/**
 * @typedef {object} PublishInput
 * @property {string} ticket
 * @property {number} pr
 * @property {string} head
 * @property {string} surface
 * @property {boolean} holdsRealPeopleData
 * @property {string[]} files
 * @property {string} repo the public repository, `owner/name`
 * @property {string} [privateRepo]
 * @property {number} [privateIssue]
 *
 * @typedef {object} PublishDeps
 * @property {(command: string, args: string[]) => Promise<{ code: number, stdout: Buffer, stderr: string, missing?: boolean }>} run
 * @property {(line: string) => void} log
 * @property {(line: string) => void} error
 * @property {string} platform
 */

/**
 * @param {PublishInput} input
 * @param {PublishDeps} deps
 * @returns {Promise<{ exit: number, status: string, links?: string[] }>}
 */
export async function publishEvidence(input, deps) {
  const { run, log, error, platform } = deps;
  const stop = (exit, status, ...lines) => {
    for (const line of lines) {
      error(line);
    }
    return { exit, status };
  };
  const { pr, head, repo } = input;

  // Usage and local facts first: nothing here talks to GitHub.
  const usage = [];
  if (!FULL_SHA.test(head ?? "")) {
    usage.push("--head must be the full 40-character commit id, in lower case");
  }
  if (!Number.isInteger(pr) || pr < 1) {
    usage.push("--pr must be a pull request number");
  }
  if (!TICKET.test(input.ticket ?? "")) {
    usage.push("--ticket must name the ticket, for example harness-v2/43");
  }
  if (!REPO.test(repo ?? "")) {
    usage.push("the public repository must be owner/name");
  }
  if (!input.files?.length) {
    usage.push("give at least one screenshot or recording");
  }
  for (const file of input.files ?? []) {
    if (!existsSync(file) || !statSync(file).isFile()) {
      usage.push(`${file} is not a file`);
    }
  }
  const route = routeEvidence(input);
  const isPrivate = route === ROUTES.privateIssue;
  if (isPrivate && (!REPO.test(input.privateRepo ?? "") || !Number.isInteger(input.privateIssue))) {
    usage.push(
      `evidence for surface "${input.surface}" goes to a private issue: give --private-repo owner/name and --private-issue <number> (or EVIDENCE_PRIVATE_REPO and EVIDENCE_PRIVATE_ISSUE)`,
    );
  }
  if (usage.length > 0) {
    return stop(2, "usage", ...usage);
  }
  if (isPrivate && input.privateRepo.toLowerCase() === repo.toLowerCase()) {
    return stop(
      4,
      "refused",
      `${input.privateRepo} is the public repository: the private issue must be in another, private one`,
    );
  }
  const names = input.files.map((file) => basename(file));
  const twice = names.find((name, at) => names.indexOf(name) !== at);
  if (twice) {
    return stop(
      4,
      "refused",
      `two files are named ${twice}: rename one, the comment would be ambiguous`,
    );
  }

  const plans = input.files.map((file) => {
    const name = basename(file);
    const extension = name.split(".").pop();
    const width = imageWidth(readFileSync(file), extension);
    return { file, name, before: statSync(file).size, plan: planFile({ name, width }) };
  });
  const refused = plans.filter((entry) => entry.plan.action === "refuse");
  if (refused.length > 0) {
    return stop(4, "refused", ...refused.map((entry) => entry.plan.reason));
  }
  const wrongHead = input.files.filter((file) => findStamp(file) !== head);
  if (wrongHead.length > 0) {
    return stop(
      4,
      "refused",
      ...wrongHead.map((file) => {
        const stamp = findStamp(file);
        return stamp
          ? `${basename(file)} was made from head ${stamp.slice(0, 7)}, not ${head.slice(0, 7)}: make it again from this head`
          : `${basename(file)} has no ${STAMP_FILE} stamp, so its head is unknown: run the device flow (it stamps its output), or from the checkout at ${head.slice(0, 7)} run \`node scripts/publish-evidence.mjs --stamp <folder>\``;
      }),
    );
  }

  // The tools.
  const problems = [];
  const version = await run("gh", ["--version"]);
  if (version.missing) {
    problems.push(
      "gh is not installed: install it from https://cli.github.com (Windows: `winget install GitHub.cli`, macOS: `brew install gh`)",
    );
  } else {
    const old = checkGhVersion(text(version));
    if (old) {
      problems.push(old);
    }
    const auth = await run("gh", ["auth", "status"]);
    if (auth.code !== 0) {
      problems.push("gh is not signed in: run `gh auth login`");
    }
  }
  if (plans.some((entry) => entry.plan.action !== "copy")) {
    const ffmpeg = await run("ffmpeg", ["-version"]);
    if (ffmpeg.code !== 0 || ffmpeg.missing) {
      const how = INSTALL_FFMPEG[platform] ?? "`sudo apt install ffmpeg` (or your package manager)";
      problems.push(
        `ffmpeg is not installed, and these files need it to be compressed: install it with ${how}`,
      );
    }
  }
  if (problems.length > 0) {
    return stop(3, "environment", ...problems);
  }

  // The head: the evidence must be of the pull request's head as it is now.
  const view = await run("gh", [
    "pr",
    "view",
    String(pr),
    "--repo",
    repo,
    "--json",
    "headRefOid",
    "--jq",
    ".headRefOid",
  ]);
  const prHead = text(view);
  if (view.code !== 0 || !FULL_SHA.test(prHead)) {
    return stop(
      5,
      "failed",
      `could not read the head of pull request ${pr}: ${firstLine(view.stderr)}`,
    );
  }
  if (prHead !== head) {
    return stop(
      4,
      "refused",
      `--head ${head.slice(0, 7)} is not the head of pull request ${pr}, which is ${prHead.slice(0, 7)}: make the evidence from the current head`,
    );
  }

  const target = isPrivate
    ? { repo: input.privateRepo, number: input.privateIssue, command: "issue" }
    : { repo, number: pr, command: "pr" };
  if (isPrivate) {
    const privacy = await run("gh", ["api", `repos/${input.privateRepo}`, "--jq", ".private"]);
    if (privacy.code !== 0 || text(privacy) !== "true") {
      return stop(
        4,
        "refused",
        `${input.privateRepo} is not private, or GitHub did not say so (${firstLine(privacy.stderr) || `answered "${text(privacy)}"`}): app and admin evidence is never posted anywhere else`,
      );
    }
  }
  log(`Route: ${route} (surface "${input.surface}")`);

  const listComments = async (where) => {
    const result = await run("gh", [
      "api",
      `repos/${where.repo}/issues/${where.number}/comments`,
      "--paginate",
      "--slurp",
    ]);
    if (result.code !== 0) {
      throw new Error(
        `could not list the comments of ${where.repo}#${where.number}: ${firstLine(result.stderr)}`,
      );
    }
    return JSON.parse(text(result)).flat();
  };
  const evidenceKey = { kind: "evidence", pr, head };
  const pointerKey = { kind: "pointer", pr, head };
  let evidenceDone;
  let pointerDone = true;
  try {
    evidenceDone = hasMarker(await listComments(target), evidenceKey);
    if (isPrivate) {
      pointerDone = hasMarker(await listComments({ repo, number: pr }), pointerKey);
    }
  } catch (cause) {
    return stop(5, "failed", cause.message);
  }
  if (evidenceDone && pointerDone) {
    log(`Evidence for head ${head.slice(0, 7)} is already published: nothing was posted.`);
    return { exit: 0, status: "already-published" };
  }

  const links = [];
  if (!evidenceDone) {
    const scratch = mkdtempSync(join(tmpdir(), "publish-evidence-"));
    try {
      const uploads = [];
      const tooBig = [];
      for (const entry of plans) {
        let path = entry.file;
        if (entry.plan.action !== "copy") {
          path = join(scratch, entry.plan.outName);
          const result = await run("ffmpeg", ffmpegArgs(entry.plan, entry.file, path));
          if (result.code !== 0) {
            return stop(
              5,
              "failed",
              `ffmpeg could not compress ${entry.name}: ${firstLine(result.stderr)}`,
            );
          }
        }
        const after = statSync(path).size;
        log(formatSizeLine({ name: entry.plan.outName, before: entry.before, after }));
        const size = checkUploadSize({ name: entry.plan.outName, bytes: after });
        if (!size.ok) {
          tooBig.push(size.reason);
        }
        uploads.push({ path, name: entry.plan.outName, bytes: after });
      }
      if (tooBig.length > 0) {
        return stop(
          4,
          "refused",
          ...tooBig,
          "nothing was posted: make the file smaller or leave it out on purpose",
        );
      }

      const posted = await postAndVerify({ run, log, error, uploads, target, input });
      if (!posted.ok) {
        return { exit: 5, status: "failed" };
      }
      links.push(posted.url);
    } finally {
      rmSync(scratch, { recursive: true, force: true });
    }
  }

  if (isPrivate && !pointerDone) {
    const body = [
      evidenceMarker(pointerKey),
      `Visual evidence for head \`${head.slice(0, 7)}\` is on private issue ${input.privateIssue}.`,
    ].join("\n");
    const result = await run("gh", ["pr", "comment", String(pr), "--repo", repo, "--body", body]);
    if (result.code !== 0) {
      return stop(
        5,
        "failed",
        `the evidence is on the private issue, but the pointer on pull request ${pr} was not posted: ${firstLine(result.stderr)}`,
        "run the same command again: it posts only the pointer",
      );
    }
    links.push(text(result));
  }
  log(`Published evidence for head ${head.slice(0, 7)}:`);
  for (const link of links) {
    log(`  ${link}`);
  }
  return { exit: 0, status: "published", links };
}

/** Posts one comment with the attachments, reads it back, and removes it when it does not hold. */
async function postAndVerify({ run, log, error, uploads, target, input }) {
  const { head, pr, repo } = input;
  const body = [
    evidenceMarker({ kind: "evidence", pr, head }),
    `**Visual evidence** for head \`${head}\``,
    "",
    `Ticket ${input.ticket}, pull request ${repo}#${pr}, surface ${input.surface}.`,
    "",
    ...uploads.map((upload) => `- ${upload.name}`),
  ].join("\n");
  const args = [
    target.command,
    "comment",
    String(target.number),
    "--repo",
    target.repo,
    "--body",
    body,
  ];
  for (const upload of uploads) {
    args.push("--attach", upload.path);
  }
  const post = await run("gh", args);
  if (post.code !== 0) {
    error(`gh could not post the evidence: ${firstLine(post.stderr)}`);
    return { ok: false };
  }
  const url = text(post).split("\n").pop();
  const id = /issuecomment-(\d+)/.exec(url)?.[1];
  if (!id) {
    error(
      `gh posted the comment but did not say which one (${url}): check it by hand, it was not verified`,
    );
    return { ok: false };
  }
  log(`Posted ${url}`);

  const problems = await readBack({ run, uploads, target, id });
  if (problems.length === 0) {
    log(
      `Read back ${uploads.length} attachment(s) signed in: size and type match, each shown as an image or a player.`,
    );
    return { ok: true, url };
  }
  for (const problem of problems) {
    error(problem);
  }
  const removed = await run("gh", [
    "api",
    "-X",
    "DELETE",
    `repos/${target.repo}/issues/comments/${id}`,
  ]);
  error(
    removed.code === 0
      ? "the comment was removed and the evidence is not reported: run the command again"
      : `the comment could not be removed: delete ${url} by hand`,
  );
  return { ok: false };
}

async function readBack({ run, uploads, target, id }) {
  const comment = await run("gh", ["api", `repos/${target.repo}/issues/comments/${id}`]);
  if (comment.code !== 0) {
    return [`could not read the posted comment back: ${firstLine(comment.stderr)}`];
  }
  const found = extractAttachments(JSON.parse(text(comment)).body ?? "");
  if (found.length !== uploads.length) {
    return [`the comment holds ${found.length} attachment(s), but ${uploads.length} were uploaded`];
  }
  const problems = [];
  for (const [at, upload] of uploads.entries()) {
    const { url, shownAs } = found[at];
    const type = contentTypeOf(upload.name);
    const wanted = type.startsWith("video/") ? "player" : "image";
    if (shownAs !== wanted) {
      problems.push(
        `${upload.name} is posted as a ${shownAs}, not as ${wanted === "image" ? "an image" : "a player"}: GitHub would not show it`,
      );
    }
    const answer = await run("gh", ["api", "--include", url]);
    const parsed = answer.code === 0 ? parseHttpAnswer(answer.stdout) : null;
    if (parsed?.status !== 200) {
      problems.push(
        `${upload.name} could not be read back signed in at ${url}: ${firstLine(answer.stderr) || `HTTP ${parsed?.status}`}`,
      );
      continue;
    }
    if (parsed.body.length !== upload.bytes) {
      problems.push(
        `${upload.name} reads back with another size: uploaded ${upload.bytes} bytes, got ${parsed.body.length}`,
      );
    }
    if (parsed.type !== type) {
      problems.push(
        `${upload.name} reads back with another type: uploaded ${type}, got ${parsed.type}`,
      );
    }
  }
  return problems;
}
