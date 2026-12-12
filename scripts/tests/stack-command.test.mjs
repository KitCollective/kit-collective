/**
 * The stack door started as a command (ENG-31): `node scripts/stack.mjs <verb>` in a child process,
 * never through main(). Each test builds a throwaway world: a bare `origin`, a checkout that holds
 * a copy of the door and a factory.config.json, a temporary HOME with a fake gh-stack binary, and a
 * fake `gh` first on the PATH that records every call and answers like GitHub would. Nothing reads
 * the real HOME, the real origin or the network.
 *
 * The fake binary cannot have the pinned SHA-256 (no file can, but the real release asset). Where a
 * verb must get past the pin, a preload (`node --import`) answers the pinned digest for the fake
 * binary's exact bytes and hashes everything else for real; the door's pin check itself runs as is.
 */
import "./offline-github.mjs";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  chmodSync,
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { assetName, PIN } from "../stack.mjs";

const SCRIPTS = join(dirname(fileURLToPath(import.meta.url)), "..");
const DOOR_FILES = [
  "stack.mjs",
  "ticket-startable.mjs",
  join("lib", "pr-checks.mjs"),
  join("lib", "review-risk.mjs"),
];
const FAKE_BINARY = "fake gh-stack binary for the stack door tests\n";
const LAYER = "stack/eff-01";

const FAKE_GH = `#!/usr/bin/env node
const { appendFileSync } = require("node:fs");
const args = process.argv.slice(2);
appendFileSync(process.env.FAKE_GH_LOG, JSON.stringify(args) + "\\n");
const [a, b] = args;
if (a === "extension" && b === "list") {
  console.log("gh stack\\tgithub/gh-stack\\t${PIN.version}");
} else if (a === "stack") {
  console.log("fake gh stack " + args.slice(1).join(" "));
} else if (a === "pr" && b === "list") {
  const head = args[args.indexOf("--head") + 1];
  console.log(JSON.stringify([{ number: 41, baseRefName: "development", headRefName: head, state: "OPEN", isDraft: false }]));
} else if (a === "pr" && b === "view") {
  console.log(JSON.stringify({ headRefName: "${LAYER}", baseRefName: "development", state: "OPEN" }));
} else if (a === "pr" && b === "checks") {
  console.log(JSON.stringify([{ name: "ci", bucket: "pass" }]));
} else {
  console.error("fake gh: unexpected " + args.join(" "));
  process.exit(1);
}
`;

const PIN_PRELOAD = `import crypto from "node:crypto";
import { syncBuiltinESMExports } from "node:module";
const fake = Buffer.from(process.env.FAKE_GH_STACK_BYTES);
const real = crypto.createHash;
crypto.createHash = (algorithm, ...rest) => {
  const hash = real(algorithm, ...rest);
  let seen = Buffer.alloc(0);
  return {
    update(data) { seen = Buffer.concat([seen, Buffer.from(data)]); hash.update(data); return this; },
    digest(encoding) {
      return algorithm === "sha256" && seen.equals(fake) ? process.env.FAKE_GH_STACK_SHA256 : hash.digest(encoding);
    },
  };
};
syncBuiltinESMExports();
`;

function run(cwd, command, args, env) {
  const result = spawnSync(command, args, { cwd, env, encoding: "utf8" });
  assert.equal(result.status, 0, `${command} ${args.join(" ")}: ${result.stderr}`);
  return result.stdout.trim();
}

/** Runs git with `env`, so the setup reads no global or system git config of this machine. */
const gitWith = (env, cwd, ...args) =>
  run(
    cwd,
    "git",
    [
      "-c",
      "user.name=Stack Test",
      "-c",
      "user.email=stack-test@example.invalid",
      "-c",
      "commit.gpgsign=false",
      "-c",
      "init.defaultBranch=development",
      ...args,
    ],
    env,
  );

/**
 * A throwaway world. `onLayer` leaves the checkout on the bottom layer branch with one commit of
 * its own, as `add` would have left it after a first commit.
 */
function world(t, { onLayer = false } = {}) {
  // The real path: the door's entry guard compares it with argv[1] (macOS tmpdir is a symlink).
  const root = realpathSync(mkdtempSync(join(tmpdir(), "stack-command-")));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const origin = join(root, "origin.git");
  const repo = join(root, "repo");
  const home = join(root, "home");
  const bin = join(root, "bin");
  mkdirSync(repo);
  mkdirSync(bin);
  mkdirSync(home);

  // One clean environment for the setup and for the door: no GH_, GITHUB_, GIT_ or XDG_ variable of
  // this machine, a temporary HOME, no system git config.
  const log = join(root, "gh.log");
  writeFileSync(log, "");
  const env = { ...process.env };
  for (const name of Object.keys(env)) {
    if (/^(GH_|GITHUB_|GIT_|XDG_)/.test(name)) {
      delete env[name];
    }
  }
  Object.assign(env, {
    HOME: home,
    PATH: `${bin}:${process.env.PATH}`,
    GIT_CONFIG_NOSYSTEM: "1",
    FAKE_GH_LOG: log,
    FAKE_GH_STACK_BYTES: FAKE_BINARY,
    FAKE_GH_STACK_SHA256: PIN.sha256[assetName(process)],
  });
  const git = (cwd, ...args) => gitWith(env, cwd, ...args);

  git(root, "init", "--bare", "--quiet", origin);
  git(repo, "init", "--quiet");
  for (const file of DOOR_FILES) {
    mkdirSync(dirname(join(repo, "scripts", file)), { recursive: true });
    copyFileSync(join(SCRIPTS, file), join(repo, "scripts", file));
  }
  writeFileSync(
    join(repo, "factory.config.json"),
    JSON.stringify({
      lanes: { integration: "development" },
      github: { ownerRepo: "Example/stack-test" },
      stack: { maxLayers: 3 },
    }),
  );
  git(repo, "add", ".");
  git(repo, "commit", "--quiet", "-m", "base");
  git(repo, "remote", "add", "origin", origin);
  git(repo, "push", "--quiet", "origin", "development");
  git(repo, "fetch", "--quiet", "origin");
  if (onLayer) {
    git(repo, "switch", "--quiet", "-c", LAYER, "origin/development");
    writeFileSync(join(repo, "layer.txt"), "the layer's own change\n");
    git(repo, "add", "layer.txt");
    git(repo, "commit", "--quiet", "-m", "layer");
  }

  const extension = join(home, ".local", "share", "gh", "extensions", "gh-stack");
  mkdirSync(extension, { recursive: true });
  writeFileSync(join(extension, "gh-stack"), FAKE_BINARY);
  writeFileSync(join(bin, "gh"), FAKE_GH);
  chmodSync(join(bin, "gh"), 0o755);
  writeFileSync(join(root, "pin-preload.mjs"), PIN_PRELOAD);

  const issues = join(root, "tracker", "eff", "issues");
  mkdirSync(issues, { recursive: true });
  const ticket = join(issues, "01-first-layer.md");
  writeFileSync(
    ticket,
    "# 01 First layer\n\nStatus: ready\nBlocked by: none\nwrite-scope: docs/x.md\n",
  );

  return {
    repo,
    ticket,
    binary: join(extension, "gh-stack"),
    /** Starts the door as a command; `pinned: false` leaves the fake binary's real checksum. */
    door(args, { pinned = true } = {}) {
      const preload = pinned ? ["--import", join(root, "pin-preload.mjs")] : [];
      return spawnSync(
        process.execPath,
        [...preload, join(repo, "scripts", "stack.mjs"), ...args],
        {
          cwd: repo,
          env,
          encoding: "utf8",
          timeout: 60_000,
        },
      );
    },
    ghCalls: () =>
      readFileSync(log, "utf8")
        .split("\n")
        .filter(Boolean)
        .map((line) => JSON.parse(line).join(" ")),
    branch: () => git(repo, "branch", "--show-current"),
  };
}

const said = (result) =>
  `exit ${result.status}\nstdout: ${result.stdout}\nstderr: ${result.stderr}`;

test("add runs as a command: exit 0, the bottom layer branch, and gh stack init", (t) => {
  const w = world(t);
  const result = w.door(["add", "eff/01", "--ticket-file", w.ticket]);
  assert.equal(result.status, 0, said(result));
  assert.doesNotMatch(result.stderr, /unsettled top-level await/);
  assert.equal(w.branch(), LAYER);
  assert.ok(w.ghCalls().includes(`stack init --base development ${LAYER}`), w.ghCalls().join("\n"));
  assert.match(result.stdout, /bottom layer stack\/eff-01 from origin\/development/);
});

test("add as a command still refuses a ticket that may not start", (t) => {
  const w = world(t);
  writeFileSync(w.ticket, "# 01 First layer\n\nStatus: draft\nBlocked by: none\n");
  const result = w.door(["add", "eff/01", "--ticket-file", w.ticket]);
  assert.equal(result.status, 1, said(result));
  assert.match(result.stderr, /refused: eff\/01 may not be a layer:\nStatus is draft/);
  assert.equal(w.branch(), "development");
  assert.ok(!w.ghCalls().some((call) => call.startsWith("stack ")));
});

test("submit runs as a command: gh stack submit --auto from the top layer", (t) => {
  const w = world(t, { onLayer: true });
  const result = w.door(["submit"]);
  assert.equal(result.status, 0, said(result));
  assert.ok(w.ghCalls().includes("stack submit --auto"), w.ghCalls().join("\n"));
  assert.match(result.stdout, /submitted 1 layer$/m);
});

test("rebase runs as a command: gh stack rebase on the layer", (t) => {
  const w = world(t, { onLayer: true });
  const result = w.door(["rebase"]);
  assert.equal(result.status, 0, said(result));
  assert.ok(w.ghCalls().includes("stack rebase"), w.ghCalls().join("\n"));
  assert.match(result.stdout, /rebased 1 layer$/m);
});

test("push runs as a command: gh stack push with a lease", (t) => {
  const w = world(t, { onLayer: true });
  const result = w.door(["push"]);
  assert.equal(result.status, 0, said(result));
  assert.ok(w.ghCalls().includes("stack push"), w.ghCalls().join("\n"));
  assert.match(result.stdout, /pushed 1 layer with a lease/);
});

test("merge runs as a command: the green layer goes to gh stack merge", (t) => {
  const w = world(t, { onLayer: true });
  const result = w.door(["merge", "41"]);
  assert.equal(result.status, 0, said(result));
  const calls = w.ghCalls();
  assert.ok(calls.includes("pr checks 41 --required --json name,bucket"), calls.join("\n"));
  assert.ok(calls.includes("stack merge 41 --yes"), calls.join("\n"));
  assert.match(result.stdout, /layers up to #41 are in the merge queue/);
});

test("status runs as a command: the layers of this branch and their pull requests", (t) => {
  const w = world(t, { onLayer: true });
  const result = w.door(["status"]);
  assert.equal(result.status, 0, said(result));
  assert.match(result.stdout, /stack of stack\/eff-01: 1 of at most 3 layers/);
  assert.match(result.stdout, /1\. stack\/eff-01 #41 base development OPEN/);
  assert.ok(!w.ghCalls().some((call) => call.startsWith("stack ")));
});

test("a binary off the pin is refused with the steps that install the release asset", (t) => {
  const w = world(t, { onLayer: true });
  const result = w.door(["push"], { pinned: false });
  assert.equal(result.status, 1, said(result));
  const asset = assetName(process);
  const expected = PIN.sha256[asset];
  assert.match(result.stderr, /has checksum [0-9a-f]{64}, not the pinned/);
  assert.match(result.stderr, /gh extension install github\/gh-stack --pin v0\.3\.0/);
  assert.match(result.stderr, /re-signs/);
  const download = `${w.binary}.download`;
  const steps = [
    `gh release download ${PIN.version} --repo ${PIN.repository} --pattern ${asset} --output ${download}`,
    `shasum -a 256 ${download}   # must print ${expected}`,
    `mv ${download} ${w.binary}`,
    `chmod +x ${w.binary}`,
  ];
  for (const step of steps) {
    assert.ok(
      result.stderr.includes(`\n  ${step}`),
      `missing step "${step}" in:\n${result.stderr}`,
    );
  }
  assert.ok(!w.ghCalls().some((call) => call.startsWith("stack ")));
});

test("the setup reads no git config of the machine: a failing global hook does not reach it", (t) => {
  // A machine whose global git config points at a hook that always fails: every commit of the
  // setup would be refused if the setup read that config.
  const hostile = realpathSync(mkdtempSync(join(tmpdir(), "stack-command-hostile-")));
  t.after(() => rmSync(hostile, { recursive: true, force: true }));
  const hooks = join(hostile, "hooks");
  mkdirSync(hooks);
  writeFileSync(join(hooks, "pre-commit"), "#!/bin/sh\nexit 1\n");
  chmodSync(join(hooks, "pre-commit"), 0o755);
  writeFileSync(join(hostile, ".gitconfig"), `[core]\n\thooksPath = ${hooks}\n`);
  const realHome = process.env.HOME;
  process.env.HOME = hostile;
  t.after(() => {
    process.env.HOME = realHome;
  });
  const w = world(t, { onLayer: true });
  assert.equal(w.branch(), LAYER);
});
