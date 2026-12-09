import assert from "node:assert/strict";
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, before, describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { resolveBash } from "../../../.claude/hooks/shell-command.mjs";

const HOOKS = join(dirname(fileURLToPath(import.meta.url)), "..");
const HOOK = join(HOOKS, "block-name-kills.sh");
const BASH = resolveBash({
  platform: process.platform,
  env: process.env,
  exists: existsSync,
  gitExecPath: () => spawnSync("git", ["--exec-path"], { encoding: "utf8" }).stdout.trim(),
});

/** Spawn `command` with `input` on stdin; resolves with its exit status and output. */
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

/** The hook's verdict on one payload. */
async function verdict(payload) {
  const { status, stdout } = await spawned(BASH, [HOOK], payload);
  let body = {};
  try {
    body = JSON.parse(stdout.trim().split("\n").pop() ?? "");
  } catch {
    body = { permission: "no verdict" };
  }
  return { status, permission: body.permission, message: body.agent_message };
}

const judge = (command, tool) =>
  verdict(JSON.stringify({ tool_name: tool, tool_input: { command } }));

function expect(wanted, tool, commands) {
  for (const command of commands) {
    test(JSON.stringify(command), async () => {
      const result = await judge(command, tool);
      assert.equal(result.permission, wanted, `${tool}: ${command}`);
      assert.equal(result.status, wanted === "deny" ? 2 : 0);
    });
  }
}

const encoded = (text) => Buffer.from(text, "utf16le").toString("base64");

// Every spelling a review of PR 734 reported as passing the guard, or as a kill the old reader
// missed. Each is denied under the allowlist without a rule of its own.
const FINDINGS = [
  ["PowerShell", "Stop-Process node"],
  ["PowerShell", "spps node"],
  ["PowerShell", "(Get-Process node).Kill()"],
  ["Bash", "env -S 'pkill node'"],
  ["Bash", "watch pkill node"],
  ["Bash", "ssh host pkill node"],
  ["Bash", "fish -c 'pkill node'"],
  ["Bash", "trap INT 'killall node'"],
  ["Bash", "kill 0"],
  ["Bash", "[[ a && pkill node ]]"],
  ["Bash", "xargs --replace=X pkill X < names.txt"],
  ["Bash", "xargs -d '\\n' killall < names.txt"],
  ["Bash", 'taskkill /F /FI "PID ne 1234"'],
  ["Bash", 'taskkill -FI:"PID ne 1" /F'],
  ["Bash", "taskkill /FI //PID 1234"],
  ["Bash", "kill -q 0 $(pgrep node)"],
  ["Bash", "pgrep node | xargs kill -q 0"],
  ["Bash", "kill --timeout 0 9 1234"],
  ["Bash", "kill -q 0 -1"],
  ["Bash", "echo ${x:-$(pkill node)}"],
  ["Bash", "kill ${p:=$(pgrep node)}"],
  ["Bash", "x=${x:-$(pkill node)}"],
  ["Bash", "echo ${x:-`pkill node`}"],
  ["Bash", "find . -exec pgrep node \\; | xargs kill"],
  ["Bash", "echo node | xargs kill"],
  ["Bash", "pgrep node |\nxargs kill"],
  ["Bash", "pgrep node | # comment\nxargs kill"],
  ["PowerShell", "Get-Process node |\n  # comment\n  Stop-Process"],
  ["PowerShell", "Get-Process node\n| Stop-Process"],
  ["PowerShell", "Stop-Process -Force node"],
  ["Bash", "kill -9 node"],
  ["Bash", "kill -s TERM node"],
  ["Bash", "tskill node"],
  ["Bash", "killall5"],
  ["Bash", `pwsh -EncodedCommand ${encoded("Stop-Process -Name node")}`],
  ["Bash", "kill -9 -1"],
  ["Bash", "kill -- -1"],
];

describe("every spelling a review found is denied", { concurrency: 8 }, () => {
  for (const [tool, command] of FINDINGS) {
    test(`${tool}: ${JSON.stringify(command)}`, async () => {
      const result = await judge(command, tool);
      assert.equal(result.permission, "deny", `${tool}: ${command}`);
      assert.equal(result.status, 2);
    });
  }
});

// The coordinator's probe of d4a33f85: quote forms that end differently, a carriage return that
// one shell splits on, PowerShell's --% and a # inside a word, printf -v, and git or gh running
// another command. Each is denied by rejecting the syntax, not by reading it.
const PROBE = [
  ["Bash", "echo $'a\\'' ; pkill node #'"],
  ["Bash", "echo a \\\r\npkill node"],
  ["Bash", "echo x\r#; pkill node"],
  ["PowerShell", "Write-Output a # note\rStop-Process -Name node"],
  ["PowerShell", "cmd --% '\nStop-Process -Name node\n'"],
  ["PowerShell", "echo --% '\nStop-Process -Name node\n'"],
  ["PowerShell", "echo 'a'#'\nStop-Process -Name node\n'"],
  ["Bash", "printf -v 'a[$(pkill node)]' %s x"],
  ["Bash", "echo 'pkill node' | git -c alias.s='!sh' s"],
  ["Bash", "echo 'pkill node' | git bisect run sh"],
  ["Bash", "git rebase -m 'pkill node' HEAD~1"],
  ["Bash", "git bisect run env --title 'pkill node'"],
  ["Bash", "echo 'pkill node' | sh"],
  ["Bash", "cat <<'EOF' | bash\npkill node\nEOF"],
  ["Bash", "cat <<'EOF'\r\nx\r\nEOF\r\npkill node"],
  ["Bash", "echo ok >& pkill node"],
  ["Bash", "echo ok >(pkill node)"],
  ["Bash", "[ -v 'a[$(pkill node)]' ]"],
  ["Bash", "alias echo=pkill\necho node"],
  ["Monitor", 'echo "a\\" ; pkill node #"'],
];

// The same classes, spelled other ways.
const PROBE_CLASSES = [
  ["Bash", 'echo $"kill" ; echo x'],
  ["Bash", "echo $'kill'"],
  ["Bash", "kill 1234\r"],
  ["Bash", "kill 1234\r\n"],
  ["Monitor", "echo kill\rkill 1234"],
  ["PowerShell", "Write-Output kill --%"],
  ["PowerShell", "Write-Output a#kill"],
  ["PowerShell", "Write-Output 'kill'#x"],
  ["Bash", "printf kill"],
  ["Bash", "git stash push -m 'kill 1234'"],
  ["Bash", "git merge -m 'pkill node' main"],
  ["Bash", "git -C repo -c core.pager=less log --grep=kill"],
  ["Bash", "git --no-pager log --grep=kill"],
  ["Bash", "git add pkill"],
  ["Bash", "git push -o 'kill' origin x"],
  ["Bash", "git push --message='pkill node' origin x"],
  ["Bash", "git show --grep=kill"],
  ["Bash", "git add -m 'pkill node' ."],
  ["Bash", "git -C kill"],
  ["Bash", "git fetch && kill 1234"],
  ["Bash", "gh api repos/x --jq '.kill'"],
  ["Bash", "gh run view 1 | grep kill"],
];

describe("the probe of d4a33f85: every spelling is denied", { concurrency: 8 }, () => {
  for (const [tool, command] of [...PROBE, ...PROBE_CLASSES]) {
    test(`${tool}: ${JSON.stringify(command)}`, async () => {
      const result = await judge(command, tool);
      assert.equal(result.permission, "deny", `${tool}: ${command}`);
      assert.equal(result.status, 2);
    });
  }
});

describe("every tool made for stopping processes is a stop word", { concurrency: 8 }, () => {
  expect("deny", "Bash", [
    "skill node",
    "skill -KILL node",
    "fuser -k 3000/tcp",
    "fuser --kill -n tcp 3000",
    "xkill",
    "rkill node",
    "slay builder",
    "fkill node",
    "npx kill-port 3000",
    "npx killport 3000",
    "tmux kill-server",
    "tmux kill-session -t work",
    "adb kill-server",
    "pskill node",
    "pskill64.exe node",
  ]);
  expect("deny", "PowerShell", [
    "pskill node",
    "Get-WmiObject Win32_Process -Filter \"Name='node.exe'\" | Remove-WmiObject",
    "gwmi win32_process | rwmi",
    "Get-CimInstance Win32_Process | Remove-CimInstance",
    "gcim Win32_Process | rcim",
    "gcim Win32_Process | Invoke-CimMethod -MethodName Delete",
    "gcim Win32_Process | icim -MethodName Delete",
    "gwmi Win32_Process | Invoke-WmiMethod -Name Delete",
    "gwmi Win32_Process | iwmi -Name Delete",
    "(Get-WmiObject Win32_Process -Filter \"Name='node.exe'\").Delete()",
    "gwmi Win32_Process | % { $_.Delete() }",
    "(Get-Process node).CloseMainWindow()",
  ]);
  expect("deny", "Bash", [
    "sudo skill -9 node",
    "bash -c 'skill node'",
    "echo node | xargs skill",
    "timeout 5 skill node",
    "/usr/bin/skill node",
    "true; skill -KILL node",
    "cd x\nskill node",
    "! skill node",
    "FOO=1 skill node",
    "if skill node; then echo x; fi",
    "sudo -u builder skill node",
    // The price of one rule for every word: the everyday word beside anything off the list.
    'ls scripts/tests | grep -i -E "agent|skill|doc" | tr a b',
    "gh pr create --title x --body \"$(cat <<'EOF'\nThe build skill says so.\nEOF\n)\"",
    "node -e 'console.log(1)' # the review skill",
  ]);
  expect("allow", "Bash", [
    "cat .agents/skills/build/SKILL.md",
    "grep -rn skill docs",
    "git commit -m 'add a skill'",
    "node scripts/check-skill.mjs",
    "pnpm create-new-skill",
  ]);
  expect("allow", "PowerShell", [
    'Get-CimInstance Win32_Process -Filter "ProcessId=1234"',
    "Get-Content .agents\\skills\\build\\SKILL.md",
  ]);
});

describe("git and gh beside a stop word: the allowed subcommands", { concurrency: 8 }, () => {
  expect("allow", "Bash", [
    "git -C repo log --grep=kill",
    "git tag -m 'kill <pid> only' v1",
    "git diff && kill 1234",
    "git show HEAD && git status && kill 1234",
    "git add docs && git commit -m 'deny pkill' && git push origin x",
    "gh issue create --title 'kill' --body x",
    "gh pr view 734 --json body | grep kill",
  ]);
});

describe("Bash: a kill by name is denied", { concurrency: 8 }, () => {
  expect("deny", "Bash", [
    "pkill node",
    "pkill -f vitest",
    "killall node",
    "/usr/bin/pkill node",
    "sudo pkill node",
    "env FOO=1 pkill node",
    "FOO=1 pkill node",
    "nohup pkill node &",
    "timeout 5 pkill node",
    "command pkill node",
    "xargs pkill < names.txt",
    "taskkill //F //IM grep.exe",
    "taskkill //IM bash.exe //F",
    "taskkill /F /IM node.exe",
    "TASKKILL.EXE /IM node.exe",
    '"/c/Windows/System32/taskkill.exe" //IM node.exe',
    "taskkill -IM node.exe",
    'taskkill //FI "IMAGENAME eq node.exe"',
    'wmic process where name="node.exe" delete',
    "wmic process where \"name='node.exe'\" call terminate",
    "git status; pkill node",
    "git status && pkill node",
    "false || pkill node",
    "git status | pkill node",
    "git status\npkill node",
    "git status\r\npkill node",
    "(pkill node)",
    "{ pkill node; }",
    "echo $(pkill node)",
    "echo `pkill node`",
    'echo "$(pkill node)"',
    'echo "`pkill node`"',
    "p\\kill node",
    'pk""ill node',
    "pk''ill node",
    "pki$'l'l node",
    'pki$"l"l node',
    "'pkill' node",
    "pk\\\nill node",
    'bash -c "pkill node"',
    'sh -c "killall node"',
    "cmd //c taskkill //IM node.exe",
    'powershell -Command "Stop-Process -Name node"',
    "bash <<'EOF'\npkill node\nEOF",
    "cat <<EOF\n$(pkill node)\nEOF",
    'eval "pkill node"',
    "kill $(pgrep node)",
    "kill -9 `pgrep -f vitest`",
    "pgrep node | xargs kill",
    "if true; then pkill node; fi",
    "for i in 1; do killall node; done",
    "! pkill node",
    "find . -exec pkill node \\;",
    'trap "pkill -f server" EXIT',
    "case $x in a) pkill node ;; esac",
    "f() { pkill node; }",
  ]);
});

describe("PowerShell: a kill by name is denied", { concurrency: 8 }, () => {
  expect("deny", "PowerShell", [
    "Stop-Process -Name node",
    "stop-process -name node",
    "Stop-Process -N node",
    "Stop-Process -Name:node",
    "spps -Name node",
    "kill -Name node",
    "kill node",
    "Get-Process node | Stop-Process",
    "gps node | spps",
    "Get-Process | Where-Object { $_.Name -eq 'node' } | Stop-Process",
    "Get-Process node | ForEach-Object { $_.Kill() }",
    "Get-Process node | % Kill",
    "Stop-Process -Id (Get-Process node).Id",
    "taskkill /IM node.exe /F",
    "& taskkill /IM node.exe",
    '& "C:\\Windows\\System32\\taskkill.exe" /IM node.exe /F',
    "pkill node",
    "Write-Output hi; Stop-Process -Name node",
    'Write-Output "$(Stop-Process -Name node)"',
    "$out = Stop-Process -Name node",
    "if ($true) { Stop-Process -Name node }",
    "cmd /c taskkill /IM node.exe",
    `pwsh -EncodedCommand ${encoded("Stop-Process -Name node")}`,
    "Invoke-Expression 'Stop-Process -Name node'",
    'iex "taskkill /IM node.exe"',
    "Sto`p-Process -Name node",
    "Stop-Process `\n  -Name node",
    "Get-CimInstance Win32_Process -Filter \"Name='node.exe'\" | Invoke-CimMethod -MethodName Terminate",
    "bash -c 'pkill node'",
    "Write-Output @'\nx\n'@; Stop-Process -Id 1234",
  ]);
});

describe("a kill wrapped in another command is denied", { concurrency: 8 }, () => {
  expect("deny", "Bash", [
    "sudo kill 1234",
    "command kill 1234",
    "builtin kill 1234",
    "exec kill 1234",
    "nohup kill 1234",
    "timeout 5 kill 1234",
    "FOO=1 kill 1234",
    "/usr/bin/kill 1234",
    "\\kill 1234",
    "env kill 1234",
    "xargs kill < pids.txt",
    "eval kill 1234",
    "bash -c 'kill 1234'",
    "watch kill 1234",
    "find . -name '*.pid' -exec kill 1234 ';'",
    "printf 'pkill node' | bash",
    "echo kill 1234 | sh",
    "npm test; kill 1234",
  ]);
  expect("deny", "PowerShell", [
    "Microsoft.PowerShell.Management\\Stop-Process -Id 1234",
    "Invoke-Expression 'Stop-Process -Id 1234'",
    "Start-Process taskkill -ArgumentList '/PID 1234'",
    "$k = 'Stop-Process'; & $k -Id 1234",
  ]);
});

describe("syntax the guard does not read is denied when a stop word is named", {
  concurrency: 8,
}, () => {
  expect("deny", "Bash", [
    "kill 1234 <<< x",
    "kill 1234 < pids.txt",
    "cat <<EOF\nkill 1234\nEOF",
    "echo 'kill 1234",
    'echo "kill 1234',
    "echo \u2018kill\u2019",
    "echo kill\u00a0node",
    "echo kill\u0007",
    "echo $'\\x70kill'",
    "kill $'\\061234'",
    "kill 1234\\ 5",
    "echo kill {a,b}",
    "echo kill $((1+1))",
    "echo kill >",
    "cat <<'EOF'\nkill 1234",
  ]);
  expect("deny", "PowerShell", [
    'Write-Output @"\nkill\n"@',
    "Write-Output kill <# x #>",
    'Write-Output "$($x) kill"',
    'Write-Output "${x} kill"',
  ]);
});

describe("text that cannot be read is denied, stop word or not", { concurrency: 8 }, () => {
  expect("deny", "PowerShell", [
    `pwsh -EncodedCommand ${encoded("Write-Output hi")}`,
    `powershell.exe -NoProfile -enc ${encoded("Write-Output hi")}`,
    `pwsh -ec ${encoded("Write-Output hi")}`,
    `pwsh -e ${encoded("Write-Output hi")}`,
    // The flag need not be on the launcher's line, before a separator, or after the launcher.
    `pwsh \`\n-EncodedCommand ${encoded("Write-Output hi")}`,
    `pwsh -File build.ps1; pwsh \`\r\n-enc ${encoded("Write-Output hi")}`,
    `pwsh 2>&1 -enc ${encoded("Write-Output hi")}`,
    `pwsh -wd "a;b|c" -enc ${encoded("Write-Output hi")}`,
    `Start-Process pwsh -ArgumentList '-NoProfile','-enc',$b`,
    `Start-Process -ArgumentList "-enc $b" -FilePath powershell.exe`,
    `powershell –EncodedCommand ${encoded("Write-Output hi")}`,
  ]);
  expect("deny", "Bash", [
    `powershell \\\n-EncodedCommand ${encoded("Write-Output hi")}`,
    `powershell.exe -Encoded\\\nCommand ${encoded("Write-Output hi")}`,
    `pwsh -NoProfile \\\n  -enc ${encoded("Write-Output hi")}`,
    "printf $'\\x41'",
    "echo $'\\u0041'",
    "echo $'\\101'",
  ]);
  expect("allow", "Bash", [
    "node -e 'console.log(1)'",
    "set -e; echo $'a\\tb'",
    "grep -rn powershell docs",
  ]);
  expect("allow", "PowerShell", ["pwsh -ExecutionPolicy Bypass -File build.ps1"]);
});

describe("the allowed forms of a kill are allowed", { concurrency: 8 }, () => {
  expect("allow", "Bash", [
    "kill 1234",
    "kill -9 1234",
    "kill -KILL 1234",
    "kill -15 1234",
    "kill -TERM 1234",
    "kill -2 1234",
    "kill -INT 1234",
    "kill -0 1234",
    "kill -s 0 1234",
    "kill 1234 2>/dev/null",
    "kill 1234; echo stopped",
    "kill 1234 && echo stopped || echo gone",
    "kill 1234 &",
    "kill 1234 # the dev server I started",
    "taskkill //PID 1234 //F",
    "taskkill -F -PID 1234",
    "TASKKILL.EXE /pid 1234 /f",
    "cd /tmp && kill 1234 && sleep 1 && kill -0 1234",
  ]);
  expect("allow", "PowerShell", [
    "Stop-Process -Id 1234",
    "Stop-Process -Id 1234 -Force",
    "stop-process -id 1234 -force",
    "Stop-Process -Force -Id 1234",
    "kill 1234",
    "taskkill /PID 1234 /F",
    "Stop-Process -Id 1234 2>&1 | Write-Output",
    "Set-Location x; Stop-Process -Id 1234",
    "Start-Sleep 1; Stop-Process -Id 1234",
  ]);
  expect("allow", "Monitor", ["kill 1234", "Stop-Process -Id 1234", "taskkill /PID 1234"]);
});

describe("a kill outside the allowed forms is denied", { concurrency: 8 }, () => {
  // /T also stops the child processes, so it is more than the one id.
  expect("deny", "Bash", [
    "taskkill /PID 1234 /T",
    "taskkill //PID 1234 //T //F",
    "taskkill -PID 1234 -F -T",
  ]);
  expect("deny", "PowerShell", ["taskkill /PID 1234 /T /F"]);
  expect("deny", "Bash", [
    "kill 1234 5678",
    "kill -TERM 1234 5678",
    "kill %1",
    "kill %%",
    "kill $!",
    "kill $pid",
    'kill "$SERVER_PID"',
    "kill $(cat server.pid)",
    "kill -- 1234",
    "kill -- -1234",
    "kill -9 -1234",
    "kill -1 1234",
    "kill -HUP 1234",
    "kill -SIGKILL 1234",
    "kill -s TERM 1234",
    "kill -s 9 1234",
    "kill -n 0 1234",
    "kill --signal=0 1234",
    "kill -0 $(pgrep -f server)",
    "kill -l",
    "kill -L",
    "kill --help",
    "kill 01234",
    "kill +1234",
    "kill",
    'taskkill //F //FI "PID eq 1234"',
    "taskkill /PID 1234 /PID 5678",
    "taskkill /PID 0",
    "taskkill /PID $pid",
    "taskkill /PID:1234",
    "taskkill /PID 1234 /IM node.exe",
    "taskkill /PID 1234 /F /F",
    "taskkill /F",
    "ssh host 'kill 1234'",
    "env -S 'kill 1234'",
    'trap "kill $SERVER_PID" EXIT',
  ]);
  expect("deny", "PowerShell", [
    "Stop-Process 1234",
    "spps -Id 1234",
    "Stop-Process -Id 1234,5678",
    "Stop-Process -Id:1234",
    "Stop-Process -Id $p.Id",
    "Stop-Process -Id 1234 -Name node",
    "Stop-Process -Id 1234 -Force -Force",
    "Stop-Process -Id 1234 ''",
    "Stop-Process -Force -Id 1234 -Force",
    "Stop-Process -InputObject $p",
    "$p | Stop-Process",
    "$p.Kill()",
    "$p = Start-Process node -PassThru; Stop-Process -Id $p.Id",
    "Get-Process -Id 1234 | Stop-Process",
    "kill $pid 2>$null",
    'taskkill /F /FI "PID eq 1234"',
  ]);
});

const COMMIT_BODY = [
  "git commit -F - <<'EOF'",
  "harness-v2/48: deny `pkill`, `killall` and taskkill /IM",
  "",
  "Don't stop processes by name; the machine is shared. Stop-Process -Name node $(x) {y}",
  "EOF",
].join("\n");

describe("a stop word as text is allowed", { concurrency: 8 }, () => {
  expect("allow", "Bash", [
    "",
    "pgrep -f vitest",
    "ps aux | grep node",
    "node --test .claude/hooks/tests/block-name-kills.test.mjs",
    "git checkout kill-switch && cat docs/kill.md",
    "ls skills",
    'echo "pkill node"',
    "echo 'taskkill /IM node.exe'",
    "echo pkill node",
    'git commit -m "Deny pkill and taskkill /IM"',
    "git commit -am 'x && taskkill /IM node.exe'",
    "git commit --message='deny pkill'",
    COMMIT_BODY,
    "gh pr create --base development --title 'Deny pkill' --body 'Denies `pkill` and `Stop-Process -Name`'",
    "gh pr create --base development --body-file - <<'EOF'\nDenies `pkill`.\nEOF",
    'grep -rn "pkill" .claude/hooks',
    "grep -E 'taskkill.*/IM' notes.txt",
    "# pkill node",
    "git status # then pkill node",
    "cat <<'EOF' > notes.md\npkill node\nEOF",
    'cat <<"EOF" > notes.md\n$(pkill node) `x` {y}\nEOF',
    "cat <<-'EOF' > notes.md\n\tpkill node\n\tEOF",
    "git log --grep=taskkill",
    "git log --oneline | grep -i kill | head -5",
    "ls 2>&1 | grep pkill",
    'echo "stop; pkill node"',
    "echo terminate > out.txt",
    "wc -l name-kills.mjs && tail -n 3 kill.log",
  ]);
  expect("allow", "PowerShell", [
    'Write-Output "Stop-Process -Name node"',
    "Write-Output 'taskkill /IM node.exe'",
    "Write-Host 'it''s pkill'",
    'git commit -m "Deny Stop-Process -Name and taskkill /IM"',
    'Select-String -Pattern "pkill" -Path notes.txt',
    "# Stop-Process -Name node",
    "Write-Output hi # pkill node",
    'Write-Output "a; Stop-Process -Name node"',
    "Write-Output kill",
    "Get-Process node",
    "Get-Process node | % Name",
    "Set-Location C:\\work; Write-Output 'kill'",
  ]);
  expect("allow", "Monitor", ["echo pkill", "tail -f server.log | grep -i terminate"]);
});

describe("git and gh: a stop word outside a message is denied", { concurrency: 8 }, () => {
  expect("deny", "Bash", [
    "git -c core.pager='pkill node' log",
    "git rebase -x 'kill 1234' HEAD~2",
    "git commit -m ok pkill",
    "git commit --message ok --amend killall",
    "gh pr create --title x --body y --assignee pkill",
    "gh alias set k 'kill 1234'",
  ]);
  expect("allow", "Bash", [
    "git log --grep pkill",
    "gh pr create --title 'Deny pkill' --body \"Denies taskkill /IM\"",
    "gh pr edit 734 --body='Allows kill <pid> only'",
  ]);
});

describe("the old reader allowed these; under the allowlist they are denied", {
  concurrency: 8,
}, () => {
  expect("deny", "Bash", [
    "git commit -m \"$(cat <<'EOF'\ndeny pkill\nEOF\n)\"",
    "cat <<EOF\npkill node and it's fine\nEOF",
    "man pkill",
    "command -v pkill",
    "which killall",
    '[[ "$cmd" =~ ^(pkill|killall)$ ]] && echo deny',
    'case "$x" in\npkill) echo deny ;;\nesac',
    "words=(pkill killall)",
    "pgrep node\nkill 1234",
    "find . -name pkill",
    "env -S 'echo pkill node'",
    "pnpm test 2>&1 | grep kill",
    "printf '%s\\n' \"Stop-Process -Name node\"",
    "git --no-pager log --grep=kill",
    "git stash push -m 'kill 1234'",
  ]);
  expect("deny", "PowerShell", [
    "gh pr create --base development --body @'\nDenies taskkill /IM.\n'@",
    "<# Stop-Process -Name node #>",
    "Get-ChildItem 2>&1 | Select-String pkill",
    '"pkill" | Set-Content notes.txt',
    '$tool = "pkill"',
    "Get-Process node | Out-File log.terminate",
    "Get-Process node\nStop-Process -Id 1234",
  ]);
});

describe("the payload", () => {
  test("a payload the hook cannot read is denied", async () => {
    for (const payload of ["not json", "null", "5"]) {
      const result = await verdict(payload);
      assert.equal(result.permission, "deny", payload);
      assert.equal(result.status, 2);
    }
  });

  test("a command that is not a string is denied", async () => {
    for (const command of [["pkill", "node"], { text: "pkill node" }, 5, null]) {
      const result = await verdict(JSON.stringify({ tool_name: "Bash", tool_input: { command } }));
      assert.equal(result.permission, "deny", JSON.stringify(command));
      assert.equal(result.status, 2);
    }
  });

  test("a Monitor call without a command is allowed", async () => {
    const result = await verdict(JSON.stringify({ tool_name: "Monitor", tool_input: {} }));
    assert.equal(result.permission, "allow");
  });

  test("a shell call without a command is denied", async () => {
    for (const tool of ["Bash", "PowerShell", undefined]) {
      const result = await verdict(JSON.stringify({ tool_name: tool, tool_input: {} }));
      assert.equal(result.permission, "deny", String(tool));
    }
  });

  test("a payload without a tool is read in both shells", async () => {
    assert.equal((await judge("echo kill \\", undefined)).permission, "deny");
    assert.equal((await judge("echo kill \\", "PowerShell")).permission, "allow");
    assert.equal((await judge("echo kill @'x'", "Bash")).permission, "allow");
    assert.equal((await judge("echo kill @'x'", undefined)).permission, "deny");
    assert.equal((await judge("kill 1234", undefined)).permission, "allow");
  });
});

test("the reason lists the allowed forms and says to stop only your own processes", async () => {
  const { message } = await judge("taskkill //F //IM node.exe", "Bash");
  assert.match(message, /stop only processes you started yourself, and only by their id/i);
  assert.match(message, /kill <pid>/);
  assert.match(message, /kill -0 <pid>/);
  assert.match(message, /Stop-Process -Id <pid>/);
  assert.match(message, /taskkill \/PID <pid>/);
  assert.match(message, /taskkill \/\/F \/\/IM node\.exe/, "it names what it denied");
});

test("a long Markdown body is read quickly", async () => {
  const line = '- Denies `pkill`, "quoted" and it\'s text: taskkill /IM node.exe (a) {b} $x\n';
  const body = `gh pr create --base development --body-file - <<'EOF'\n${line.repeat(4000)}EOF`;
  const start = process.hrtime.bigint();
  const result = await judge(body, "Bash");
  const seconds = Number(process.hrtime.bigint() - start) / 1e9;
  assert.equal(result.permission, "allow");
  assert.ok(seconds < 3, `${seconds} s`);
});

// harness-v2/04's relative parity method: one list of spellings, each run through the ratchet
// runner as a Bash and as a PowerShell command (the second also read rewritten). A spelling one
// shell denies must be denied by every shell. With one allowlist for every grammar this holds by
// construction; the suite keeps the runner's rewrite honest.
const SHELLS = ["Bash", "PowerShell"];
const DENIED = [
  "pkill node",
  "killall node",
  "taskkill /IM node.exe /F",
  "TASKKILL.EXE -IM node.exe",
  'taskkill /FI "IMAGENAME eq node.exe"',
  'taskkill /F /FI "PID eq 1234"',
  "Stop-Process -Name node",
  "Stop-Process node",
  "Get-Process node | Stop-Process",
  "gps node | spps",
  "wmic process where \"name='node.exe'\" delete",
  "git status; pkill node",
  "echo x && killall node",
  "cmd /c taskkill /IM node.exe",
  "bash -c 'pkill node'",
  "pwsh -c 'Stop-Process -Name node'",
  "Write-Output $(pkill node)",
  "Get-Process node |\nStop-Process",
  "Get-Process node\n| Stop-Process",
  "(Get-Process node).Kill()",
  "Get-Process node | % Kill",
  "kill node",
  "kill $pid",
  "Stop-Process $p.Id",
  "ssh host 'kill 1234'",
  "watch pkill node",
  "env -S 'pkill node'",
  "sudo kill 1234",
  "pgrep node | xargs kill -q 0",
  "echo ${x:-$(pkill node)}",
  "$tool = 'pkill'",
  "skill -KILL node",
  "fuser -k 3000/tcp",
  "npx kill-port 3000",
  "Get-CimInstance Win32_Process | Remove-CimInstance",
];
const ALLOWED = [
  "taskkill /PID 1234 /F",
  "Stop-Process -Id 1234",
  "Stop-Process -Id 1234 -Force",
  "kill 1234",
  "kill -0 1234",
  "echo 'pkill node'",
  'git commit -m "deny pkill and taskkill /IM"',
  "grep -rn pkill .claude/hooks",
  "Write-Output 'Stop-Process -Name node'",
  "cd x; kill 1234",
];

describe("through the runner, every shell judges a spelling alike", () => {
  let root;
  before(() => {
    root = realpathSync(mkdtempSync(join(tmpdir(), "name-kills-")));
    cpSync(HOOKS, join(root, ".claude/hooks"), { recursive: true });
    execFileSync("git", ["init", "-q", root]);
  });
  after(() => rmSync(root, { recursive: true, force: true }));

  /** The shells whose runner reading allows `command`. */
  async function allowedBy(command) {
    const shells = [];
    for (const tool of SHELLS) {
      const payload = JSON.stringify({ tool_name: tool, cwd: root, tool_input: { command } });
      const { status } = await spawned(
        process.execPath,
        [join(root, ".claude/hooks/ratchets.mjs")],
        payload,
        root,
      );
      if (status === 0) {
        shells.push(tool);
      }
    }
    return shells;
  }

  describe("where one shell denies a spelling, every shell denies it", { concurrency: 4 }, () => {
    for (const command of DENIED) {
      test(command, async () => assert.deepEqual(await allowedBy(command), [], command));
    }
  });

  describe("an allowed form or a name as text is allowed in every shell", {
    concurrency: 4,
  }, () => {
    for (const command of ALLOWED) {
      test(command, async () => assert.deepEqual(await allowedBy(command), SHELLS, command));
    }
  });
});
