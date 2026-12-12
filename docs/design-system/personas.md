# Agent specialist personas

How the personas of our agent specialists look, and how to draw a new one. A persona is a name and a face for one specialist, so that a pull request comment or a review verdict shows at a glance who wrote it (harness-v2/57 names the personas, harness-v2/58 gives them their own accounts and avatars).

**Owner**: Nicklas. **Written**: 2026-12-12, from the session that drew the first four. The picture style was chosen by Nicklas in that session.

**Status**: a working guide, not part of the design lock. `docs/design-system.md` locks `mobile`, `web`, `admin` and `email`; personas are outside those surfaces. If this file and `CONTEXT.md` or `docs/design-system.md` disagree, those win. Flag a gap instead of inventing taste.

## The personas

| Persona | Role | Specialist file | Avatar | Backdrop glow |
| --- | --- | --- | --- | --- |
| Max | Engineer | `.agents/specialists/engineer.md` | `.agents/specialists/avatars/engineer-max.png` | green |
| James | Reviewer | `.agents/specialists/reviewer.md` | `.agents/specialists/avatars/reviewer-james.png` | green |
| Lisa | Product | `.agents/specialists/product.md` | `.agents/specialists/avatars/product-lisa.png` | pink |
| Sam | Coordinator | none: a service (ADR-0086, `CONTEXT.md`) | `.agents/specialists/avatars/coordinator-sam.png` | orange |

The team photo is `.agents/specialists/avatars/team.jpg` (16:9, all four).

No other specialist or helper file has a persona today.

## The family: what every persona shares

1. **Style.** Wobbly hand-drawn sci-fi adult cartoon: shaky ink outlines, big white eyes with tiny black dot pupils, slightly gross-funny details.
2. **Agent marker.** A small antenna with a pink ball on top of the head. It is always there and always readable. It tells the reader this is an agent.
3. **Family jersey.** A cyan football jersey with the number 9, visible at the chest, under whatever else the persona wears.
4. **Backdrop.** A glowing swirl portal behind the head, in one colour per persona. Dark edges, bright centre.
5. **Frame.** Head and shoulders, centred, square (1:1), edge to edge with no border. No text except the 9.
6. **Original characters.** Every persona is an original character. None may be pushed towards a known show character or a real person. James, the hazmat chemist, is the closest to a known reference: do not move him closer.
7. **Small size.** The avatar must be recognisable at 24 px. The silhouette and the glow colour carry it, not the face.

## One line per persona

- **Max** (Engineer): huge violet afro (`#6B2FFF`), black sunglasses pushed up on the forehead, coral-orange non-human skin (`#FF8A6B`), big white 1970s collar on the cyan jersey. Dark space backdrop with a green glow.
- **James** (Reviewer): bald, round glasses, thick mustache, yellow hazmat suit, respirator hanging at the neck, the jersey showing at the throat. Green glow.
- **Lisa** (Product): lavender skin, a large hair bun stuffed with pencils, round tortoiseshell glasses, an orange hoodie over the jersey, sticky notes floating around her. Pink glow.
- **Sam** (Coordinator): pale blue-grey skin, square flat-top head, a headset with a microphone, an orange hi-vis vest over the jersey, a whistle on a cord, calm half-lidded eyes. Orange glow.

What each one shows is the role: Max is loud and playful, James is the lab that checks purity, Lisa is the head full of ideas, Sam is the calm dispatcher.

## Sizes and files

- Full-size originals are 2048 px square (the team photo is 2752 × 1536). They are not in the repository.
- The repository holds a 512 px PNG per persona and a 1600 px JPEG for the team photo, so it stays light.
- File name: `<role>-<persona>.png`, lower case, one file per persona. Keep the role first so files sort by specialist.
- Each persona has one picture in use: the happy base. Other expressions (concentrated, celebrating a merge, surprised) were tried for Max and not kept. Make more only when a surface needs them.

## Adding a persona

1. Pick the role and the name, and agree them with Nicklas. A persona exists only for a specialist that writes under its own name.
2. Choose a glow colour. Green is used twice already; do not add a third.
3. Give it one trait that reads at 24 px (a hair shape, a hat, a bright garment), plus the family marks: antenna and jersey with the 9.
4. Draw it from one existing persona as a style reference, so the line quality matches. Keep the shared style words in the prompt:

   > Wobbly hand-drawn sci-fi adult-cartoon style: shaky ink outlines, big white eyes with tiny black dot pupils, slightly gross-funny details, glowing swirl portal background, square 1:1 head-and-shoulders composition, centred. No text except the number 9. Original character, not a copy of any existing character. A small antenna with a pink ball on top of the head (coding-agent marker, clearly visible) and a cyan football-jersey collar with the number 9 at the chest.

   Then one line for the character and one for the glow colour.
5. Check it at 24 px next to the others. If two personas look alike at that size, change the silhouette or the glow.
6. Keep the original outside the repository, add the 512 px copy next to the others, and add a row to the table above.

## How these were made

The model "google/gemini-nano-banana-2.1" through OpenRouter chat completions, with `modalities` set to `["image","text"]` and `image_config` of `1:1` (or `16:9` for the team photo) at 2K. Use the same model so a new persona matches the family; another model changes the line quality. The OpenRouter workspace guardrail has to allow the model. The key is read at run time and is never written to a file, a command line or a log.

## Open

- harness-v2/58 names Max, James and Lisa for their own GitHub and Notion accounts. Sam is not in it yet.
- In the team photo the 9 on Lisa's and James' jerseys is partly hidden by their zips and hoods. It is clear on the single avatars.
