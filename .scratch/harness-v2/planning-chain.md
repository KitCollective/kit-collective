# Planning chain

Status: draft. Part of [spec.md](spec.md). Covers `grill`, `to-spec` and `to-tickets`.

Purpose: turn loose, often dictated thoughts into a well-defined product change, object before it is specified, and break it into tickets that can run unattended.

## What fails today

From reading the skills, Matt Pocock's current versions and a small sample of earlier planning sessions (two, read 2026-12-05):

| Gap | Seen as |
| --- | --- |
| No playback | Questions start before the idea is restated; mixed threads stay mixed |
| No objection round | `grill-with-docs` challenges terms and edge cases, never whether to build |
| One kind of question | Product and technical choices arrive alike and get accepted in one sweep |
| Early finish | A session recorded decisions before its first question round and ended after one |
| Late scope | A new requirement arrived with `to-tickets` and was added to an approved spec |
| Unread approval | A list of 32 tickets was approved within half a minute |
| Late surprise | That many tickets would stop for approval showed only after they were created, although the run was meant to be unattended |

## Skill split

| Skill | Invoked by | Owns |
| --- | --- | --- |
| `grill` | user | Chooses Kickoff or Feature, runs the two below |
| `grilling` | model | The interview. Also used by `to-design` and triage |
| `domain-modeling` | model | Glossary terms and sparse ADRs |

## Grill

### 1. Play back

Restate goal, problem and who has it. Split separate ideas; grill one at a time and park the rest. Name words that may have been misheard. When the text could mean two or three different problems, list them with the sign that tells them apart.

Done when Nicklas confirms. Nothing is written yet.

### 2. Ground

Facts are the agent's job, gathered by a fresh sub-agent: code, glossary, ADRs, design rules, open specs and tickets, parked and rejected ideas.

### 3. Object

Required, and before any design question. At most five objections, strongest first. A line with nothing real is left out.

| Angle | Question |
| --- | --- |
| Problem | What shows it is real? Label measured, inferred or guess |
| Smaller | What is the smallest version with the same value? What gets cut? |
| Conflict | Which term, ADR, design rule, screen or milestone does it fight? |
| Cost | Surfaces touched, one-way doors, running cost, privacy and moderation load |
| Missing | What would an expert in this do that was not asked for? |

End with one verdict: **build**, **build smaller**, **prototype first**, **park** or **don't build**. Agreement is not the default.

Nicklas answers each objection: accept or reject. The answer is recorded and the objection is not raised again unless a new fact changes it. A parked or rejected idea is written to `.scratch/rejected/<slug>.md` (an issue closed as not planned once the tracker moves).

### 4. Decide

Work the design tree in rounds. The frontier is every decision whose prerequisites are settled.

| Kind | Handling |
| --- | --- |
| Nicklas's: product behaviour, copy, design, money, data, privacy, anything not reversible | Asked. At most five per round. Each has a recommendation, the best reason against it, and wording where yes accepts |
| The agent's: reversible technical choices | Listed with one line of reason; Nicklas may override |
| A fact | Looked up |
| Settled by running something | `prototype`. A new screen or interaction gets two or three variants |
| Held by someone else | A questionnaire, or `research` |

When a blanket "follow your recommendation" covers a one-way door, state that consequence once and ask for that one.

### 5. Brief

`.scratch/<effort>/brief.md`:

```markdown
Problem · Who · Outcome and how we will know
In · Out
Decisions: Nicklas's / the agent's
Objections and answers
Not yet specifiable
Parked
```

Glossary terms are written as they resolve. An ADR is offered, and written after a yes.

Done when no decision of Nicklas's is open and Nicklas confirms the brief. The brief carries the session, so `to-spec` can start in a fresh context.

## to-spec

You own: a faithful spec of the brief.

1. Synthesize. No interview, except confirming the test seams.
2. A decision the brief does not hold is not invented: go back to `grilling` for that branch.
3. Sections: Problem, Solution, Success signal, User stories, Implementation decisions, Testing decisions and seams, Risks and one-way doors, Out of scope, Milestones with a demo line each.
4. User stories: numbered, only those that change behaviour. This replaces "extremely extensive".
5. Detail the next milestone. Later ones stay outlines.
6. **Cold read:** a fresh sub-agent reads only the spec and glossary and lists what it would have to guess. Fix each guess or ask.

Reply: the spec path, what changed after the cold read, and open items.

## to-tickets

You own: tickets a Developer can start without asking.

1. Ticket the next milestone only.
2. No new scope. A new requirement goes to `grilling`, then into the spec, then into tickets.
3. Vertical slices, prefactoring first, expand–contract for wide refactors.
4. Each ticket: what to build; acceptance criteria, each with how it is proven; seams; write-scope; blocked by; risk; **needs you** (manual steps and approvals).
5. **Cold read:** a fresh sub-agent takes one ticket and the spec and names the first question it would ask. Fix it.
6. Quiz, at most eight tickets at a time: title, what it delivers, blocked by, risk, needs you. Open with one line: how many will stop for Nicklas, and why.
7. Publish as `Draft`. Only Nicklas's approval makes a ticket `Ready`.

## During the build

A question the ticket cannot answer sets `Needs decision`. `grilling` handles that branch alone. The spec stays as written; the answer is recorded on the ticket.

## Proof that the new grill is better

Run the current and the new grill on the same two past ideas, in clean contexts that do not know they are compared. Count: objections that changed the outcome, questions that could have been looked up, and ticket statements with no source in the brief. Nicklas reads both.

## Sources

Matt Pocock: `grilling` (rounds, frontier, yes-accepts wording, facts by sub-agent), `domain-modeling`, `to-questionnaire`, `triage` (remembered rejections), `wayfinder` (do not ticket what is not yet visible). pstack: `in-your-own-words`, `reframe`, `sharpen`, `prototype`, `principle-exhaust-the-design-space`. The objection round, the two kinds of decision, the cold reads and the quiz limits are new here.
