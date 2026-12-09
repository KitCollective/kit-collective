# Tickets are private GitHub Issues, reached through one script

Nicklas, 2026-12-05 ("GitHub Issues, private"); written down in repository-boundary/04. Status: accepted. Supersedes ADR-0079.

ADR-0079 put tickets in the repository as files. The repository stays public, and a ticket holds more than the code needs: risks, needs, names of people and systems. ADR-0081 already made `kit-collective-private` the home of planning. Its Issues and one Project are now where a ticket lives.

## Decision

1. **A ticket is a GitHub Issue in `kit-collective-private`.** Its blockers are the native issue dependencies, its milestone is `<effort> · M<n> <name>`, and its status is the Status field of one private organization Project: `Draft`, `Ready`, `In progress`, `In review`, `To merge`, `Done`, `Needs decision`. `Done` closes the issue, so a closed blocker is a merged blocker.
2. **One script reaches them:** `node scripts/tracker.mjs` with `list` (Ready tickets whose blockers are closed), `read <issue>`, `status <issue> <status>` and `note <issue>`. Agents do not call the Issues or Project API any other way. The repository and Project number come from `factory.config.json` (`private.repo`, `tracker.githubProject`).
3. **A public pull request carries the reference and technical facts only:** `Refs KitCollective/kit-collective-private#<n>`. Nothing from the ticket body is copied into it.
4. **Specs, research and business or legal decision records stay files** in `kit-collective-private` (ADR-0081). Technical decision records stay here.
5. **Tickets that repository-boundary/13 has not converted stay files** (`tracker/<effort>/issues/` in the private repository, `.scratch/<effort>/issues/` for older efforts), with the file statuses and `scripts/ticket-startable.mjs`. Until a ticket is converted nothing about it changes. When 13 is done, the file layout in `docs/agents/issue-tracker.md` is removed.
6. **"Only Nicklas moves Draft to Ready" is a rule, not a lock.** GitHub has no permission per status change, and every agent call is recorded as Nicklas (private decision record 2026-12-05, "Only Nicklas moves Draft to Ready"). The script does not check it. The start check can read who moved a ticket to Ready once the agents act as their own identity (harness-v2/44).

## What this supersedes

All of ADR-0079: point 1 (the tracker is the repository), point 2 (status is a line in the ticket) and point 5 (leftovers are files under `.scratch/triage/`), each from the day its ticket is converted; point 6 (evidence and findings live on the pull request) is unchanged in effect. Points 3 and 4 were already changed in part by ADR-0086 and ADR-0084, and those stand. The Linear parts of the older records that ADR-0079 listed stay retired; Linear is not brought back.

## Consequences

- Each ticket changes home once, in repository-boundary/13. Before that, both layouts exist side by side, and the docs say which ticket is which.
- Ticket text is private. A signed-out reader of a public pull request sees the reference as a link that does not open (see the private decision record, "How a reference looks to a signed-out reader").
- A signed-out reader of a public pull request sees `KitCollective/kit-collective-private#<n>` as plain text: no link, no title, no hover card, and the issue page and the API answer 404 (checked on pull request 747).
- The agents' GitHub App reaches the Project with the permissions Organization Projects and Issues, each read and write, on its installation. No personal token is needed.
- `list`, `read`, `status` and `note` are tested with GitHub replaced (`scripts/tests/tracker.test.mjs`), and were run against the real Issues and Project in the rehearsal of repository-boundary/04.

## Considered options

- **Keep tickets as files in the public repository (ADR-0079).** Rejected: the files are public.
- **Tickets as files in `kit-collective-private`.** Rejected: blockers, milestones and the board would be kept by hand, and every ticket read needs the folder fetched.
- **Issues in the public repository.** Rejected: public.
