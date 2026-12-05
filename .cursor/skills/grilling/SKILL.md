---
name: grilling
description: Use when an idea, plan or open decision must be played back, challenged and decided with Nicklas before anything is specified. Not for writing the spec; use to-spec.
---
Kind: Procedure
Starts: model
Reads: CONTEXT.md, docs/design-system.md, the private `product/` area (ideas, decisions, specs)
You own: a shared understanding of one idea, with every decision of Nicklas's answered.

## Steps

1. **Play back.** Restate goal, problem and who has it, in Nicklas's language. Split separate ideas, keep one and park the rest. Name words that may be misheard. When the text fits two or three different problems, list them with the sign that tells them apart. Write nothing. Done when Nicklas confirms the playback.
2. **Ground.** Send one fresh subagent for the facts: code, glossary, design rules, open specs and tickets (GitHub Issues and Project in `kit-collective-private`), parked and rejected ideas. It quotes every `_Avoid_` line in `CONTEXT.md` for each term the idea touches. Facts are your job; never ask Nicklas for one you can look up. Ask nothing until it reports. Done when you can say what exists and where you looked for what does not.
3. **Object.** Read [objections.yaml](objections.yaml). Raise at most four objections, strongest first, each tagged measured, inferred or guess. A round with nothing real is fine. End with exactly one verdict from the file. Done when Nicklas has accepted or rejected each objection and the verdict.
4. **Decide.** Map the design tree. The **frontier** is every decision whose prerequisites are settled. Ask the frontier in rounds, as below. Sort each decision by the kinds in [objections.yaml](objections.yaml). Done when the frontier is empty.
5. **Confirm.** Summarise what is decided, by whom, and what is parked. Done when Nicklas says it is a shared understanding.

## Rounds

Ask objections and decisions with the AskUserQuestion tool, at most four questions per call. Each question stands on its own: name what it is about. The recommended option comes first, labelled "(Anbefalet)", and its description gives the best reason against it. Use `preview` to compare visual or textual variants side by side. The free-text "Other" stays open for answers outside the options.

Send context Nicklas must read first (facts found, the playback) as text before the call.

Without that tool, write the round as text:

```text
❓ **Q1** - **<title>**: <question, with choices if any>
➡️ <recommended answer>. Against it: <best reason against>.
```

Word each question so "yes" accepts the recommendation. A question that depends on another open question waits for a later round. When "follow your recommendations" covers a one-way door, state that consequence once and ask for that one alone.

## Done when

- pass: step 5 confirmed.
- blocked: a decision needs someone other than Nicklas; name who.
- not verified: the grounding subagent could not read a source; name it.

## Needs a yes

Every product, copy, design, money, data and privacy decision. Enforced by nothing yet; this skill asks.

## Reply

The playback, then each round. At the end: decisions (Nicklas's / the agent's), objections with answers, verdict, parked ideas.

## Hard rules

- An answered objection stays answered unless a new fact changes it; name the fact.
- A fork that running something can settle goes to `prototype` instead of a question.

## Tests

Should start: "jeg har en idé til …", "skal vi bygge X?". Should not start: "skriv spec'en", "fix denne bug".
Good run: playback first, objections before design questions, at most five per round.
Bad run: a design question before the playback is confirmed.
