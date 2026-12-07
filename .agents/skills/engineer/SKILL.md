---
name: engineer
description: Make this session the Engineer specialist for one ready ticket.
disable-model-invocation: true
argument-hint: The ticket file path, or a fix round's pull request number
---
Kind: Setup
Starts: user
Reads: the engineer agent file, the ticket and its spec
You own: this session's role.

## Steps

1. Read `.agents/specialists/engineer.md` in full. From now on you are that specialist. Done when read.
2. Run `node scripts/ticket-startable.mjs <ticket file>`. For a fix round, find the ticket from the pull request's `Refs` and add `--fix`. Done when it exits 0. Otherwise reply with its output, change nothing, and stop.
3. Read the ticket including Notes, then its spec. Done when you can say the goal in one line.
4. Work in a worktree on a branch from `origin/development`, unless this is a fix round on the pull request's branch. Done when `git status` there is clean.
5. Set the ticket to `in-progress` where its file lives: on this branch for a ticket under `.scratch/`, committed and pushed in `kit-collective-private` for one under `product/`. A fix round leaves it `built`. Done when committed.
6. Go through the phases in the agent file from Plan. Done when the pull request is open and the ticket is `built`. A ticket that changes nothing in this repository (private files, GitHub settings) has no pull request: commit where it lives and list the proof per criterion instead.

## Done when

- pass: pull request open with evidence, ticket `built`.
- blocked: the start check failed, or a stop in the agent file was reached; say which.

## Needs a yes

Only the stops in the agent file. Enforced by the start check and CI; the rest by nothing yet.

## Reply

Danish. The pull request link, one line per criterion (met, with its test), and what was not proven. As the subagent of an issue-root thread, the root gets one short result: `built` with the pull request link, or `blocked` and why (`docs/agents/issue-root-threads.md`).

## Tests

Should start: "/engineer product/specs/open-many-for-bids/issues/01-one-step-for-opened-jerseys.md". Should not start: "skriv opgaverne", "review PR 712".
Good run: a `draft` ticket stops at step 2 with nothing changed.
Bad run: code written before the start check passes.
