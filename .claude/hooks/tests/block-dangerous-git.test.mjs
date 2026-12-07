import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { resolveBash } from "../shell-command.mjs";

const HOOK = join(dirname(fileURLToPath(import.meta.url)), "..", "block-dangerous-git.sh");
const SHA = "0123456789abcdef0123456789abcdef01234567";

const bash = resolveBash({
  platform: process.platform,
  env: process.env,
  exists: existsSync,
  gitExecPath: () => spawnSync("git", ["--exec-path"], { encoding: "utf8" }).stdout?.trim() ?? "",
});

function runHook(command) {
  const result = spawnSync(bash, [HOOK], { input: JSON.stringify({ command }), encoding: "utf8" });
  let body;
  try {
    body = JSON.parse(result.stdout.trim().split("\n").pop() || "{}");
  } catch {
    body = { permission: "invalid", stdout: result.stdout };
  }
  return { status: result.status, permission: body.permission };
}

const allowed = (command) => {
  const result = runHook(command);
  assert.equal(result.permission, "allow", `expected allow: ${command}`);
  assert.equal(result.status, 0);
};
const denied = (command) => {
  const result = runHook(command);
  assert.equal(result.permission, "deny", `expected deny: ${command}`);
  assert.equal(result.status, 2);
};

test("allows the leased rebase push of a claude/ branch, with its exact sha", () => {
  allowed(
    `git push --force-with-lease=claude/waitlist-consent-02-confirm:${SHA} origin HEAD:claude/waitlist-consent-02-confirm`,
  );
  allowed(`git push --force-with-lease=claude/a/b.c_d:${SHA} origin HEAD:claude/a/b.c_d`);
});

test("still allows a plain push and the other safe git commands", () => {
  allowed("git push origin HEAD:claude/x");
  allowed("git push -u origin claude/x");
  allowed("git status");
});

test("denies a bare force push in every spelling", () => {
  denied("git push --force origin claude/x");
  denied("git push -f origin claude/x");
  denied("git push origin claude/x --force");
  denied("git push --force-if-includes origin claude/x");
  denied("git push origin claude/x -f");
  denied("git push -fu origin claude/x");
});

test("denies a lease without a ref or without a full sha", () => {
  denied("git push --force-with-lease origin HEAD:claude/x");
  denied("git push --force-with-lease=claude/x origin HEAD:claude/x");
  denied(`git push --force-with-lease=claude/x:${SHA.slice(0, 39)} origin HEAD:claude/x`);
  denied(`git push --force-with-lease=claude/x:${SHA}0 origin HEAD:claude/x`);
  denied(`git push --force-with-lease=claude/x:${SHA.toUpperCase()} origin HEAD:claude/x`);
  denied("git push --force-with-lease=claude/x:HEAD origin HEAD:claude/x");
});

test("denies a +refspec, with or without a lease", () => {
  denied("git push origin +HEAD:claude/x");
  denied(`git push --force-with-lease=claude/x:${SHA} origin +HEAD:claude/x`);
});

test("denies a leased push to any branch that does not start with claude/", () => {
  for (const branch of [
    "main",
    "development",
    "release/1.0",
    "staging",
    "production",
    "engineer/x",
    "t3/x",
    "claude",
  ]) {
    denied(`git push --force-with-lease=${branch}:${SHA} origin HEAD:${branch}`);
  }
});

test("denies a lease and a refspec that name different branches", () => {
  denied(`git push --force-with-lease=claude/x:${SHA} origin HEAD:claude/y`);
  denied(`git push --force-with-lease=claude/x:${SHA} origin HEAD:main`);
  denied(`git push --force-with-lease=claude/x:${SHA} origin HEAD:development`);
});

test("denies another remote, another source, or a path out of claude/", () => {
  denied(`git push --force-with-lease=claude/x:${SHA} upstream HEAD:claude/x`);
  denied(`git push --force-with-lease=claude/x:${SHA} origin main:claude/x`);
  denied(`git push --force-with-lease=claude/x:${SHA} origin HEAD:claude/../main`);
  denied(`git push --force-with-lease=claude/../main:${SHA} origin HEAD:claude/../main`);
});

test("denies anything added around the one allowed command", () => {
  const push = `git push --force-with-lease=claude/x:${SHA} origin HEAD:claude/x`;
  denied(`${push} && git push --force origin main`);
  denied(`${push}; git reset --hard`);
  denied(`${push} | cat`);
  denied(`${push} --force`);
  denied(`${push} main`);
  denied(`${push}\ngit push --force origin development`);
  denied(`echo ok && ${push}`);
  denied(`git -C ../other push --force-with-lease=claude/x:${SHA} origin HEAD:claude/x`);
  denied(`git push --force-with-lease=claude/x:${SHA} origin "HEAD:claude/x"`);
  denied(`git push --force-with-lease=claude/x:${SHA} origin HEAD:claude/x $(rm -rf .)`);
});

test("denies a forced push however the command is spelled (git -C, quotes, git.exe, flag last)", () => {
  denied("git -C . push -f origin main");
  denied("git -C . push -f origin claude/x");
  denied("git -C . push origin +HEAD:main");
  denied("git -C . push origin +HEAD:claude/x");
  denied('git push origin "+HEAD:claude/x"');
  denied("git push origin '+HEAD:claude/x'");
  denied("git.exe push -f origin claude/x");
  denied("git.exe push origin +HEAD:claude/x");
  denied("git -c user.name=x push origin claude/x --force");
  denied("git -C . push origin claude/x --force-with-lease");
  denied(`git -C . push --force-with-lease=claude/x:${SHA} origin HEAD:claude/x`);
  denied("git push origin claude/x -f");
  denied("git -C . push origin claude/x -fu");
});

test("denies a push to main, development, a release branch or a mirror, forced or not", () => {
  denied("git push origin main");
  denied("git push origin HEAD:main");
  denied("git push origin HEAD:refs/heads/main");
  denied("git push origin development");
  denied("git push origin HEAD:development");
  denied("git push origin :development");
  denied('git push origin "HEAD:main"');
  denied("git push origin release/1.0");
  denied("git push origin HEAD:release/1.0");
  denied("git push origin staging");
  denied("git push origin production");
  denied("git -C . push origin main");
  denied("git push --mirror origin");
});

test("does not deny ordinary pushes whose names only look like those", () => {
  allowed("git push -u origin claude/x");
  allowed("git push origin HEAD:claude/release-notes");
  allowed("git push origin claude/main-menu");
  allowed("git push origin HEAD:claude/my-fix");
  allowed("git push origin claude/a+b");
  allowed("git push origin --delete claude/old-branch");
  allowed("git -C ../other push origin claude/x");
});

test("keeps denying the other destructive commands", () => {
  denied("git reset --hard origin/development");
  denied("git clean -fd");
  denied("git branch -D claude/x");
  denied("git checkout .");
  denied("git restore .");
});

// Spellings the shell or git read differently from the text as typed (review round 2). Each group
// is checked against the hook, and its `runner` subset through the whole runner as Bash and as
// PowerShell, the way Claude Code calls it.
const SPELLINGS = {
  "quotes or backslashes inside a word": {
    denied: [
      'git push "-f" origin claude/x',
      'git push -"f" origin claude/x',
      "git push \\-f origin claude/x",
      "git push --for'ce' origin claude/x",
      "git push origin \\+HEAD:claude/x",
      'git push origin ""+HEAD:claude/x',
      'git push origin HEAD:"main"',
      "git push origin HEAD:ma\\in",
      "git push origin 'ma'in",
      'git push origin HEAD:dev"elop"ment',
      'git push --mir"ror" origin',
    ],
    runner: ['git push "-f" origin claude/x', "git push origin 'ma'in"],
  },
  "a line continuation": {
    denied: [
      "git push \\\n -f origin claude/x",
      "git push origin \\\n +HEAD:claude/x",
      "git push origin \\\n main",
      "git \\\n push --force origin claude/x",
      "git p\\\nush -f origin claude/x",
    ],
    runner: ["git push \\\n -f origin claude/x", "git push origin \\\n main"],
  },
  "git under another name": {
    denied: [
      '"git" push -f origin claude/x',
      "'git' push origin main",
      "git.EXE push -f origin claude/x",
      "GIT push origin +HEAD:claude/x",
      '"C:\\Program Files\\Git\\cmd\\git.exe" push origin +HEAD:main',
      "/usr/lib/git-core/git-push -f origin claude/x",
      'bash -c "git push origin +HEAD:main"',
      "sh -c 'git push -f origin claude/x'",
      "cat <<EOF | bash\ngit push -f origin claude/x\nEOF",
      "sudo git push -f origin main",
      "env X=1 git push origin main",
      "xargs git push origin main",
      "{ git push -f origin claude/x; }",
    ],
    runner: [
      "git.EXE push -f origin claude/x",
      '"C:\\Program Files\\Git\\cmd\\git.exe" push origin +HEAD:main',
    ],
  },
  "git's short forms of a ref or an option": {
    denied: [
      "git push origin HEAD:heads/main",
      "git push origin heads/development",
      "git push origin HEAD:heads/release/1.0",
      "git push origin :heads/main",
      "git push --delete origin heads/main",
      "git push --force-w origin claude/x",
      "git push --mir origin",
      "git push origin :",
      "git push origin HEAD:MAIN",
      "git --git-dir=.git push origin heads/staging",
    ],
    runner: ["git push origin HEAD:heads/main", "git push --force-w origin claude/x"],
  },
  "flags and refspecs in another order": {
    denied: [
      "git -C . -c core.x=1 --no-pager push origin +main",
      "git push origin -d development",
      "git push -o x -f origin claude/x",
      "git push origin -- +HEAD:claude/x",
      "git push --no-thin --force origin claude/x",
      "git push origin HEAD:claude/x HEAD:main",
      "git push origin tag v1 +HEAD:claude/x",
      "git push origin HEAD~1:main",
      "git push origin HEAD:refs/heads/main 2>&1 | tee log",
    ],
    runner: ["git push origin -d development", "git push origin HEAD:claude/x HEAD:main"],
  },
  "config given on the command line": {
    denied: [
      "git -c alias.up=push up -f origin claude/x",
      "git -c remote.origin.push=+HEAD:refs/heads/main push origin",
      "git -c remote.origin.mirror=true push origin",
      "git --config-env=alias.up=PUSH_ALIAS up origin",
      "git -c alias.st=status st",
      "git -c Alias.up=push up",
      "GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=alias.up GIT_CONFIG_VALUE_0=push git up -f origin main",
    ],
    runner: [
      "git -c alias.up=push up -f origin claude/x",
      "git -c remote.origin.push=+HEAD:refs/heads/main push origin",
    ],
  },
  "a PowerShell backtick": {
    denied: [
      "git push origin `+HEAD:main",
      "git push `-f origin claude/x",
      "git push origin `+HEAD:claude/x",
    ],
    runner: ["git push origin `+HEAD:main", "git push `-f origin claude/x"],
  },
  "a push the hook cannot read or does not know": {
    denied: [
      'git push origin "$BRANCH"',
      "git push $(echo origin) claude/x",
      "git push origin HEAD:claude/{x,y}",
      "git push origin 'refs/heads/*:refs/heads/*'",
      '"$(command -v git)" push origin claude/x',
      "git push --all origin",
      "git push --prune origin",
      "git push --repo=origin",
      "git push --receive-pack=x origin claude/x",
      "git push -x origin claude/x",
      'git push origin "unclosed',
      "$(echo git) push -f origin main",
      "`echo git` push origin main",
      "diff <(git push -f origin main) x",
    ],
    runner: ['git push origin "$BRANCH"', "git push --all origin"],
  },
};

const RUNNER = join(dirname(HOOK), "ratchets.mjs");
const TOOLS = ["Bash", "PowerShell"];

function runRunner(tool, command) {
  const result = spawnSync(process.execPath, [RUNNER], {
    input: JSON.stringify({ tool_name: tool, tool_input: { command } }),
    encoding: "utf8",
  });
  return { status: result.status, stderr: result.stderr };
}

for (const [group, { denied: spellings, runner }] of Object.entries(SPELLINGS)) {
  test(`denies a forced or protected push spelled with ${group}`, () => {
    const results = spellings.map((command) => ({ command, ...runHook(command) }));
    const passed = results.filter((r) => r.permission !== "deny" || r.status !== 2);
    assert.deepEqual(
      passed.map((r) => r.command),
      [],
    );
    const denials = results.length - passed.length;
    assert.ok(denials > 0);
    assert.equal(denials, spellings.length);
  });

  test(`the runner denies, as Bash and as PowerShell, a push spelled with ${group}`, () => {
    const results = runner.flatMap((command) =>
      TOOLS.map((tool) => ({ tool, command, ...runRunner(tool, command) })),
    );
    const passed = results.filter(
      (r) => r.status !== 2 || !r.stderr.includes("BLOCKED: destructive git"),
    );
    assert.deepEqual(
      passed.map((r) => `${r.tool}: ${r.command}`),
      [],
    );
    const denials = results.length - passed.length;
    assert.ok(denials > 0);
    assert.equal(denials, runner.length * TOOLS.length);
  });
}

const ORDINARY = [
  'git commit -m "hooks: block a push to main"',
  'git commit -m "docs: say push -f is blocked"',
  "git log --grep push",
  'git commit -m "push"',
  "git push origin HEAD:claude/x",
  "git push --tags",
  "git push origin HEAD",
  "git push origin v1.0",
  "git push --follow-tags --dry-run -o ci.skip origin claude/x",
  "git push origin claude/x && gh pr create --base development",
  "git push origin --delete claude/old-branch",
  "git push -uq origin claude/x 2>&1",
  "git push",
  "git push origin",
  "git push -u origin HEAD",
  "git push origin HEAD:claude/x 2>&1 | tail -5",
  "git push origin tag v1.0",
  "git push --no-verify -n origin claude/x",
  "git --no-pager -C ../x push origin claude/x",
  "git push origin HEAD@{0}:claude/x",
  "{ git push origin claude/x; }",
  "git commit -F - <<'EOF'\nhooks: block a push to main\n\nsay push -f is blocked\nEOF",
  'git commit -m "fix: push the button" && git push origin HEAD:claude/x',
  'git -c user.name=x -c user.email=y commit -m "push to main is blocked"',
  "git fetch origin && git merge origin/development",
  "$out = git.exe push origin claude/x",
  'git -C "$HOME/repo" status',
  'echo "don\'t push"',
];

test("allows a commit whose message mentions a push, and the ordinary pushes", () => {
  const results = ORDINARY.map((command) => ({ command, ...runHook(command) }));
  assert.deepEqual(
    results.filter((r) => r.permission !== "allow" || r.status !== 0).map((r) => r.command),
    [],
  );
});

test("the runner allows, as Bash and as PowerShell, a commit whose message mentions a push", () => {
  for (const command of ORDINARY.slice(0, 2)) {
    for (const tool of TOOLS) {
      const result = runRunner(tool, command);
      assert.equal(result.status, 0, `${tool}: ${command}\n${result.stderr}`);
    }
  }
});
