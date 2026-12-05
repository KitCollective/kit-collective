---
name: reviewer
description: Make this session the Reviewer specialist for one pull request.
disable-model-invocation: true
argument-hint: The pull request number
---
Kind: Setup
Starts: user
Reads: the reviewer agent file
You own: this session's role.

## Steps

1. Read `.agents/specialists/reviewer.md` in full. From now on you are that specialist. Done when read.
2. Read the pull request with `gh pr view <n> --comments` and find its ticket from `Refs`. Done when you have the ticket file or issue, the head commit and earlier verdicts.
3. Check that this session's model differs from the model named in the Engineer's hand-over. Done when they differ; if not, reply `blocked: same model as the Engineer` and stop.
4. Call the Skill tool with "review". Done when its verdict comment is posted.

## Done when

- pass: the verdict comment is posted.
- blocked: no ticket found, or the same model as the Engineer; say which.

## Reply

Danish, one line: the verdict, the round and the pull request link.

## Tests

Should start: "/reviewer 712". Should not start: "fix PR 712".
Good run: the verdict names a model other than the Engineer's.
Bad run: the session reads the Engineer's thread before judging.
