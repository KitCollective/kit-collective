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

describe("Bash: a kill by name is denied", { concurrency: 8 }, () => {
  expect("deny", "Bash", [
    "pkill node",
    "pkill -f vitest",
    "killall node",
    "/usr/bin/pkill node",
    "sudo pkill node",
    "sudo -u root killall node",
    "env FOO=1 pkill node",
    "FOO=1 pkill node",
    "nohup pkill node &",
    "timeout 5 pkill node",
    "timeout -s KILL 5 pkill node",
    "time pkill node",
    "command pkill node",
    "xargs pkill < names.txt",
    "echo node | xargs -I{} pkill {}",
    "taskkill //F //IM grep.exe",
    "taskkill //IM bash.exe //F",
    "taskkill /F /IM node.exe",
    "taskkill /im node.exe",
    "TASKKILL.EXE /IM node.exe",
    '"/c/Windows/System32/taskkill.exe" //IM node.exe',
    "taskkill -IM node.exe",
    'taskkill //FI "IMAGENAME eq node.exe"',
    'taskkill //F //T //FI "IMAGENAME eq node.exe"',
    'wmic process where name="node.exe" delete',
    "wmic process where \"name='node.exe'\" call terminate",
    "git status; pkill node",
    "git status && pkill node",
    "false || pkill node",
    "git status | pkill node",
    "git status\npkill node",
    "(pkill node)",
    "{ pkill node; }",
    "echo $(pkill node)",
    "echo `pkill node`",
    'echo "$(pkill node)"',
    'echo "`pkill node`"',
    "p\\kill node",
    'pk""ill node',
    "pk''ill node",
    "'pkill' node",
    '"pkill" node',
    "pk\\\nill node",
    'bash -c "pkill node"',
    "bash -lc 'pkill node'",
    'sh -c "killall node"',
    "cmd //c taskkill //IM node.exe",
    'cmd /c "taskkill /IM node.exe /F"',
    "cmd.exe /C taskkill /F /IM node.exe",
    'powershell -Command "Stop-Process -Name node"',
    "pwsh -c 'Get-Process node | Stop-Process'",
    'powershell.exe -NoProfile -Command "spps -n node"',
    "bash <<'EOF'\npkill node\nEOF",
    "cat <<EOF\n$(pkill node)\nEOF",
    'eval "pkill node"',
    "kill $(pgrep node)",
    "kill -9 `pgrep -f vitest`",
    "pgrep node | xargs kill",
    "pidof node | xargs kill -9",
    "if true; then pkill node; fi",
    "for i in 1; do killall node; done",
    "! pkill node",
  ]);
});

describe("PowerShell: a kill by name is denied", { concurrency: 8 }, () => {
  expect("deny", "PowerShell", [
    "Stop-Process -Name node",
    "Stop-Process -Name node -Force",
    "stop-process -name node",
    "Stop-Process -N node",
    "Stop-Process -Name:node",
    "Stop-Process -ProcessName node",
    "spps -Name node",
    "kill -Name node",
    "Get-Process node | Stop-Process",
    "Get-Process -Name node | Stop-Process -Force",
    "gps node | spps",
    "ps node | kill",
    "Get-Process | Where-Object { $_.Name -eq 'node' } | Stop-Process",
    "Get-Process node | ForEach-Object { $_.Kill() }",
    "Get-Process node | % { Stop-Process -Id $_.Id }",
    "(Get-Process node).Kill()",
    "Stop-Process -Id (Get-Process node).Id",
    "Stop-Process -InputObject (Get-Process -Name node)",
    "taskkill /IM node.exe /F",
    "& taskkill /IM node.exe",
    '& "C:\\Windows\\System32\\taskkill.exe" /IM node.exe /F',
    "& 'C:\\Windows\\System32\\TASKKILL.EXE' /im node.exe",
    'taskkill.exe /F /FI "IMAGENAME eq node.exe"',
    "pkill node",
    "Write-Output hi; Stop-Process -Name node",
    "git status && Stop-Process -Name node",
    'Write-Output "$(Stop-Process -Name node)"',
    "$out = Stop-Process -Name node",
    "if ($true) { Stop-Process -Name node }",
    "cmd /c taskkill /IM node.exe",
    'cmd.exe /c "taskkill /F /IM node.exe"',
    'powershell -Command "Stop-Process -Name node"',
    `pwsh -EncodedCommand ${encoded("Stop-Process -Name node")}`,
    "Invoke-Expression 'Stop-Process -Name node'",
    'iex "taskkill /IM node.exe"',
    "Sto`p-Process -Name node",
    "Stop-Process `\n  -Name node",
    "wmic process where \"name='node.exe'\" delete",
    "Get-CimInstance Win32_Process -Filter \"Name='node.exe'\" | Invoke-CimMethod -MethodName Terminate",
    "Get-WmiObject Win32_Process -Filter \"Name='node.exe'\" | Remove-WmiObject",
    "bash -c 'pkill node'",
  ]);
});

const COMMIT_BODY = [
  "git commit -m \"$(cat <<'EOF'",
  "harness-v2/48: deny `pkill`, `killall` and taskkill /IM",
  "",
  "Don't stop processes by name; the machine is shared. Stop-Process -Name node",
  "EOF",
  ')"',
].join("\n");

describe("Bash: a kill by id, and a name as text, are allowed", { concurrency: 8 }, () => {
  expect("allow", "Bash", [
    "kill 1234",
    "kill -9 1234",
    "kill -TERM 1234 5678",
    "kill %1",
    "kill $(cat server.pid)",
    'kill "$SERVER_PID"',
    "taskkill //PID 1234 //F",
    "taskkill /PID 1234 /T /F",
    'taskkill //F //FI "PID eq 1234"',
    "pgrep -f vitest",
    "ps aux",
    "ps aux | grep node",
    'echo "pkill node"',
    "echo 'taskkill /IM node.exe'",
    "echo pkill node",
    'git commit -m "Deny pkill and taskkill /IM"',
    COMMIT_BODY,
    "gh pr create --base development --body 'Denies `pkill` and `Stop-Process -Name`'",
    'grep -rn "pkill" .claude/hooks',
    "grep -E 'taskkill.*/IM' notes.txt",
    "# pkill node",
    "git status # then pkill node",
    "cat <<'EOF' > notes.md\npkill node\nEOF",
    "cat <<EOF\npkill node and it's fine\nEOF",
    "node --test .claude/hooks/tests/block-name-kills.test.mjs",
    "man pkill",
    "command -v pkill",
    "which killall",
    "printf '%s\\n' \"Stop-Process -Name node\"",
    "git log --grep=taskkill",
    'echo "unterminated and pkill',
    "ls 2>&1 | grep pkill",
    'echo "stop; pkill node"',
    "git commit -m 'x && taskkill /IM node.exe'",
    "# old way: x; pkill node",
  ]);
});

describe("PowerShell: a kill by id, and a name as text, are allowed", { concurrency: 8 }, () => {
  expect("allow", "PowerShell", [
    "Stop-Process -Id 1234",
    "Stop-Process -Id 1234 -Force",
    "Stop-Process 1234",
    "spps -Id 1234",
    "kill 1234",
    "$p = Start-Process node -PassThru; Stop-Process -Id $p.Id",
    "$p | Stop-Process",
    "$p.Kill()",
    "Get-Process -Id 1234 | Stop-Process",
    "Get-Process node",
    "Get-Process | Sort-Object CPU",
    "ps aux",
    "taskkill /PID 1234 /F",
    'Write-Output "Stop-Process -Name node"',
    "Write-Output 'taskkill /IM node.exe'",
    'git commit -m "Deny Stop-Process -Name and taskkill /IM"',
    "gh pr create --base development --body @'\nDenies `Stop-Process -Name` and taskkill /IM.\nIt's text.\n'@",
    'Select-String -Pattern "pkill" -Path notes.txt',
    "# Stop-Process -Name node",
    "<# Stop-Process -Name node #>",
    "Write-Output hi # pkill node",
    "if (Get-Process node -ErrorAction SilentlyContinue) { Stop-Process -Id $serverPid }",
    "Get-ChildItem 2>&1 | Select-String pkill",
    'Write-Output "a; Stop-Process -Name node"',
    "Write-Output 'a | Stop-Process -Name node'",
    "# old way: x; Stop-Process -Name node",
    "<# x\n; Stop-Process -Name node #>",
    'Write-Output @"\nshown; Stop-Process -Name node\n"@',
  ]);
});

describe("Bash: a name in a pattern, a test or an array is text", { concurrency: 8 }, () => {
  expect("allow", "Bash", [
    '[[ "$cmd" =~ ^(pkill|killall)$ ]] && echo deny',
    '[[ "$cmd" =~ (pkill|killall) ]] && echo deny',
    'case "$x" in (pkill|killall) echo deny ;; esac',
    'case "$x" in\npkill) echo deny ;;\nesac',
    'case "$x" in\n  pkill|killall) echo no ;;\n  *) echo yes ;;\nesac',
    'words=(pkill killall); echo "$words"',
    "words=(\n  pkill\n  killall\n)",
    "case $x in a) echo a ;; esac; echo pkill",
    "f() { echo pkill; }",
  ]);
  expect("deny", "Bash", [
    'case "$x" in\n  stop) pkill node ;;\nesac',
    "case $x in (a) pkill node;; esac",
    "case $x in a) echo a ;; b) killall node ;; esac",
    "case $x in a) echo a\n  pkill node\nesac",
    "case $x in a) echo a ;; esac; pkill node",
    "case $x in $(pkill node)) echo ;; esac",
    "case $(pkill node) in a) echo ;; esac",
    "[[ -n $(pkill node) ]]",
    '[[ "$x" =~ ^($(pkill node))$ ]]',
    "words=($(pkill node))",
    "if true; then case $x in a) pkill node ;; esac; fi",
    "f() { pkill node; }",
    "function f { pkill node; }",
    "f () { pkill node; }",
    "function f() {\n  pkill node\n}",
    "if(pkill node); then :; fi",
    "!(pkill node)",
    "time(pkill node)",
  ]);
});

describe("a pipeline that goes on after a newline still feeds its kill", { concurrency: 8 }, () => {
  expect("deny", "Bash", [
    "pgrep node |\nxargs kill",
    "pgrep node | # comment\nxargs kill",
    "pgrep node |\n\n  # comment\n  xargs kill",
  ]);
  expect("deny", "PowerShell", [
    "Get-Process node |\nStop-Process",
    "Get-Process node |\n  # comment\n  Stop-Process",
    "Get-Process node\n| Stop-Process",
    "Get-Process node\n\n  | Stop-Process -Force",
  ]);
  expect("allow", "Bash", ["pgrep node\nkill 1234", "pgrep node ||\nkill 1234"]);
  expect("allow", "PowerShell", ["Get-Process node\nStop-Process -Id 1234"]);
});

describe("PowerShell: a quoted string starting a statement is a value", { concurrency: 8 }, () => {
  expect("allow", "PowerShell", [
    '"pkill" | Set-Content notes.txt',
    "'taskkill /IM node.exe' | Out-File notes.txt",
    '$msg = "see docs/pkill"',
    '$tool = "pkill"',
    "Get-Process node | Out-File log.terminate",
  ]);
  expect("deny", "PowerShell", [
    '& "C:\\Windows\\System32\\taskkill.exe" /IM node.exe',
    '$out = & "taskkill.exe" /IM node.exe',
    '. "C:\\Windows\\System32\\taskkill.exe" /IM node.exe',
    "'x'; Stop-Process -Name node",
  ]);
});

describe("Bash: trap and find -exec run their command", { concurrency: 8 }, () => {
  expect("deny", "Bash", [
    'trap "pkill -f server" EXIT',
    "trap -- 'killall node' INT TERM",
    "find . -exec pkill node \\;",
    "find . -name x -execdir pkill {} +",
    "find . -ok killall node \\;",
    "find . -okdir sh -c 'pkill node' \\;",
  ]);
  expect("allow", "Bash", [
    "trap - EXIT",
    "trap -p",
    'trap "kill $SERVER_PID" EXIT',
    "find . -name pkill",
    "find /tmp -name '*.log' -exec rm {} \\;",
    "find . -exec grep -l 'pkill node' {} +",
  ]);
});

describe("Bash: kill -0 only asks whether a process lives", { concurrency: 8 }, () => {
  expect("allow", "Bash", [
    "kill -0 $(pgrep -f server)",
    "pgrep node | xargs kill -0",
    "kill -s 0 $(pgrep -f server)",
    "kill -n 0 $(pgrep -f server)",
    "kill --signal 0 $(pgrep -f server)",
    "pgrep node | xargs kill -s 0",
  ]);
  expect("deny", "Bash", [
    "kill -9 $(pgrep -f server)",
    "pgrep node | xargs kill -TERM",
    "kill -s 9 $(pgrep -f server)",
    "kill -n 15 $(pgrep -f server)",
  ]);
});

describe("a plain name where a kill takes an id is denied", { concurrency: 8 }, () => {
  expect("deny", "PowerShell", [
    "Stop-Process node",
    "stop-process NODE",
    "spps node",
    "kill node",
    "Stop-Process -Force node",
    "Stop-Process -ErrorAction SilentlyContinue node",
    "Stop-Process 'node'",
    'Stop-Process "node.exe"',
    "Microsoft.PowerShell.Management\\Stop-Process node",
    "git status; spps node",
    "git status | kill node",
    "$x = Stop-Process node",
    "pwsh -Command 'Stop-Process -Force node'",
  ]);
  expect("deny", "Bash", [
    "kill node",
    "kill -9 node",
    "kill -TERM node",
    "kill -s TERM node",
    "kill 'node'",
    "/usr/bin/kill node",
    "sudo kill -9 node",
    "git status; kill node",
    "echo x | kill node",
    'bash -c "kill node"',
  ]);
  expect("allow", "PowerShell", [
    "Stop-Process 1234",
    "Stop-Process 1234,5678",
    "Stop-Process $x",
    "Stop-Process $x.Id",
    "Stop-Process $($p.Id)",
    "Stop-Process ($p.Id)",
    "Stop-Process @(1234, 5678)",
    "Stop-Process -ErrorAction SilentlyContinue 1234",
    "Stop-Process -ea 0 1234",
    "Stop-Process -Confirm:$false 1234",
    "Stop-Process -InputObject $p",
    "Stop-Process -Id $serverPid -Force",
    "kill $pid 2>$null",
    "spps `$x",
    "Write-Output kill",
  ]);
  expect("allow", "Bash", [
    "kill 1234 5678",
    "kill $x",
    "kill $!",
    'kill "$' + '{pids[@]}"',
    "kill %1",
    "kill %%",
    "kill %vim",
    "kill -- -1234",
    "kill -9 -1234",
    "kill $(cat server.pid)",
    "kill `cat server.pid`",
    "find . -name '*.pid' -exec kill {} \\;",
    "xargs kill {} < pids.txt",
    "kill -s TERM 1234",
    "kill -n 9 1234",
    "kill --signal TERM 1234",
    "kill -l",
    "kill -l 15",
    "kill -l TERM",
    "kill -L",
    "kill --help",
    "kill 1234 2>/dev/null",
    "echo kill node",
    "man kill",
  ]);
});

describe("env -S, watch, ssh and fish -c run their command", { concurrency: 8 }, () => {
  expect("deny", "Bash", [
    "env -S 'pkill node'",
    "env -S'pkill node'",
    "env --split-string='pkill node'",
    "env --split-string 'pkill node'",
    "env -S 'FOO=1 killall node'",
    "watch pkill node",
    'watch "pkill node"',
    "watch -n 5 pkill node",
    "ssh host pkill node",
    'ssh -i key host "pkill -f metro"',
    "ssh -p 22 -l me host 'killall node'",
    "fish -c 'pkill node'",
  ]);
  expect("allow", "Bash", [
    "env -S 'echo pkill node'",
    "env -S 'kill 1234'",
    "watch -n 5 git status",
    "watch 'ps aux | grep node'",
    "ssh host",
    "ssh -i key host 'kill 1234'",
    "ssh host echo 'pkill node'",
    "fish -c 'echo pkill node'",
  ]);
});

describe("PowerShell: ForEach-Object calling Kill is a kill", { concurrency: 8 }, () => {
  expect("deny", "PowerShell", [
    "Get-Process node | % Kill",
    "Get-Process node | % kill",
    "Get-Process node | ForEach-Object Kill",
    "Get-Process node | ForEach-Object -MemberName Kill",
    "gps node | foreach Kill",
    "Get-Process -Name node | % -MemberName Kill",
  ]);
  expect("allow", "PowerShell", [
    "$p | % Kill",
    "Get-Process node | % Name",
    "Get-Process | ForEach-Object -MemberName Name",
  ]);
});

describe("taskkill /FI is allowed only as PID eq one number", { concurrency: 8 }, () => {
  expect("deny", "Bash", [
    'taskkill /F /FI "PID ne 1234"',
    'taskkill //F //FI "PID ne 1234"',
    'taskkill -F -FI "PID ne 1234"',
    'taskkill //F //FI "PID gt 1234"',
    'taskkill //F //FI "PID lt 1234"',
    'taskkill //F //FI "PID ge 1"',
    'taskkill //F //FI "PID le 99999"',
    'taskkill //F //FI "PID eq $pid"',
    'taskkill //F //FI "PID eq 1234,5678"',
    'taskkill //F //FI "PID eq 1234 5678"',
    'taskkill //F //FI "PID eq 1234" //FI "PID ne 1"',
    "taskkill //F //FI",
    'cmd /c taskkill /F /FI "PID ne 1234"',
    "cmd //c 'taskkill //F //FI \"PID ne 1234\"'",
    'cmd //c "taskkill //F //FI \\"PID gt 0\\""',
  ]);
  expect("deny", "PowerShell", [
    'taskkill /F /FI "PID ne 1234"',
    "taskkill.exe /F /FI 'PID gt 0'",
    'taskkill -F -FI "PID le 99999"',
    'taskkill /F /FI "PID eq $pid"',
    "taskkill /F /FI",
    "cmd /c 'taskkill /F /FI \"PID ne 1234\"'",
  ]);
  expect("allow", "Bash", [
    'taskkill //F //FI "PID eq 1234"',
    'taskkill /F /FI "pid EQ 1234"',
    'taskkill -F -FI "  PID   eq   1234 "',
    "cmd //c 'taskkill //F //FI \"PID eq 1234\"'",
  ]);
  expect("allow", "PowerShell", [
    'taskkill /F /FI "PID eq 1234"',
    "taskkill.exe /FI 'pid eq 1234' /T",
    "cmd /c 'taskkill /F /FI \"PID eq 1234\"'",
  ]);
});

describe("Bash: kill --signal=0 is a probe", { concurrency: 8 }, () => {
  expect("allow", "Bash", [
    "kill --signal=0 $(pgrep -f server)",
    "pgrep node | xargs kill --signal=0",
  ]);
  expect("deny", "Bash", [
    "kill --signal=9 $(pgrep -f server)",
    "kill --signal=TERM $(pgrep -f server)",
  ]);
});

describe("Bash: kill with -1 as a target signals every process", { concurrency: 8 }, () => {
  expect("deny", "Bash", [
    "kill -9 -1",
    "kill -- -1",
    "kill -s KILL -1",
    "kill -TERM -1",
    "kill -1 -1",
    "kill -n 9 -1",
    "kill --signal KILL -1",
    "kill --signal=KILL -1",
    "kill -9 -- -1",
    "kill 1234 -1",
    "sudo kill -9 -1",
    "bash -c 'kill -9 -1'",
  ]);
  expect("allow", "Bash", [
    "kill -1 1234",
    "kill -1",
    "kill -- -1234",
    "kill -9 -1234",
    "kill -0 -1",
    "kill -HUP 1234",
  ]);
});

describe("Monitor and payloads without a tool are read in both shells", { concurrency: 8 }, () => {
  expect("deny", "Monitor", ["pkill node", "Stop-Process -Name node", "ps node | kill"]);
  expect("deny", undefined, ["taskkill //IM node.exe", "Get-Process node | Stop-Process"]);
  expect("allow", "Monitor", ["kill 1234", "Stop-Process -Id 1234", "echo pkill"]);
});

test("the reason says to stop only your own processes, by their id", async () => {
  const { message } = await judge("taskkill //F //IM node.exe", "Bash");
  assert.match(message, /stop only processes you started yourself/i);
  assert.match(message, /only by their id/i);
  assert.match(message, /kill <pid>/);
  assert.match(message, /Stop-Process -Id <pid>/);
  assert.match(message, /taskkill \/PID <pid>/);
  assert.match(message, /taskkill \/IM/, "it names what it denied");
});

test("a payload the hook cannot read is denied", async () => {
  const result = await verdict("not json");
  assert.equal(result.permission, "deny");
  assert.equal(result.status, 2);
});

test("a call without a command is allowed", async () => {
  const result = await verdict(JSON.stringify({ tool_name: "Monitor", tool_input: {} }));
  assert.equal(result.permission, "allow");
});

test("a long Markdown body is read quickly", async () => {
  const line = '- Denies `pkill`, "quoted" and it\'s text: taskkill /IM node.exe (a) {b} $x\n';
  const body = `gh pr create --base development --body "$(cat <<'EOF'\n${line.repeat(4000)}EOF\n)"`;
  const start = process.hrtime.bigint();
  const result = await judge(body, "Bash");
  const seconds = Number(process.hrtime.bigint() - start) / 1e9;
  assert.equal(result.permission, "allow");
  assert.ok(seconds < 3, `${seconds} s`);
});

// harness-v2/04's relative parity method: one list of spellings, each run through the ratchet
// runner as a Bash and as a PowerShell command (the second also read rewritten). A spelling one
// shell denies must be denied by every shell. `ps` is left out: it is another command in each
// shell.
const SHELLS = ["Bash", "PowerShell"];
const DENIED = [
  "pkill node",
  "killall node",
  "taskkill /IM node.exe /F",
  "taskkill /F /im node.exe",
  "TASKKILL.EXE -IM node.exe",
  'taskkill /FI "IMAGENAME eq node.exe"',
  'taskkill /F /FI "PID ne 1234"',
  "taskkill /F /FI 'PID gt 0'",
  "Stop-Process -Name node",
  "spps -Name node",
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
  "Stop-Process node",
  "spps -Force node",
  "kill node",
  "ssh host pkill node",
  "watch pkill node",
  "env -S 'pkill node'",
  "sudo pkill node",
];
const ALLOWED = [
  "taskkill /PID 1234 /F",
  'taskkill /F /FI "PID eq 1234"',
  "Stop-Process -Id 1234",
  "echo 'pkill node'",
  'git commit -m "deny pkill and taskkill /IM"',
  "grep -rn pkill .claude/hooks",
  "Write-Output 'Stop-Process -Name node'",
  "kill 1234",
  "Stop-Process $p.Id",
  "ssh host 'kill 1234'",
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

  describe("where one shell denies a kill by name, every shell denies it", {
    concurrency: 4,
  }, () => {
    for (const command of DENIED) {
      test(command, async () => assert.deepEqual(await allowedBy(command), [], command));
    }
  });

  describe("a kill by id or a name as text is allowed in every shell", { concurrency: 4 }, () => {
    for (const command of ALLOWED) {
      test(command, async () => assert.deepEqual(await allowedBy(command), SHELLS, command));
    }
  });
});
