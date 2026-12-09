# One model reviews each round, a blocking finding carries proof, and three rounds end it

Nicklas, 2026-12-09, through the Tech Lead; written down the same day (harness-v2/68). Status: accepted. Supersedes ADR-0085 point 3 where it adds a reviewer to a high-risk pull request. Builds on ADR-0085 point 7 (three rounds). The number 0088 is harness-v2/66's record, so this one is 0089.

Review did not converge. Each round found something new, two models on a high-risk change doubled the chances of that, and an empty or late answer turned the check red without any finding. Nicklas asked that review stop finding new things every round, with at most three rounds before it comes to Nicklas.

## Decision

1. **One model per round.** The high-risk list stays: it makes the prompt strict and the pull request attention. It does not set how many models review.
2. **GLM 5.3 Flash gives the verdict.** DeepSeek V4.1 Flash (`-1017`) is asked only when GLM gave no usable answer, never beside it, under the same rules.
3. **A blocking finding carries proof.** The model returns findings in a fixed block beside its verdict line. The script lets one block only when it names a file in the diff, a line on the added or removed side, that line's text, and a reproduction: input or command, expected, actual. Otherwise it is a comment, listed with the reason. The block decides, not the verdict line: `CHANGES` without a standing finding is green, `APPROVE` with one is red.
4. **No answer is not a finding.** An empty, cut off, unparsable or failed answer (timeout, network, any non-2xx) is retried, three calls per model. With no usable answer from either, the check is `action_required` with the reason of every call: nothing judged, no round, and the merge queue refuses it. It is never `neutral` or `skipped`, which a required check accepts.
5. **Later rounds are narrow.** Round 1 reads the whole diff. Later rounds block only on lines of the pull request's own diff that changed since the previous verdict, or on an earlier blocking finding the model says is not fixed. The model must answer for every earlier finding. If the previous head is no longer in the branch history, the whole diff is read again and the count stays.
6. **At most three rounds.** A round is a verdict from a usable answer. After a third round with an open finding no model is called, the check stays not green, and the ticket goes to `needs-decision`. Only Nicklas's `merge <n>` takes it further.

**Round memory** is the first line of the check runs the script itself wrote, accepted only from the GitHub Actions app. A pull request's description and comments are never read for it.

**The proof check runs nothing.** The job holds the OpenRouter key, so it reads the diff through the API and never runs the pull request's code or a command a model wrote.

**With a decided item** (harness-v2/66, ADR-0088): a point Nicklas decided does not block, and a finding that contests the decision is a comment. A hole in how it is implemented blocks like any other finding, with proof. Adding a decided item makes the pull request attention; it adds no reviewer.

## Consequences

- A real defect that cannot be tied to a changed line with a reproduction no longer blocks: a missing test, a binary file, or something first noticed in unchanged code after round 1. That is the price of a review that ends. The comments are listed in the check, so they can still be read.
- The proof check cannot tell a true reproduction from a made-up one on a real line. The narrow rounds and the limit of three bound what that can cost.
- A push that leaves a green pull request's own diff as it was, such as a merge of `development`, repeats the verdict without a model call and without a round.
- A fourth round exists only after a green third one, when the pull request changes again. Its first blocking finding ends the review.
- More than three rounds stays an attention trigger (ADR-0085 point 5).
- The gate runs from the base branch, so the pull request that introduces these rules is judged by the old ones.

## Considered options

- *Two models on high risk, as before:* two independent finders, and no way to say when the review is done.
- *Let the verdict line decide:* an unproven `CHANGES` would block again, which is what did not converge.
- *Run the model's reproduction to prove it:* the job holds a secret and would run text a model wrote about a diff an attacker may have written.
- *Count a run without an answer as a round, or as a fail:* an outage would use up the three rounds without anyone having reviewed anything.
- *Keep the round state in a pull request comment:* an agent can write and edit comments; it cannot write a check run as the Actions app.
