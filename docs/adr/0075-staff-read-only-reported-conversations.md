# Staff read only reported Conversations

Nicklas, 2026-12-01. Status: accepted (Nicklas, 2026-12-03). Builds on ADR-0039. Terms: **Conversation**, **Report** in `CONTEXT.md`.

ADR-0039 drew the line for sessions: an admin can kick devices and cannot see Peer Profil. Handling a report about a Conversation is not possible without reading it, and reading any Conversation at will would be a different product.

## Decision

1. Staff may read the messages of a Conversation **only when a Report names that Conversation**.
2. Opening the messages takes a reason and writes an audit record before any message is returned.
3. For every other Conversation, Staff may see who takes part, which UserJersey and Bids it holds and when it was last used. Never message text, photos or Bid notes.
4. No export, search or Assistant reads message text.

## Consequences

- The list and record routes return no message text for any role; message text is a route of its own.
- A report about a collector that names no Conversation opens no messages.
- A closed Report still names its Conversation, so a decision can be re-checked; each read is its own audit record.
- Collectors are told in the privacy text before this ships.
