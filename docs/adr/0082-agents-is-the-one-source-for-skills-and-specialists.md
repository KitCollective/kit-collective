# `.agents/` is the one source for skills and specialists; each harness reaches it through a link

Skills live in `.agents/skills/` and specialists in `.agents/specialists/`. Harnesses that do not read `.agents/` themselves reach it through relative symbolic links committed as links: `.claude/skills` and `.claude/agents` for Claude Code, `.grok/skills` for Grok CLI. Codex and Cursor read `.agents/skills` directly. Specialist files keep Claude Code's frontmatter; other harnesses ignore the fields they do not use. Cursor is retired as a place to write in: `.cursor/skills` and `.cursor/agents` are gone. Hooks and rules are read per harness and stay where each harness reads them.

This supersedes the line in `.scratch/harness-v2/spec.md` that made `.claude/` the source for skills and specialists (harness-v2/03).

## Considered options

- **`.claude/` as the source, other harnesses linked to it.** Rejected: it ties the shared files to one vendor's folder, while `.agents/skills` is read by several harnesses without a link.
- **Generated copies per harness, with a CI check for drift.** Rejected by Nicklas: two copies of every file, and a build step before any harness sees an edit.
- **Stay in `.cursor/`.** Rejected: Cursor is no longer where the work is written.

## Consequences

- A Windows checkout needs Developer Mode and `git config core.symlinks true`; without them the links arrive as small text files and the skills disappear. The session-start hook (`.claude/hooks/agent-links.mjs`) says so in one line and does not block.
- `AGENTS.md` no longer says "Do not recreate `.agents/`".
- The CI suites that watched `.cursor/**` also watch `.agents/**`, and the format and lint settings skip `.agents/` as they skipped `.cursor/`.
- A test fails when a living file names `.cursor/skills` or `.cursor/agents`.
