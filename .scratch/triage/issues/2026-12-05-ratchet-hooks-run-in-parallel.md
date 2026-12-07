# Ratchet hooks answer a shell command in about a second

Status: triage
Kind: proposal
Origin: harness-v2/00
Serves or contradicts spec: .scratch/harness-v2/spec.md

## Idea

On Windows every shell command waits for the 15 ratchet hooks, which the runner starts one after another. Measured 2026-12-05 through the runner, three runs each: 6.9–7.0 s for a command read once (Bash, and PowerShell without Windows paths), 13.3–13.5 s for a PowerShell command that is read twice because it holds a backslash path or `Set-Location`.

Two ways to cut it, neither of which may weaken a verdict: start the hooks at the same time and deny if any denies, or run the checks in one process instead of one shell per hook.

## Suggested acceptance (optional)

- A harmless command passes the hooks on Windows in a measured time Nicklas approves.
- Every command denied before is still denied, with a reason.
