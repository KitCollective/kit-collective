# The reviewer reads what Nicklas decided, and only Nicklas's own words count

Nicklas, 2026-12-09; written down the same day (harness-v2/66). Status: accepted. Adds one attention trigger to ADR-0085 point 5 and one condition to the merge queue. Supersedes nothing.

ADR-0087 replaces ADR-0085 point 5 when the milestone 2 gate change merges, and its list does not name this case. The trigger here stands beside that list, and that change must keep it: a pull request that adds or changes a decided item is attention by itself (harness-v2/66).

The non-Claude reviewer is stateless: it sees the diff and the pull request description. On pull request 737 one reviewer asked in round 4 that unknown files wait for Nicklas, although Nicklas had decided that the path list is the rule. A reviewer that cannot know a decision exists can reopen it every round.

## Decision

1. **A fixed section.** A pull request description or an ADR may hold `## Decided by Nicklas`. Each item is the decision in one sentence, a verbatim quote, a time and a link. The format and the rule are in `WORKFLOW.md`.
2. **A decided item does not block.** A finding that contests it is a comment, as ADR-0089 says. A finding blocks only on a concrete security flaw in how the decision is implemented, such as a bypass, a missing check or a leak, and then with the proof ADR-0089 asks of every finding.
3. **Checked before the model, deterministically.** An item counts with a link to a conversation comment on this repository that Nicklas wrote (account id, not through an app, never edited, the whole comment equal to the quote, at least four words), or to an ADR that records the same decision and quote **on the base branch** with such a comment as its own link. An item that fails a check is left out of the prompt and named in the verdict. A link of a kind nobody can check from CI (a project chat message, a T3 thread, another page) cannot make a decision: the item is sent along under **NOT VERIFIED**, as the author's claim, and it changes nothing about what blocks. Only the quote, time and link stand in the block the script vouches for; the author's one-sentence summary goes with the untrusted description.
4. **No widening by editing.** The review records in its round state what it read and which items counted or were only claims. The review itself repeats a verdict only when those are unchanged; a changed section is judged again, as a new round. The queue checks again and refuses a verdict when the section or a quoted comment has changed since, and a pull request that adds or changes a decided item waits for Nicklas's `merge <n>`, written as a comment on that pull request after the passing review. An item added to the section makes the pull request attention; it adds no reviewer.
5. **Fails closed.** A section that cannot be parsed applies nothing. A file in `docs/adr/` whose name holds anything but letters, digits, `-` and `_` is not read at all, and the pull request waits: the name goes into an API URL, where another character can make it read another file.

## Consequences

- To bind the reviewer to something Nicklas said in chat, Nicklas writes it once as a comment. That is the price of a check a machine can do.
- For these pull requests the merge word has to be a GitHub comment, not only a chat message to the enqueue thread: it is the one place the queue can read it.
- The proof is only as strong as the account. Agents on the T3 machines act under Nicklas's own GitHub login, so a comment from that account does not show that Nicklas typed it. What fails closed today: the quote must be the whole comment, and a pull request that adds or changes an item cannot merge without `merge <n>`. What does not: an agent can write the bare quote and the `merge <n>` under that login, and the script cannot tell. Closing it needs agents with their own identity (harness-v2/44); the check then accepts Nicklas's account id only, which is one constant. See `docs/agents/server-side-enforcement.md`.
- The queue now takes the latest verdict on a head, so a later failed review is no longer outvoted by an earlier success.

## Considered options

- *Trust the section as written:* the author of the pull request is an agent, so it would write its own exemption.
- *Accept a quote found anywhere in the comment:* "behold listen" can be cut out of a sentence that says the opposite.
- *Accept an ADR file at the pull request's head:* the author could write the ADR and cite it in the same change.
- *Accept any merged ADR record:* agents write ADRs, so a chat quote nobody can check would become proof one merge later.
- *Tell the reviewer about the decision in the description only:* the description is untrusted data to the prompt, and should stay so.
- *Re-run the review on every description edit:* a skipped job of the same name appears on each event, and every edit would cost two model calls. A push does it when the section changes.
