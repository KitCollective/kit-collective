# The destructive-git guard denies a pgrep pattern that names a shell

Status: triage
Kind: signal-up
Origin: harness-v2/48 (found while measuring CPU load on t3-kc, 2026-12-08)

## Why out of scope

Found during a read-only investigation of server load. No ticket was being built.

## Finding

A read-only command was denied with `BLOCKED: destructive git`, although it runs no git command. Reduced against `.claude/hooks/block-dangerous-git.sh` from `origin/development` (`c83e5bbe`):

| Command | Verdict |
| --- | --- |
| `pgrep 'vitest\|bash'` | deny |
| `pgrep 'node\|bash'` | deny |
| `pgrep 'node\|vitest'` | allow |
| `pgrep 'bash'` | allow |
| `grep 'node\|bash'` | allow |
| `echo 'node\|bash'` | allow |

The table escapes `|` for Markdown; the commands hold a plain `|`.

Inferred, not read in the code: outside commands such as `grep` and `echo`, the reader treats a quoted word with a `|` as a command line, and sees a pipe into a shell.

Three more read-only commands were refused the same day on t3-kc (hooks at `9f49da72`), not reduced and not rechecked against `c83e5bbe`: two `grep -o` searches with `\|` alternation in minified T3 files, and one `node -e` script reading the same files. The shortest:

```
grep -o '.\{150\}\(is overloaded\|overloaded\|CPU is busy\|Agents are slow\|running slow\).\{150\}' /home/t3/.t3/runtime/versions/0.1.14/client/assets/main-BrVAFskQ.js | head -10
```

## Suggested acceptance (optional)

- `pgrep 'node|bash'` is allowed.
- The `grep` command above is allowed.
- Every command the guard denies today for a real git risk is still denied.
