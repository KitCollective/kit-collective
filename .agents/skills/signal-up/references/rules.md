# Rules

1. Do not code it in this PR.
2. Create one new file in `.scratch/triage/issues/`, named `YYYY-MM-DD-slug.md`, with `Status: triage`, `Kind: signal-up` and `Origin: <effort>/NN` (or the pull request). Body: why it is out of scope, the finding, optional suggested acceptance. Shape: `docs/agents/signal-up.md`.
3. Triage is Nicklas's: an agent leaves the file at status `Triage`, the line `Status: triage`. Shaping it, approving it, filing it into an effort's `issues/` folder and building it are not part of this run. Do not edit tickets you did not create.
4. Cap `agent.signalUpCapPerRun` (default 3). Further findings go in the pull request description only.
5. Link the file under the current ticket's `## Notes` and commit it with the pull request. The path must be inside the ticket's `write-scope:` (`.scratch/triage/**`); when it is not, add it to the line on the ticket and in the PR description and say so under Notes.

A feature or optimisation is a proposal, not a signal-up: `docs/agents/qualified-proposals.md`, at most one per run.

May still fix blockers of *this* ticket's acceptance, and red CI / review on *this* PR.
