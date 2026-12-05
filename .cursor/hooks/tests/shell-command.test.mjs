import assert from "node:assert/strict";
import { test } from "node:test";
import { normalizeShellCommand, SHELL_TOOLS } from "../../../.claude/hooks/shell-command.mjs";

const cases = (pairs) => {
  for (const [from, to] of pairs) {
    assert.equal(normalizeShellCommand(from), to, from);
  }
};

test("the shell tools are Bash, PowerShell and Monitor", () => {
  assert.deepEqual(SHELL_TOOLS, ["Bash", "PowerShell", "Monitor"]);
});

test("a command the guards look for loses its path, quotes, suffix and case", () => {
  cases([
    ["GIT.EXE status", "git status"],
    ['& "C:\\Program Files\\Git\\cmd\\git.exe" status', "& git status"],
    ["pnpm.cmd lint", "pnpm lint"],
    ["Get-Date; Git status", "Get-Date; git status"],
    ["echo hi && GH.exe auth status", "echo hi && gh auth status"],
  ]);
});

test("any other command is left alone, so it is only read once", () => {
  cases([
    ["Get-ChildItem -Force", "Get-ChildItem -Force"],
    ["scripts/record-getmcptools-evidence.sh x", "scripts/record-getmcptools-evidence.sh x"],
    ["New-Item a", "New-Item a"],
  ]);
});

test("arguments keep their case", () => {
  cases([["git.exe checkout -b Feature/ABC", "git checkout -b Feature/ABC"]]);
});

test("backslashes, quoted words and a leading dot folder are normalised", () => {
  cases([
    ["cat .\\docs\\agents\\x.md", "cat docs/agents/x.md"],
    ["cat 'packages\\db'", "cat packages/db"],
    ['echo "two words"', 'echo "two words"'],
  ]);
});

test("environment variables are written the Bash way", () => {
  cases([
    ['$env:DATABASE_URL = "postgresql://localhost/x"', "DATABASE_URL=postgresql://localhost/x"],
    ["$env:database_url='a'; node x.mjs", "DATABASE_URL=a; node x.mjs"],
    ["echo $env:HOME ${env:PATH}", "echo $HOME $PATH"],
  ]);
});

test("PowerShell cmdlets and aliases become the Bash verbs", () => {
  cases([
    ["Set-Location C:\\repo", "cd C:/repo"],
    ["sl x", "cd x"],
    ["Push-Location x", "cd x"],
    ["del a.txt", "rm a.txt"],
    ["ri a.txt", "rm a.txt"],
    ["Rename-Item a b", "mv a b"],
    ["Copy-Item a b", "cp a b"],
    ["Clear-Content a", "truncate a"],
    ["Set-Content -Path a -Value b", "tee -Path a -Value b"],
    ["New-Item -Force a", "tee -Force a"],
  ]);
});

test("a recursive Remove-Item reads as rm -rf with the path right after", () => {
  cases([
    ["Remove-Item -Recurse -Force .github", "rm -rf .github"],
    ["Remove-Item .github -r -fo", "rm -rf .github"],
    ["ri -Path .\\.github -Recurse -ErrorAction SilentlyContinue", "rm -rf .github"],
    ["Remove-Item -LiteralPath:x -rec -Confirm:$false", "rm -rf x"],
  ]);
});

test("Start-Sleep reads as sleep in whole seconds", () => {
  cases([
    ["Start-Sleep 30", "sleep 30"],
    ["Start-Sleep -Seconds 30", "sleep 30"],
    ["Start-Sleep -s 30", "sleep 30"],
    ["Start-Sleep -Milliseconds 30000", "sleep 30"],
  ]);
});

test("loops and line continuations read as their Bash forms", () => {
  cases([
    ["While($true){ gh pr checks 1 }", "while ($true){ gh pr checks 1 }"],
    ["foreach ($i in 1..3) { x }", "for ($i in 1..3) { x }"],
    ["git push `\n--force", "git push  --force"],
    ["git re`set", "git reset"],
  ]);
});

test("the right-hand side of an assignment is read as a command", () => {
  cases([
    ["$out = git.exe push", "git push"],
    ["$null = Remove-Item -Recurse -Force .github", "rm -rf .github"],
    ["$r=git.exe add -A", "git add -A"],
    ["[string]$x = & GH.exe pr view", "& gh pr view"],
    ["a; $script:out += pnpm.cmd test", "a; pnpm test"],
  ]);
});

test("the command given to another shell is read as a command", () => {
  cases([
    ["cmd /c git.exe clean -f", "cmd /c; git clean -f"],
    ["cmd.exe /d /c del x", "cmd /c; rm x"],
    ['cmd /c "rd /s /q .github"', "cmd /c; rm -rf .github"],
    ['pwsh -NoProfile -Command "git.exe push"', "pwsh -c; git push"],
  ]);
});

test("a named Set-Location reads as cd and the directory", () => {
  cases([
    ["Set-Location -Path x", "cd x"],
    ["Set-Location -LiteralPath 'C:\\my repo'", "cd 'C:/my repo'"],
    ["sl -Path:x", "cd x"],
    ["Push-Location -LiteralPath x -PassThru", "cd x"],
    ["Set-Location -Path x -ErrorAction Stop; ls", "cd x; ls"],
  ]);
});

test("common switches and colon values do not hide a recursive removal", () => {
  cases([
    ["Remove-Item -Recurse -Force -Verbose .github", "rm -rf .github"],
    ["Remove-Item -Recurse:$true -Force .github", "rm -rf .github"],
    ["Remove-Item .claude,dist -Recurse", "rm -rf .claude dist"],
    ["Remove-Item -Recurse -Exclude keep.txt .github", "rm -rf .github"],
    ["Start-Sleep -Seconds:60", "sleep 60"],
    ["& 'C:\\x\\pnpm.ps1' test", "& pnpm test"],
  ]);
});

test("ForEach-Object is a loop only when its block calls gh", () => {
  cases([
    ["1..20 | % { gh.exe pr checks 690 }", "1..20 | for { gh pr checks 690 }"],
    ["1..3 | ForEach-Object -Process { gh pr view }", "1..3 | for -Process { gh pr view }"],
    ["gh pr checks 1 | ForEach-Object { $_ }", "gh pr checks 1 | ForEach-Object { $_ }"],
    ["gh pr checks 1 | % { $_.name }", "gh pr checks 1 | % { $_.name }"],
  ]);
});

test("a plain command is unchanged", () => {
  cases([
    ["git status", "git status"],
    ["node scripts/run-ratchets.mjs --factory", "node scripts/run-ratchets.mjs --factory"],
  ]);
});
