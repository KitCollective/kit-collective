// harness-v2/46: block-stack-commands.mjs. One payload test per refused form and per spelling the
// other guards read, each with its own reason, allowed forms beside them, the `.sh` start, and the
// refused forms through the ratchet runner as Bash and as PowerShell. Git is real (throwaway
// repositories); gh is never run.
import assert from "node:assert/strict";
import { execFileSync, spawn, spawnSync } from "node:child_process";
import {
  chmodSync,
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, before, describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { isLayerBranch } from "../../../scripts/stack.mjs";
import { judge, LAYER_BRANCH, REASONS } from "../block-stack-commands.mjs";

const HOOKS = join(dirname(fileURLToPath(import.meta.url)), "..");
const REPO = join(HOOKS, "..", "..");
const GIT_ENV = {
  ...process.env,
  GIT_CONFIG_GLOBAL: "/dev/null",
  GIT_CONFIG_NOSYSTEM: "1",
  GIT_AUTHOR_NAME: "t",
  GIT_AUTHOR_EMAIL: "t@example.invalid",
  GIT_COMMITTER_NAME: "t",
  GIT_COMMITTER_EMAIL: "t@example.invalid",
};
const git = (cwd, ...args) => execFileSync("git", args, { cwd, env: GIT_ENV, encoding: "utf8" });

let base;
let onLayer; // a checkout with stack/eff-02 checked out
let onFeature; // a checkout with feature/x checked out
let onTracked; // a checkout on a branch the gh-stack state file tracks

function repo(name, branch, state) {
  const dir = join(base, name);
  mkdirSync(dir);
  git(dir, "init", "-q", "-b", "development");
  writeFileSync(join(dir, "a.txt"), "a\n");
  git(dir, "add", ".");
  git(dir, "commit", "-q", "-m", "base");
  git(dir, "switch", "-q", "-c", branch);
  if (state) {
    writeFileSync(join(dir, ".git", "gh-stack"), JSON.stringify(state));
  }
  return dir;
}

before(() => {
  base = realpathSync(mkdtempSync(join(tmpdir(), "stack-hook-")));
  onLayer = repo("layer", "stack/eff-02");
  git(onLayer, "branch", "stack/eff-01");
  onFeature = repo("feature", "feature/x");
  onTracked = repo("tracked", "odd-name", { stacks: [{ branches: ["odd-name", "stack/eff-01"] }] });
});
after(() => rmSync(base, { recursive: true, force: true }));

/** The reason the hook denies `command` with, or null. */
const reasonOf = (command, cwd = onFeature, tool = "Bash") =>
  judge(JSON.stringify({ tool_name: tool, cwd, tool_input: { command } }));

function denied(why, commands, cwd) {
  for (const command of commands) {
    test(`denies (${why}) ${JSON.stringify(command)}`, () => {
      assert.equal(reasonOf(command, cwd), REASONS[why], command);
    });
  }
}
function allowed(commands, cwd) {
  for (const command of commands) {
    test(`allows ${JSON.stringify(command)}`, () => {
      assert.equal(reasonOf(command, cwd), null, command);
    });
  }
}

describe("gh stack", () => {
  denied("stack", [
    "gh stack init",
    "gh stack push",
    "gh stack submit --auto",
    "gh stack merge 12 --yes",
    "gh stack rebase",
    "gh stack view",
    "gh.exe stack push",
    "/usr/local/bin/gh stack push",
    "GH stack",
    "gh -R owner/repo stack push",
    "gh --repo owner/repo stack view",
    "gh --version stack",
    "gh-stack push",
    "gh-stack.exe init",
    "gs push",
    "gs submit",
    "gs rebase --continue",
  ]);
  test("gs alone and ghostscript are not a stack", () => {
    assert.equal(reasonOf("gs -dBATCH file.pdf"), null);
    assert.equal(reasonOf("gs"), null);
  });
  denied("unreadable", ["gh $sub push", 'gh "$(echo stack)" push']);
  denied("stack", ["$GH stack push", 'X=1 "$GH" stack init']);
});

describe("gh stack spelled so a shell reads it, not a person", () => {
  denied("stack", [
    "g\\h stack push",
    "'gh' 'stack' push",
    'gh "stack" push',
    "gh st'a'ck push",
    "gh \\\nstack push",
    "gh stack \\\n  push",
    "env GH_NO_UPDATE_NOTIFIER=1 gh stack push",
    "sudo gh stack push",
    "sudo -u builder gh stack push",
    "nohup gh stack push",
    "time gh stack push",
    "timeout 60 gh stack push",
    "command gh stack push",
    "exec gh stack push",
    "FOO=bar gh stack push",
    "true && gh stack push",
    "false || gh stack push",
    "echo hi; gh stack push",
    "echo hi\ngh stack push",
    "(gh stack push)",
    "{ gh stack push; }",
    "if true; then gh stack push; fi",
    "for b in a b; do gh stack push; done",
    "echo x | gh stack push",
    "echo $(gh stack push)",
    "echo `gh stack push`",
    'echo "$(gh stack push)"',
    "xargs gh stack push",
    "watch -n 5 gh stack view",
  ]);
  denied("stack", [
    'bash -c "gh stack push"',
    "sh -c 'gh stack push'",
    "zsh -c 'cd x && gh stack push'",
    'eval "gh stack push"',
    "eval 'gh' stack push",
    'ssh host "gh stack push"',
    "ssh host gh stack push",
    "echo 'gh stack push' | sh",
    "echo gh stack push | bash",
    "pwsh -c 'gh stack push'",
    'node -e \'require("child_process").execSync("gh stack push")\'',
    'node -e \'spawn("gh", ["stack", "push"])\'',
    "python3 -c 'import os; os.system(\"gh stack push\")'",
    "perl -e 'system(\"gh stack push\")'",
    "cat <<EOF | sh\ngh stack push\nEOF",
    "bash <<EOF\ngh stack push\nEOF",
    "bash <<'EOF'\ngh stack push\nEOF",
  ]);
});

describe("gh extension", () => {
  denied("extension", [
    "gh extension install github/gh-stack",
    "gh extension install github/gh-stack --pin v0.3.0",
    "gh extension upgrade gh-stack",
    "gh extension upgrade --all",
    "gh extension remove gh-stack",
    "gh extension exec stack",
    "gh extension create foo",
    "gh extensions install x/y",
    "gh ext install x/y",
    "gh extension $verb",
    "g\\h extension install x/y",
    'bash -c "gh extension install x/y"',
  ]);
  allowed([
    "gh extension list",
    "gh extension ls",
    "gh extension search stack",
    "gh extension browse",
    "gh extension",
  ]);
});

describe("gh alias", () => {
  denied("alias", [
    "gh alias set s 'stack'",
    "gh alias set --shell x 'echo'",
    "gh alias import file.yml",
    "gh alias $verb",
  ]);
  allowed(["gh alias list", "gh alias delete x", "gh alias"]);
});

describe("gh pr edit --base", () => {
  denied("base", [
    "gh pr edit 12 --base main",
    "gh pr edit 12 --base=main",
    "gh pr edit 12 -B main",
    "gh pr edit --base development 12",
    "gh pr edit 12 --title x --base staging",
    "gh pr edit 12 -Bmain",
  ]);
  allowed([
    "gh pr edit 12 --title x",
    "gh pr edit 12 --body-file b.md",
    "gh pr edit 12 --add-label x",
    "gh pr view 12 --json baseRefName",
    "gh pr create --base development --title x",
  ]);
});

describe("a force push or a delete of a layer branch", () => {
  denied("force", [
    "git push --force origin stack/eff-01",
    "git push -f origin stack/eff-01",
    "git push -fu origin stack/eff-01",
    "git push --force-with-lease origin stack/eff-01",
    "git push --force-with-lease=stack/eff-01:abc123 origin stack/eff-01",
    "git push --force-with-lease=stack/eff-01:abc123 origin stack/eff-01:stack/eff-01",
    "git push --force-if-includes origin stack/eff-01",
    "git push --forc origin stack/eff-01",
    "git push origin +stack/eff-01",
    "git push origin +stack/eff-01:stack/eff-01",
    "git push origin +HEAD:stack/eff-01",
    "git push origin HEAD:stack/eff-01 --force",
    "git push origin HEAD:refs/heads/stack/eff-01 -f",
    "git push --delete origin stack/eff-01",
    "git push origin --delete stack/eff-01",
    "git push -d origin stack/eff-01",
    "git push --del origin stack/eff-01",
    "git push origin :stack/eff-01",
    "git push origin :refs/heads/stack/eff-01",
    "git push -f origin stack/eff-01 stack/eff-02",
    "git push -f origin main stack/eff-02",
    "git -C . push -f origin stack/eff-01",
    "git -c core.editor=true push -f origin stack/eff-01",
    "git --no-pager push -f origin stack/eff-01",
    "git push -o ci.skip -f origin stack/eff-01",
    "git push -f -- origin stack/eff-01",
    "g\\it push -f origin stack/eff-01",
    '"git" push "-f" origin "stack/eff-01"',
    "git.exe push -f origin stack/eff-01",
    "env GIT_TRACE=1 git push -f origin stack/eff-01",
    "sudo git push -f origin stack/eff-01",
    "echo hi && git push -f origin stack/eff-01",
    'bash -c "git push -f origin stack/eff-01"',
    'ssh host "git push -f origin stack/eff-01"',
    "echo $(git push -f origin stack/eff-01)",
    "cat <<EOF | sh\ngit push -f origin stack/eff-01\nEOF",
  ]);
  denied("force", ["git push -f origin stack/eff-01"], onFeature);
  denied(
    "force",
    [
      "git push --force",
      "git push -f origin",
      "git push --force-with-lease",
      "git push -f origin HEAD",
      "git push --force-with-lease origin HEAD:stack/eff-02",
      "git push --force-with-lease origin HEAD:refs/heads/stack/eff-02",
      "git push --delete origin HEAD",
      "git -C . push -f",
    ],
    onLayer,
  );
  denied("force", ["git push -f origin odd-name", "git push -f"], onTracked);
  denied("force", [
    "git push -f origin $branch",
    'git push -f origin "$(git branch --show-current)"',
    // biome-ignore lint/suspicious/noTemplateCurlyInString: a shell variable, not a template
    "git push -f origin ${B}",
    "git push --force --all",
    "git push --force --mirror",
    "git push --mirror",
    "git push --prune origin 'refs/heads/*:refs/heads/*'",
    "git push -f --branches",
  ]);
  denied("force", ["git -C $DIR/x push -f", 'git -C "$d" push -f'], onFeature);
  denied("force", ["cd $dir && git push -f"], onFeature);
  allowed([
    "git push origin stack/eff-01",
    "git push -u origin stack/eff-01",
    "git push origin HEAD",
    "git push",
    "git push --dry-run origin stack/eff-01 --porcelain",
    "git push -f origin feature/x",
    "git push --force-with-lease=claude/x:0123456789012345678901234567890123456789 origin HEAD:claude/x",
    "git push --force-with-lease origin claude/x",
    "git push origin +feature/x",
    "git push --delete origin feature/x",
    "git push origin :feature/x",
    "git push -f origin stackish",
    "git push -f origin mystack/eff-01",
    "git push -f origin stack/eff",
    "git push -f origin stack/eff-01x",
    "git status",
    "git log --oneline stack/eff-01",
  ]);
  allowed(["git push -f origin feature/x", "git push -f"], onFeature);
  allowed(
    ["git push --force-with-lease origin feature/x", "git push origin HEAD", "git push"],
    onLayer,
  );
  allowed(["git push -f origin HEAD:feature/x", "git push -f origin feature/x"], onLayer);
  allowed(["git -C ../feature push -f"], onLayer);
  test("-C moves where the current branch is read", () => {
    assert.equal(reasonOf(`git -C ${onLayer} push -f`, onFeature), REASONS.force);
    assert.equal(reasonOf(`git -C ${onFeature} push -f`, onLayer), null);
    assert.equal(reasonOf(`cd ${onLayer} && git push -f`, onFeature), REASONS.force);
    assert.equal(reasonOf(`cd ${onFeature} && git push -f origin HEAD`, onFeature), null);
  });
});

describe("review round 1: spellings that reached a layer past the first version", () => {
  // R1-1: the value of -o is the next word; read as the remote, the layer after it hid.
  denied("force", [
    "git push -fo origin stack/eff-01",
    "git push -f -o origin stack/eff-01",
    "git push -fdo origin stack/eff-01",
    "git push -o x -f origin stack/eff-01",
    "git push --push-option x -f origin stack/eff-01",
    "git push --repo origin -f stack/eff-01",
  ]);
  // R1-2: a pattern refspec reaches every branch, the layers too.
  denied("force", [
    "git push -f origin 'refs/heads/*:refs/heads/*'",
    "git push origin ':refs/heads/*'",
    "git push origin '+refs/heads/*:refs/heads/*'",
    "git push --delete origin 'stack/*'",
    "git push -f origin 'stack/eff-0?'",
    "git push -f origin 'stack/eff-0[12]'",
  ]);
  // R1-3: git pointed at another checkout; its branch is not read.
  denied("force", [
    "git --git-dir ../layer/.git push -f",
    "git --git-dir=../layer/.git push -f",
    "git --work-tree ../layer push -f",
    "git --work-tree=../layer push -f",
    "GIT_DIR=../layer/.git git push -f",
    "env GIT_DIR=../layer/.git git push -f",
    "GIT_WORK_TREE=../layer git push --delete origin HEAD",
    "export GIT_DIR=../layer/.git; git push -f",
  ]);
  denied("amend", [
    "git --git-dir ../layer/.git commit --amend",
    "git --git-dir=../layer/.git commit --amend --no-edit",
    "GIT_DIR=../layer/.git git commit --amend",
    "export GIT_DIR=../layer/.git; git commit --amend",
  ]);
  // R1-4: a command held in a variable is built while it runs.
  denied("unreadable", [
    "eval $CMD",
    'eval "$CMD"',
    // biome-ignore lint/suspicious/noTemplateCurlyInString: a shell variable, not a template
    'eval "${CMD}"',
    "eval foo $CMD",
    'bash -c "$CMD"',
    'sh -c "$CMD"',
    // biome-ignore lint/suspicious/noTemplateCurlyInString: a shell variable, not a template
    'zsh -c "${CMD} --now"',
    'bash -ec "$CMD"',
    'ssh host "$CMD"',
    "ssh -i key host $CMD",
  ]);
  denied("stack", ["env -S 'gh stack push'", 'env -S "gh stack push"']);
  allowed([
    "bash -c 'echo hi'",
    'bash -c "echo hi"',
    "ssh host ls",
    "git push -o ci.skip origin feature/x",
    "git push -f -o ci.skip origin feature/x",
    "git push -fo origin feature/x",
    "git push -f origin refs/heads/feature/x:refs/heads/feature/x",
    "git --no-pager log --oneline",
    "git commit --amend",
  ]);
});

describe("review round 2: a command or a word that becomes a command is held in a variable", () => {
  // The rule is categorical: an unreadable word (a variable, a substitution, a glob) where a command
  // may stand, or handed to a word that runs one, is refused, whichever word stands before it.
  // R2-1: PowerShell runs the string it is given.
  denied("unreadable", [
    'pwsh -Command "$CMD"',
    'pwsh -c "$CMD"',
    'powershell -Command "$CMD"',
    'pwsh -Command "& $CMD"',
    "pwsh -c 'iex $env:CMD'",
    "iex $env:CMD",
  ]);
  // R2-2: the variable is the whole command, alone or after any prefix word.
  denied("unreadable", [
    "$CMD",
    '"$CMD"',
    "sudo $CMD",
    "env $CMD",
    "exec $CMD",
    "nohup $CMD",
    "xargs $CMD",
    "timeout 60 $CMD",
    "command $CMD",
    "builtin eval $CMD",
    "nice -n 10 $CMD",
    "time $CMD",
    "if $CMD; then echo hi; fi",
    "for h in a b; do ssh $h $CMD; done",
    "cd /tmp && $CMD",
    "echo hi | $CMD",
    "$(which gh) stack push",
  ]);
  // R2-3: an ssh option that carries the remote command, and any other unreadable ssh word.
  denied("unreadable", [
    'ssh -o RemoteCommand="$CMD" host',
    'ssh -oRemoteCommand="$CMD" host',
    'ssh -i "$KEY" host ls',
    "ssh host $CMD",
  ]);
  // R2-4: what runs is the output of a substitution, or a script named by a variable.
  denied("unreadable", [
    'eval "$(echo $CMD)"',
    "eval `$CMD`",
    'eval "$(ssh-agent -s)"',
    "eval $(pnpm env use --global 22)",
    'bash "$SCRIPT"',
    "source $FILE",
    '. "$FILE"',
  ]);
  // Other ways to run a command, not listed one by one in the findings.
  denied("unreadable", [
    'busybox sh -c "$CMD"',
    "busybox $CMD",
    "cmd /c %CMD%",
    "cmd.exe /c echo %CMD%",
    "find . -exec $CMD {} \\;",
    'su -c "$CMD" root',
    'script -c "$CMD" /dev/null',
    "flock /tmp/lock $CMD",
    "pnpm exec $CMD",
    "npx $CMD",
    'tmux new-session "$CMD"',
    "wsl $CMD",
    'node -e "$CODE"',
    'python3 -c "$CODE"',
    "bash -c '$CMD'",
    "bash -c 'ssh host $CMD'",
    "echo $($CMD)",
    "git $SUB",
    'git "$SUB"',
    'gh pr "$SUB"',
  ]);
  // A word that is read stays read: the specific reason wins.
  denied("stack", ["$GH stack push", 'env "$GH" stack push']);
  // What a variable can stand in without being a command stays allowed.
  allowed([
    'git commit -m "$MSG"',
    'git commit -m "fix $X"',
    'git commit -m "$MSG body"',
    'gh pr create --title "$T" --body "$B"',
    "FOO=$BAR gh pr list",
    "FOO=$BAR BAZ=$QUX env",
    'echo "$CMD"',
    "echo $(date)",
    'cd "$DIR" && ls',
    'rm -rf "$DIR"',
    'node scripts/stack.mjs push "$X"',
    'pnpm --filter "$PKG" test',
    'grep eval "$FILE"',
    "ls $DIR | grep bash $FILE",
    'x=$(git rev-parse HEAD); echo "$x"',
    'if [ -n "$X" ]; then echo y; fi',
    'for f in $(ls); do echo "$f"; done',
    'git -C "$DIR" status',
    'git log "$REF"',
    'git push origin "$BRANCH"',
    'curl -s "$URL"',
    "FOO=bar bash -c 'echo hi'",
    "sudo -n true",
    "echo bash $X",
    // PowerShell: an assignment, a comparison and a property are not commands to run.
    "$x = Get-Date; Write-Output $x",
    '$env:DATABASE_URL = "postgresql://localhost:5432/kit"; node seed.js',
    "$out += git.exe status",
    "if ($LASTEXITCODE -ne 0) { exit 1 }",
    "foreach ($f in $files) { $f.Name }",
    "$result.Count",
    // A case arm's glob is a pattern, not a command.
    'case "$1" in a) echo a ;; *) echo other ;; esac',
  ]);
  // The same words with an argument, or as the whole command, still run `$x`.
  denied("unreadable", ["$x status", "$x.exe status", "$x | tee log", "$x -R repo pr list"]);
  test("in the PowerShell tool a statement that starts with $name is a value; & runs it", () => {
    const ps = (command) => reasonOf(command, onFeature, "PowerShell");
    for (const command of [
      "$items | ConvertTo-Json",
      "$x up -f origin main",
      "$x | Out-Null",
      "H=1 $g up",
    ]) {
      assert.equal(ps(command), null, command);
      assert.equal(reasonOf(command), REASONS.unreadable, `Bash: ${command}`);
    }
    for (const command of ["& $g up -f origin main", "& $CMD", "iex $env:CMD", "echo hi; & $CMD"]) {
      assert.equal(ps(command), REASONS.unreadable, command);
    }
  });
});

describe("git commit --amend on a layer branch", () => {
  denied(
    "amend",
    [
      "git commit --amend",
      "git commit --amend --no-edit",
      "git commit --amend -m 'x'",
      "git commit -a --amend",
      "git commit --ame",
      "git commit --am",
      "git -c core.editor=true commit --amend",
      "git -C . commit --amend",
      "git --no-pager commit --amend",
      "g\\it commit --amend",
      "echo hi && git commit --amend --no-edit",
      'bash -c "git commit --amend --no-edit"',
      "git add . && git commit --amend --no-edit",
    ],
    onLayer,
  );
  denied("amend", ["git commit --amend"], onTracked);
  denied(
    "amend",
    [`git -C ${onLayer} commit --amend`, `cd ${onLayer} && git commit --amend`],
    onFeature,
  );
  denied("amend", ['git -C "$d" commit --amend'], onFeature);
  allowed(["git commit --amend", "git commit --amend --no-edit", "git commit -m x"], onFeature);
  allowed(
    [
      "git commit -m x",
      "git commit -m 'about --amend'",
      "git commit -am x",
      "git commit --allow-empty -m x",
      "git commit --author='a <a@b>' -m x",
      "git commit --fixup HEAD",
    ],
    onLayer,
  );
  allowed([`git -C ${onFeature} commit --amend`], onLayer);
});

describe("text that only names a stack command", () => {
  allowed([
    "echo gh stack push",
    "echo 'gh stack push'",
    'printf "%s\\n" "gh stack push"',
    "grep -rn 'gh stack' docs",
    "grep gh-stack scripts/stack.mjs",
    "rg 'gh extension install' docs",
    "cat docs/agents/stacked-pull-requests.md",
    'git commit -m "docs: gh stack is wrapped by scripts/stack.mjs"',
    "git commit -m 'run gh extension install by hand'",
    "git log --grep='gh stack'",
    "git tag -m 'gh stack'",
    "node scripts/stack.mjs submit",
    "node scripts/stack.mjs rebase --continue",
    "node scripts/stack.mjs push",
    "node scripts/stack.mjs merge 12",
    "node scripts/stack.mjs add harness-v2/50 --ticket-file t.md",
    "node ./scripts/stack.mjs status",
    "node scripts/tests/stack.test.mjs",
    "node --test scripts/tests/stack.test.mjs",
    "gh pr view 12",
    "gh pr list --head stack/eff-01",
    "gh pr checks 12 --required",
    "gh pr create --base development --title x --body-file b.md",
    "gh api repos/o/r/pulls",
    "gh auth status",
    "gh extension list",
    "ls scripts",
    "pnpm test",
    "git fetch origin",
    "git switch -c feature/y",
    "git rebase origin/development",
    "git branch --show-current",
    "# gh stack push",
    "echo ok # gh stack push",
  ]);
  test("an empty command and a payload with no command are allowed", () => {
    assert.equal(reasonOf(""), null);
    assert.equal(judge("{}"), null);
    assert.equal(judge("not json"), null);
  });
});

describe("a script file that a shell or a path runs is read", () => {
  let scripts;
  before(() => {
    scripts = join(base, "scripts");
    mkdirSync(scripts);
    const write = (name, text, mode = 0o755) => {
      const path = join(scripts, name);
      writeFileSync(path, text);
      chmodSync(path, mode);
      return path;
    };
    write("push.sh", "#!/bin/sh\ngh stack push\n");
    write("quoted.sh", "#!/bin/sh\n'gh' 'stack' push\n");
    write("wrapped.sh", '#!/bin/sh\nbash -c "gh stack rebase"\n');
    write("install.sh", "#!/bin/sh\ngh extension install github/gh-stack\n");
    write("force.sh", "#!/bin/sh\ngit push -f origin stack/eff-01\n");
    write("amend.sh", "#!/bin/sh\ngit commit --amend --no-edit\n");
    write("nested.sh", `#!/bin/sh\nbash ${join(scripts, "push.sh")}\n`);
    write("clean.sh", "#!/bin/sh\necho hello\ngh pr view 1\n");
    write("talks.sh", "#!/bin/sh\necho 'gh stack push'\n# gh stack is not run here\n");
    write("big.sh", `#!/bin/sh\n# ${"x".repeat(600 * 1024)}\n`);
    // Not shell at all: a file run as a path can be JavaScript (`.bin/biome`, `.bin/tsc`).
    // biome-ignore lint/suspicious/noTemplateCurlyInString: JavaScript source, not a template
    write("tool.js", "#!/usr/bin/env node\nconst a = `${process.argv[2]}`;\n$CMD\n${x}\n");
  });
  const at = (name) => join(scripts, name);
  test("bash, sh, source and . read the file", () => {
    for (const run of ["bash", "sh", "zsh", "source", ".", "bash -e", "sh -x"]) {
      assert.equal(reasonOf(`${run} ${at("push.sh")}`), REASONS.stack, run);
    }
  });
  test("a path as the command is read", () => {
    assert.equal(reasonOf(at("push.sh")), REASONS.stack);
    assert.equal(reasonOf(`${at("push.sh")} --now`), REASONS.stack);
    assert.equal(reasonOf("scripts/push.sh", base), REASONS.stack);
    assert.equal(reasonOf("./scripts/push.sh", base), REASONS.stack);
    assert.equal(reasonOf("cd scripts && ./push.sh", base), REASONS.stack);
  });
  test("what the script runs is judged with the same rules", () => {
    assert.equal(reasonOf(`bash ${at("quoted.sh")}`), REASONS.stack);
    assert.equal(reasonOf(`bash ${at("wrapped.sh")}`), REASONS.stack);
    assert.equal(reasonOf(`bash ${at("install.sh")}`), REASONS.stack);
    assert.equal(reasonOf(`bash ${at("nested.sh")}`), REASONS.stack);
    assert.equal(reasonOf(`bash ${at("force.sh")}`, onFeature), REASONS.force);
    assert.equal(reasonOf(`bash ${at("amend.sh")}`, onLayer), REASONS.amend);
    assert.equal(reasonOf(`bash ${at("amend.sh")}`, onFeature), null);
  });
  test("a script that does ordinary work is allowed", () => {
    assert.equal(reasonOf(`bash ${at("clean.sh")}`), null);
  });
  test("a script that only mentions gh stack in a comment or a string is still refused", () => {
    // Fail closed: a shell run searches the whole script text, comments included.
    assert.equal(reasonOf(`bash ${at("talks.sh")}`), REASONS.stack);
  });
  test("a shell script too large to read is refused, a large file run as a path is not", () => {
    assert.equal(reasonOf(`bash ${at("big.sh")}`), REASONS.script);
    assert.equal(reasonOf(`${at("big.sh")}`), null);
  });
  test("a file that is not there is not a stack command", () => {
    assert.equal(reasonOf(`bash ${at("missing.sh")}`), null);
    // A script named by a variable cannot be read: refused, not passed.
    assert.equal(reasonOf("bash $SCRIPT"), REASONS.unreadable);
  });
  test("a variable inside a file that is read is not a refusal: the typed command is", () => {
    assert.equal(reasonOf(`${at("tool.js")} lint`), null);
    assert.equal(reasonOf(`bash ${at("tool.js")}`), null);
    assert.equal(reasonOf(`$TOOL lint ${at("tool.js")}`), REASONS.unreadable);
  });
  test("an interpreter run on a file is not read (listed as not seen)", () => {
    assert.equal(reasonOf(`node ${at("push.sh")}`), null);
  });
  test("scripts/stack.mjs itself is never read as a stack command", () => {
    assert.equal(reasonOf("./scripts/stack.mjs submit", REPO), null);
    assert.equal(reasonOf(`${join(REPO, "scripts", "stack.mjs")} push`), null);
  });
});

describe("the reasons and the names", () => {
  test("each refused form has its own reason, and each starts with BLOCKED", () => {
    const reasons = Object.values(REASONS);
    assert.equal(new Set(reasons).size, reasons.length);
    for (const reason of reasons) {
      assert.match(reason, /^BLOCKED: /);
    }
  });
  test("a layer branch is named as scripts/stack.mjs names it", () => {
    const names = [
      "stack/eff-01",
      "stack/harness-v2-46",
      "stack/a.b-3",
      "stack/eff",
      "stack/eff-x",
      "stack/",
      "stackeff-01",
      "mystack/eff-01",
      "stack/eff-01/x",
      "development",
      "main",
      "feature/x",
    ];
    for (const name of names) {
      assert.equal(LAYER_BRANCH.test(name), isLayerBranch(name), name);
    }
  });
  test("the hook is listed after the others in ratchets.json and has its .sh start", () => {
    const list = JSON.parse(readFileSync(join(HOOKS, "ratchets.json"), "utf8")).ratchets;
    assert.ok(list.includes("block-stack-commands"));
    assert.equal(list.at(-1), "block-stack-commands");
    const sh = readFileSync(join(HOOKS, "block-stack-commands.sh"), "utf8");
    assert.match(sh, /run-hook\.mjs" block-stack-commands/);
  });
});

// ---- the .sh start and the runner -------------------------------------------------------------------

function spawned(command, args, input, cwd) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk) => {
      stdout += chunk;
    });
    child.stderr.on("data", (chunk) => {
      stderr += chunk;
    });
    child.on("error", reject);
    child.on("close", (status) => resolve({ status, stdout, stderr }));
    child.stdin.on("error", () => {});
    child.stdin.end(input);
  });
}

describe("the .sh start", () => {
  const start = (command) =>
    spawnSync("bash", [join(HOOKS, "block-stack-commands.sh")], {
      input: JSON.stringify({ cwd: onFeature, tool_input: { command } }),
      encoding: "utf8",
    });
  test("denies with exit 2 and the reason", () => {
    const done = start("gh stack push");
    assert.equal(done.status, 2);
    assert.equal(JSON.parse(done.stdout).permission, "deny");
    assert.equal(JSON.parse(done.stdout).agent_message, REASONS.stack);
  });
  test("allows with exit 0", () => {
    const done = start("node scripts/stack.mjs push");
    assert.equal(done.status, 0);
    assert.equal(JSON.parse(done.stdout).permission, "allow");
  });
});

describe("through the runner, Bash and PowerShell judge a spelling alike", () => {
  let root;
  before(() => {
    root = realpathSync(mkdtempSync(join(tmpdir(), "stack-runner-")));
    cpSync(HOOKS, join(root, ".claude/hooks"), { recursive: true });
    execFileSync("git", ["init", "-q", "-b", "development", root], { env: GIT_ENV });
  });
  after(() => rmSync(root, { recursive: true, force: true }));

  async function runner(command, tool) {
    const payload = JSON.stringify({ tool_name: tool, cwd: root, tool_input: { command } });
    return spawned(process.execPath, [join(root, ".claude/hooks/ratchets.mjs")], payload, root);
  }

  // The runner shows the reason of the first deny in list order. The force pushes are also denied
  // by block-dangerous-git (earlier in the list), so those assert only that the command is stopped.
  const REFUSED = [
    ["gh stack push", "stack"],
    ["gh stack init --base development", "stack"],
    ["gh extension install github/gh-stack", "extension"],
    ["gh alias set s stack", "alias"],
    ["gh pr edit 12 --base main", "base"],
    ["gh stack push && echo done", "stack"],
    ["bash -c 'gh stack push'", "stack"],
    ["git push --force-with-lease origin stack/eff-01", null],
    ["git push origin +stack/eff-01", null],
    ["git push --delete origin stack/eff-01", null],
  ];
  const FINE = ["node scripts/stack.mjs push", "echo gh stack push", "gh pr view 12", "git status"];

  for (const tool of ["Bash", "PowerShell"]) {
    for (const [command, why] of REFUSED) {
      test(`${tool} refuses ${command}`, async () => {
        const { status, stdout, stderr } = await runner(command, tool);
        assert.notEqual(status, 0, stdout);
        assert.match(stderr, /BLOCKED/);
        if (why) {
          assert.ok(stderr.includes(REASONS[why]), stderr);
        }
      });
    }
    for (const command of FINE) {
      test(`${tool} allows ${command}`, async () => {
        const { status, stderr } = await runner(command, tool);
        assert.equal(status, 0, stderr);
      });
    }
  }
});
