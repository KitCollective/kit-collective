import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { resolveBash } from "../shell-command.mjs";

const HOOK = join(dirname(fileURLToPath(import.meta.url)), "..", "block-dangerous-git.sh");
const SHA = "0123456789abcdef0123456789abcdef01234567";
const lease = (leaseRef, sha, dest) =>
  `git push --force-with-lease=${leaseRef}:${sha} origin HEAD:${dest}`;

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

// repo-boundary/02: a push may not skip the pre-push hook, nor may a command unhook it.
const SKIPS_THE_HOOK = [
  "git push --no-verify origin claude/x",
  "git push origin claude/x --no-verify",
  "git push --no-veri origin claude/x",
  "git push --no-verify -n origin claude/x",
  "git push --no-verify",
  "git -c core.hooksPath=/dev/null push origin claude/x",
  "git --config-env=core.hooksPath=NOWHERE push origin claude/x",
  "git config core.hooksPath /dev/null",
  "git config core.hookspath elsewhere",
  "git config --local core.hooksPath .git/hooks",
  "git config --global core.hooksPath /tmp/none",
  "git config set core.hooksPath /tmp/none",
  "git config --unset core.hooksPath",
  "git config unset core.hooksPath",
  "git config --replace-all core.hooksPath x",
  "printf -v PATH %s /tmp/x; git push origin claude/x",
  "read PATH <<< /tmp/x && git push origin claude/x",
  "echo ${PATH:=/tmp/x}; git push origin claude/x",
  "git config --file .git/config core.hooksPath .githooks",
  "git config --file=.git/config core.hooksPath .githooks",
  "git config --add core.hooksPath .githooks",
  "git config --global core.hooksPath .githooks",
  "git config -f .git/config core.hooksPath x",
  "git config --remove-section core",
  "git config --rename-section core other",
  "git config core.hooksPath ''",
  "git config core.hooksPath .githooks/..",
  "PATH=/tmp/x:/usr/bin git push origin claude/x",
  "env PATH=/tmp/x git push origin claude/x",
  "export PATH=/tmp/x; git push origin claude/x",
  "NODE_OPTIONS=--require=/tmp/x.js git push origin claude/x",
  "export NODE_OPTIONS=-r/tmp/x && git push",
  "$env:PATH = 'C:\\x'; git push origin claude/x",
];

test("denies a push that skips the pre-push hook, and a command that unhooks it", () => {
  const passed = SKIPS_THE_HOOK.filter((command) => runHook(command).permission !== "deny");
  assert.deepEqual(passed, []);
});

test("the runner denies, as Bash and as PowerShell, skipping and unhooking", () => {
  for (const command of [
    "git push --no-verify origin claude/x",
    "git config core.hooksPath /dev/null",
  ]) {
    for (const tool of TOOLS) {
      assert.equal(runRunner(tool, command).status, 2, `${tool}: ${command}`);
    }
  }
});

test("allows installing and reading the hook, and PATH where nothing is pushed", () => {
  const stopped = [
    "git config core.hooksPath .githooks",
    "git config --local core.hooksPath .githooks",
    "git config core.hooksPath",
    "git config --get core.hooksPath",
    "git config user.name x",
    "PATH=/tmp/x:/usr/bin pnpm test",
    "export PATH=$HOME/bin:$PATH; git status",
    "GIT_TRACE=1 git push origin claude/x",
    "echo $PATH && git push origin claude/x",
    'git commit -m "docs: --no-verify skips the hook" && git push origin claude/x',
    "git commit --no-verify -m x",
  ].filter((command) => runHook(command).permission !== "allow");
  assert.deepEqual(stopped, []);
});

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

// Review round 3. Finding 1: something other than the command's words decides what git runs (an
// alias from a config file that a variable, `-c` or `git config` chose). Finding 2: a character
// the reader does not model ends or splits a push. Each class is closed from the deny side: only
// known shapes pass.
const FAIL_CLOSED = {
  "a git subcommand that is not one of git's own commands": {
    denied: [
      "git up -f origin main",
      "git st",
      "git Push origin main",
      "git psuh origin main",
      "Start-Process git -ArgumentList 'push -f origin main'",
      "& git up origin main",
      "git ,push -f origin main",
      "git send-pack origin main",
      "git http-push https://x/repo.git main",
      "git subtree push --prefix=x origin main",
      "pnpm exec git subtree push --prefix=x origin main",
      "npx git send-pack origin main",
      "git-send-pack origin claude/x",
      "git for-each-repo --config=maintenance.repo push -f origin main",
      "git --exec-path=/tmp/x push origin claude/x",
      "git --unknown-option status",
    ],
    runner: ["git up -f origin main", "Start-Process git -ArgumentList 'push -f origin main'"],
  },
  "a variable that moves where git reads its config or finds its programs": {
    denied: [
      "GIT_CONFIG_GLOBAL=/tmp/x git up origin main",
      "GIT_CONFIG_SYSTEM=/tmp/x git status",
      "HOME=/tmp/x git status",
      "env XDG_CONFIG_HOME=/tmp/x git status",
      "export GIT_CONFIG_GLOBAL=/tmp/x; git status",
      "export HOME=/tmp/x && git log",
      "$env:GIT_CONFIG_GLOBAL = 'C:\\x'; git status",
      // biome-ignore lint/suspicious/noTemplateCurlyInString: PowerShell text, not a template
      "${env:HOME}='C:\\x'; git status",
      "Set-Item env:USERPROFILE C:\\x; git status",
      "Set-Item -Path Env:\\HOMEPATH -Value x; git status",
      'cmd /c "set HOMEDRIVE=X:&& git status"',
      "set GIT_DIR=x& git status",
      "GIT_COMMON_DIR=x git status",
      "GIT_EXEC_PATH=/tmp git status",
      "read -r HOME <<< /tmp; git status",
      "for HOME in /tmp; do git status; done",
      // biome-ignore lint/suspicious/noTemplateCurlyInString: shell text, not a template
      ": ${GIT_CONFIG_GLOBAL:=/tmp/x}; git status",
      "[Environment]::SetEnvironmentVariable('HOME','C:\\x'); git status",
    ],
    runner: ["GIT_CONFIG_GLOBAL=/tmp/x git up origin main", "$env:HOME = 'C:\\x'; git status"],
  },
  "a -c key that is not on the short list of harmless keys": {
    denied: [
      "git -c core.pager=x log",
      "git -c credential.helper=x fetch",
      "git -c core.sshCommand=x fetch",
      "git -c include.path=/tmp/x status",
      'git -c "alias.up=push" up',
      "git -calias.up=push up",
      "git --config-env=core.pager=X log",
      "git clone -c alias.up=push https://x/repo.git y",
      "git clone --config=remote.origin.push=+HEAD:main https://x/repo.git",
    ],
    runner: ["git -c core.pager=x log", "git -c include.path=/tmp/x status"],
  },
  "a git config that writes an alias, a push setting or an include": {
    denied: [
      "git config alias.up push",
      'git config --global alias.up "push -f"',
      "git config set alias.up push",
      "git config remote.origin.push +HEAD:refs/heads/main",
      "git config remote.origin.mirror true",
      "git config push.default matching",
      "git config include.path /tmp/x",
      "git config --global includeIf.gitdir:/x/.path /tmp/y",
      "git config --rename-section alias x",
      "git config -e",
      "git config help.autocorrect 1",
    ],
    runner: ["git config alias.up push", "git config push.default matching"],
  },
  "syntax the reader does not model touching a push": {
    denied: [
      "git push origin claude/x ('main')",
      'git push origin claude/x ("HEAD:main")',
      'git push origin claude/x @("main")',
      "git push origin claude/x @a",
      "git push origin claude/x,main",
      "git push -o x,main origin claude/x",
      "git push --push-option x,main origin claude/x",
      "echo 'git up' | python3 x.py",
      "git push origin claude/x {main}",
      "git push origin claude/x [main]",
      "git push origin claude/x --% -f",
      "git push origin claude/x ma^in",
      "git push origin claude/x %BR%",
      "git push origin claude/x <# x #> main",
      "<# x #> git push origin main",
      "git ('push') -f origin main",
      "git push ('origin') main",
      '&"git"push origin main',
      "git push origin claude/x \u2018main\u2019",
      "git push origin claude/x\u00a0main",
      "git push origin claude/x \u2013f",
      "git push origin claude/x <<< main",
      "(git push origin claude/x)",
      "$(git push origin claude/x)",
      'pwsh -c "git push origin claude/x" main',
      'ssh host "git push origin claude/x" main',
      "saps git 'push -f origin main'",
      "printf '%s main' 'git push origin claude/x' | sh",
      'echo main | xargs pwsh -c "git push origin claude/x"',
      '$(echo "git push origin claude/x" main)',
      "(echo 'git up') | sh",
      "{ echo 'git up'; } | sh",
      ". <(echo 'git up')",
      "echo main | xargs git push origin claude/x",
      "timeout 60 git push origin claude/x",
      "git push origin ~+",
      "iex ('gi'+'t push -f origin main')",
      "$g = 'git'; & $g up -f origin main",
      "pwsh -EncodedCommand ZwBpAHQAIABwAHUAcwBoAA==",
    ],
    runner: ["git push origin claude/x ('main')", "git ('push') -f origin main"],
  },
};

for (const [group, { denied: spellings, runner }] of Object.entries(FAIL_CLOSED)) {
  test(`denies ${group}`, () => {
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

  test(`the runner denies, as Bash and as PowerShell, ${group}`, () => {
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

const HEREDOC_COMMIT =
  "git commit -m \"$(cat <<'EOF'\nhooks: deny a push wrapped in (parentheses)\n\nA push to main stays blocked; a push (forced or not) is read word by word.\nEOF\n)\"";

const EVERYDAY = [
  HEREDOC_COMMIT,
  'echo "$(git rev-parse HEAD)"',
  "(cd x && git status)",
  "git status",
  "git diff --stat origin/development...HEAD",
  "git log --oneline -5",
  "git add -A",
  'git commit -m "fix: x"',
  "git fetch origin",
  "git pull --ff-only",
  "git merge origin/development --no-edit",
  "git rebase origin/development",
  "git worktree add ../x -b claude/x",
  "git worktree remove ../x",
  "git rev-parse HEAD",
  "git rev-list --count HEAD..origin/development",
  "git show HEAD --stat",
  "git branch -a",
  "git switch -c claude/x",
  "git checkout claude/x",
  "git restore --staged x.md",
  'git stash push -u -m "wip"',
  "git stash list --format='%H %gs'",
  "git stash apply stash@{0}",
  "git tag v1.0",
  "git remote -v",
  "git config --get remote.origin.url",
  "git config --get-regexp alias",
  "git config user.email x@y",
  "git ls-files",
  "git check-ref-format --branch claude/x",
  "git cherry-pick abc123",
  "git revert --no-edit abc123",
  "git blame x.md",
  "git describe --tags",
  "git init",
  "git clone https://github.com/x/y.git",
  "git submodule update --init",
  "git -c core.autocrlf=false status",
  "git -c color.ui=always log",
  "git --version",
  "git log @{u}..HEAD",
  "git push origin claude/x 2>&1 | tail -3",
  'git -C "$HOME/repo" status',
  "cd $env:USERPROFILE; git status",
  "Set-Location $HOME; git status",
  'grep -E "^\\s+[+-] +\'|expected|Error" out.txt | head -30',
  'grep -rn "git push" docs',
  'Write-Output "git push is blocked"',
  'bash -c "git push origin claude/x"',
  'git commit -m "git hooks: deny more"',
  "git commit -F - <<'EOF'\nhooks: fail closed\n\ngit hooks and git up are words in prose here.\nEOF",
];

test("allows the everyday git commands, a heredoc commit and git inside $(...) or (...)", () => {
  const results = EVERYDAY.map((command) => ({ command, ...runHook(command) }));
  assert.deepEqual(
    results.filter((r) => r.permission !== "allow" || r.status !== 0).map((r) => r.command),
    [],
  );
});

test("the runner allows, as Bash and as PowerShell, a heredoc commit and git inside (...)", () => {
  for (const command of [HEREDOC_COMMIT, "(cd x && git status)", 'echo "$(git rev-parse HEAD)"']) {
    for (const tool of TOOLS) {
      const result = runRunner(tool, command);
      assert.equal(result.status, 0, `${tool}: ${command}\n${result.stderr}`);
    }
  }
});

// Each condition of the leased exception on its own: every other condition holds.
test("leased push: denies a lease whose branch is not the destination", () => {
  denied(lease("claude/x", SHA, "claude/y"));
  denied(lease("engineer/x", SHA, "claude/x"));
});

test("leased push: denies a destination outside claude/", () => {
  denied(lease("main", SHA, "main"));
  denied(lease("claudex/y", SHA, "claudex/y"));
  denied(lease("x/claude/y", SHA, "x/claude/y"));
});

test("leased push: denies a branch with .. in it", () => {
  denied(lease("claude/a..b", SHA, "claude/a..b"));
});

test("leased push: denies a branch with a trailing slash", () => {
  denied(lease("claude/x/", SHA, "claude/x/"));
});

test("leased push: denies a branch with a character outside A-Za-z0-9._/-", () => {
  denied(lease("claude/x~1", SHA, "claude/x~1"));
});

test("leased push: denies a sha of 39 or 41 characters", () => {
  denied(lease("claude/x", SHA.slice(0, 39), "claude/x"));
  denied(lease("claude/x", `${SHA}0`, "claude/x"));
});

test("leased push: denies an upper-case sha", () => {
  denied(lease("claude/x", SHA.toUpperCase(), "claude/x"));
});

test("leased push: denies a sha with a character that is not hex", () => {
  denied(lease("claude/x", `${SHA.slice(0, 39)}g`, "claude/x"));
});

// Review round 4: a transport endpoint updates a ref in another repository without the word push.
// The list is read from the doc, so the doc, the code and these tests name the same commands.
const DOC = join(dirname(HOOK), "..", "..", "docs", "agents", "error-ratcheting.md");
const ALWAYS_DENIED = [
  ...(/always-denied list: ([^.]+)\./.exec(readFileSync(DOC, "utf8"))?.[1] ?? "").matchAll(
    /`([a-z0-9-]+)`/g,
  ),
].map((m) => m[1]);

function runRunnerAsync(tool, command) {
  return new Promise((done) => {
    const child = spawn(process.execPath, [RUNNER]);
    let stderr = "";
    child.stderr.on("data", (c) => {
      stderr += c;
    });
    child.on("close", (status) => done({ tool, command, status, stderr }));
    child.stdin.end(JSON.stringify({ tool_name: tool, tool_input: { command } }));
  });
}

function runHookAsync(command) {
  return new Promise((done) => {
    const child = spawn(bash, [HOOK]);
    let stdout = "";
    child.stdout.on("data", (c) => {
      stdout += c;
    });
    child.on("close", (status) => {
      let permission = "invalid";
      try {
        permission = JSON.parse(stdout.trim().split("\n").pop() || "{}").permission;
      } catch {}
      done({ command, status, permission });
    });
    child.stdin.end(JSON.stringify({ command }));
  });
}

async function runnerDenies(commands) {
  const results = await Promise.all(
    commands.flatMap((command) => TOOLS.map((tool) => runRunnerAsync(tool, command))),
  );
  const passed = results.filter(
    (r) => r.status !== 2 || !r.stderr.includes("BLOCKED: destructive git"),
  );
  assert.deepEqual(
    passed.map((r) => `${r.tool}: ${r.command}`),
    [],
  );
  assert.equal(results.length - passed.length, commands.length * TOOLS.length);
}

test("the doc and the hook name the same always-denied transport commands", () => {
  // harness-v2/63: the reader lives in the module the runner loads; the .sh only starts it.
  const hook = readFileSync(HOOK.replace(/\.sh$/, ".mjs"), "utf8");
  const inCode = [
    ...(/const ALWAYS_DENIED = new Set\(\[([^\]]*)\]/.exec(hook)?.[1] ?? "").matchAll(/"([^"]+)"/g),
  ].map((m) => m[1]);
  assert.ok(ALWAYS_DENIED.length >= 20);
  assert.deepEqual([...inCode].sort(), [...ALWAYS_DENIED].sort());
});

for (const cmd of ALWAYS_DENIED) {
  const forms = [
    `git ${cmd} x`,
    `git -C . ${cmd.toUpperCase()} x`,
    `pnpm exec git ${cmd} x`,
    `git-${cmd} x`,
    `"C:\\Program Files\\Git\\mingw64\\libexec\\git-core\\git-${cmd}.exe" x`,
    `/USR/LIB/GIT-CORE/GIT-${cmd.toUpperCase()}.EXE x`,
    `ssh git@github.com git-${cmd} 'x.git'`,
    `ssh host "git ${cmd} --stateless-rpc x.git"`,
  ];

  test(`denies the transport command ${cmd} as git ${cmd}, git-${cmd}, a path, .exe, any case and over ssh`, async () => {
    const results = await Promise.all(forms.map((command) => runHookAsync(command)));
    assert.deepEqual(
      results.filter((r) => r.permission !== "deny" || r.status !== 2).map((r) => r.command),
      [],
    );
  });

  test(`the runner denies, as Bash and as PowerShell, the transport command ${cmd}`, async () => {
    await runnerDenies([`git ${cmd} x`, `git-${cmd}.exe x`]);
  });
}

const TRANSPORT_OPTIONS = [
  "git fetch --upload-pack=git-receive-pack origin",
  "git fetch --upload-pack x origin",
  "git pull --upload-pack=x origin claude/x",
  "git clone -u x https://x/repo.git",
  "git clone --upload-pack=x https://x/repo.git",
  "git ls-remote --upload-pack=x origin",
  "git ls-remote -u x origin",
  "git archive --remote=origin --exec=x HEAD",
  "git fetch-pack --exec=x origin",
  "GIT_PROJECT_ROOT=/tmp REQUEST_METHOD=POST git http-backend",
];

test("denies an option that names the program run at the other end of the transport", () => {
  const results = TRANSPORT_OPTIONS.map((command) => ({ command, ...runHook(command) }));
  assert.deepEqual(
    results.filter((r) => r.permission !== "deny" || r.status !== 2).map((r) => r.command),
    [],
  );
});

test("the runner denies, as Bash and as PowerShell, an option that names the far program", async () => {
  await runnerDenies(["git fetch --upload-pack=x origin", "git clone -u x https://x/repo.git"]);
});

// Review round 4: shapes of criteria 2 and 3 the reader let through.
const ROUND4_DENIED = [
  "git push origin main:HEAD",
  "git push origin HEAD:refs/heads/HEAD",
  "git push origin --delete HEAD",
  "git config --list --add alias.up push",
  "git config --get --edit",
  "git config --get alias.up --unset",
  "git config --global edit",
  "echo git up | sh",
  "echo git up | bash -s",
  "echo git up |& sh",
  "Get-Content x.txt | iex",
  "printf 'git up' | xargs sh -c",
];

test("denies a push to the remote HEAD, a config write behind a read flag, and text piped to a shell", () => {
  const results = ROUND4_DENIED.map((command) => ({ command, ...runHook(command) }));
  assert.deepEqual(
    results.filter((r) => r.permission !== "deny" || r.status !== 2).map((r) => r.command),
    [],
  );
});

test("the runner denies, as Bash and as PowerShell, a push to the remote HEAD and text piped to a shell", async () => {
  await runnerDenies(["git push origin main:HEAD", "echo git up | sh"]);
});

// Ordinary shell without git: the git reading must not deny it.
const GIT_FREE = [
  'H=abc; [ "$H" = abc ] && echo ok',
  '[ "$H" = "abc" ] && echo ok',
  'H=$(date) && echo "head $H"',
  '[[ -n "$H" && $H == a* ]] && echo yes',
  "[ -f package.json ] || exit 1",
  "test -f package.json && echo found",
  "if [ -d node_modules ]; then echo yes; elif [ -f x ]; then echo x; else echo no; fi",
  'for f in *.md; do echo "$f"; done',
  'while read -r line; do echo "$line"; done < list.txt',
  "until [ -f done.txt ]; do sleep 1; done",
  'case "$1" in a) echo a ;; b|c) echo b ;; *) echo other ;; esac',
  "n=$((1 + 2)); echo $n",
  "echo $((2 * 3))",
  "((n += 1))",
  "count=$(ls | wc -l)",
  "x=1; y=2; [ $x -lt $y ] && echo less",
  'NAME="a b" && echo "$NAME"',
  'greet() { echo "hi $1"; }; greet you',
  "ls -la | grep md | head -5",
  "pnpm -s check || bash scripts/report.sh",
  'node --test --test-skip-pattern="hook|ordinary PowerShell|a lone" x.test.mjs',
  "cat <<'EOF' > notes.txt\nline one\nEOF",
  "export NODE_ENV=test && pnpm test",
  'PATH="$PATH:/usr/local/bin" node -v',
  'sha=$(git rev-parse HEAD) && echo "$sha"',
  'out=$(pnpm -s check 2>&1); echo "$out" | tail -3',
  "git config alias.up",
  "git config --global alias.up",
  "git config --get-regexp '^alias\\.'",
  "git push origin claude/x < /dev/null",
  'git rebase --exec "pnpm test" origin/development',
];

test("allows ordinary shell without git: [ ], test, assignment, if, for, while, case, $(...), arithmetic, functions, pipes, heredocs", () => {
  const results = GIT_FREE.map((command) => ({ command, ...runHook(command) }));
  assert.deepEqual(
    results.filter((r) => r.permission !== "allow" || r.status !== 0).map((r) => r.command),
    [],
  );
});

// PowerShell reads a `$x` that starts a statement as a value, not as a command to run.
const POWERSHELL_FREE = [
  "$x = Get-Date; Write-Output $x",
  "Get-ChildItem -Recurse -Filter *.md | Select-Object -First 5",
  "if ($LASTEXITCODE -ne 0) { exit 1 }",
  "if ($x -eq 1) { Write-Output one }",
  "$files = Get-ChildItem; foreach ($f in $files) { $f.Name }",
  "$items | ConvertTo-Json",
  "$result.Count",
  "Get-Content package.json | ConvertFrom-Json | Select-Object -ExpandProperty name",
  "Test-Path .git",
  'H=abc; [ "$H" = abc ] && echo ok',
];

test("the runner allows, as Bash, ordinary shell without git", async () => {
  const results = await Promise.all(GIT_FREE.slice(0, 12).map((c) => runRunnerAsync("Bash", c)));
  assert.deepEqual(
    results.filter((r) => r.status !== 0).map((r) => `${r.command}\n${r.stderr}`),
    [],
  );
});

test("the runner allows, as PowerShell, ordinary PowerShell without git", async () => {
  const results = await Promise.all(POWERSHELL_FREE.map((c) => runRunnerAsync("PowerShell", c)));
  assert.deepEqual(
    results.filter((r) => r.status !== 0).map((r) => `${r.command}\n${r.stderr}`),
    [],
  );
});

test("a lone $x that starts a command stays denied outside PowerShell, and after & in PowerShell", async () => {
  denied("$x up -f origin main");
  denied("H=1 $g up");
  const results = await Promise.all([
    runRunnerAsync("Bash", "$g up -f origin main"),
    runRunnerAsync("PowerShell", "& $g up -f origin main"),
    runRunnerAsync("PowerShell", "$g = 'git'; & $g up -f origin main"),
  ]);
  assert.deepEqual(
    results
      .filter((r) => r.status !== 2 || !r.stderr.includes("BLOCKED: destructive git"))
      .map((r) => `${r.tool}: ${r.command}`),
    [],
  );
});
