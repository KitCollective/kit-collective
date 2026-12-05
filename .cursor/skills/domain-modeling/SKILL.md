---
name: domain-modeling
description: Use when a term is challenged or resolved, or a hard-to-reverse decision is made, during grilling or design. Not for only reading the glossary; any skill does that.
---
Kind: Procedure
Starts: model
Reads: CONTEXT.md, docs/adr/, the private `product/decisions/`
You own: the glossary and the decision records, written the moment they settle.

## Steps

1. **Challenge.** When a word fights `CONTEXT.md`, say so at once: "The glossary says X; you seem to mean Y. Which?" Done when Nicklas picks one.
2. **Sharpen.** Propose one canonical term for a vague or overloaded word. Test it with a concrete edge-case scenario. Check the code when Nicklas states how something works. Done when the term survives the scenario.
3. **Write the term.** Add it to `CONTEXT.md` **Language** right away, in [CONTEXT-FORMAT.md](CONTEXT-FORMAT.md), when this session works on a branch that may change it. Otherwise write the exact new or changed entry under **Glossary changes** in the brief; the first ticket carries it. Glossary only: no spec prose, no implementation. Done when the entry is in the file or the brief.
4. **Offer a record** only when all three hold: hard to reverse, surprising without context, a real trade-off. Write it after a yes. Done when written, or skipped because one test failed.

## Where a record goes

| Decision about | Goes to |
| --- | --- |
| Product, money, data, privacy, business, legal | `product/decisions/<yyyy-mm-dd>-<slug>.md` in `kit-collective-private` |
| Code, architecture and process | `docs/adr/`, named as `docs/adr/README.md` says, format in [ADR-FORMAT.md](ADR-FORMAT.md) |

A private decision that creates a rule puts only the rule in public: in the glossary, the design system or a check.

## Done when

- pass: every resolved term and accepted record is written.
- blocked: Nicklas has not chosen between two meanings.

## Needs a yes

Every new record. Enforced by nothing yet; this skill asks.

## Reply

One line per term written and per record written or skipped, with its path.

## Tests

Should start: a term used two ways in one session; "vi har besluttet at …". Should not start: "hvad betyder X?", a typo fix in the glossary.
Good run: the term is in the file before the next question. Bad run: terms batched at the end.
