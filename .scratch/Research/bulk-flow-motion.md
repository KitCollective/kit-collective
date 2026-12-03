# Bulk flow motion: research (Track A, step 1)

Date: 2026-12-03. Question: how should the flow from "pick photos" to "finished collection" move, so it reads as one story instead of phases that each restart their own animation?

What we see today (Nicklas on device, and the simulator recordings): the upload animation starts a cycle, gets cut off when "Gør fotos klar" starts, then cut again when grouping and identity start. Each phase is a new scene. The background may be fast, but nothing builds from one step to the next.

## What the reference apps do (Mobbin, iOS)

**Uber: booking a ride** (benchmark, shortest path to the outcome)
- One stage the whole time: the map stays, and a bottom sheet changes its content. The sheet title names the step ("Gathering options" → "Confirming your ride" → "Pickup in 1 min"). There is no new screen per phase.
- While it waits, the sheet shows skeleton rows shaped like the coming result (car icon, two lines, price), plus a thin progress line under the title.
- Back is a round arrow at the top left on the stage. No close cross over the title.
- https://mobbin.com/flows/c54d8dfb-8f67-4e82-afb6-7943d8886c5b

**Duolingo: completing a lesson**
- One progress bar spans the whole lesson and never resets between exercises. The close cross sits only at the top left of that bar.
- Small feedback after each item (a short banner and the "Continue" button in the same place every time). The big celebration comes once, at the end, with the result as stats (XP, time, accuracy) and one button.
- Anticipation is built in: milestones were designed to give learners something to look forward to, and the character escalates on big days (https://blog.duolingo.com/streak-milestone-design-animation).
- https://mobbin.com/flows/c199f9a9-7a91-4795-8ba5-5a3c24847009

**Vivino, Google Lens, AllTrails plant scan, Lovi** (photo in, identification out)
- The user's own photo is the hero all the way through. Scanning happens on the photo (Lens draws brackets on it), and the result slides up as a sheet over that same photo.
- Results pile up in a "Recent scans" list in the same card shape as the single result.
- https://mobbin.com/flows/c048971d-36a2-4967-929d-8ea9d0593d07, https://mobbin.com/flows/bc240849-11c8-4457-a44f-7bf136243673

**Tinder: adding photos**
- One counter ring (0/6 → 6/6) with a line of text that changes with progress ("Crushed it"). The count is the story.
- https://mobbin.com/flows/d76187f1-d57c-4571-aa16-c64cf9c76e13

## Principles from primary sources

Phases and hand-offs
- **Let a loop finish before the next state starts.** Rive's "Exit Time" at 100% plays the current state to the end before the transition (https://rive.app/docs/editor/state-machine/transitions). Android's ContentLoadingProgressBar has a show delay and a minimum show time to avoid flashes (https://developer.android.com/reference/androidx/core/widget/ContentLoadingProgressBar). The page gives no values; the often-quoted 500 ms is unverified.
- **Carry shared elements across steps, but only the important ones**, without crossing paths, and reserve space for content that arrives late (https://m1.material.io/motion/choreography.html). The container transform is Material's pattern: 300 ms in, 250 ms out (https://github.com/material-components/material-components-android/blob/master/docs/theming/Motion.md).
- **Show where things come from and go, and keep motion interruptible** (https://rauno.me/craft/interaction-design). Never make people wait for an animation before they can act (https://developer.apple.com/design/human-interface-guidelines/motion).

Durations
- UI motion takes 100–500 ms. Screen changes take 200–300 ms, and anything over 500 ms feels like a drag. Entering motion is a bit longer than exiting, with ease-out by default (https://www.nngroup.com/articles/animation-duration/).
- Material 3 easing curves: standard `(0.2,0,0,1)` and emphasized decelerate `(0.05,0.7,0.1,1)`. The long range (700–1000 ms) is only for rare, large moments.
- List insertions start no more than 20 ms apart, in one direction, without waiting for the previous one to finish (Material 1 choreography).
- Repeated motion should be shorter and subtler the more often it is seen (NN/g, Emil Kowalski https://emilkowal.ski/ui/great-animations).

Waiting honestly
- Response-time limits (https://www.nngroup.com/articles/response-times-3-important-limits/):
  - At 0.1 s the response feels instant.
  - From 1 s it needs an indicator.
  - From 10 s it needs percent-done, an estimate and a way out.
- Progress indicators (https://www.nngroup.com/articles/progress-indicators/):
  - From 2 to 10 s, use a looping indicator.
  - From 10 s, use determinate progress, earlier for a series of items ("3 of 50").
- Apple: switch from indeterminate to determinate as soon as the total is known, and keep the pace even. Hitting 90% fast and then stalling "can even feel deceptive" (https://developer.apple.com/design/human-interface-guidelines/progress-indicators).
- **Labor illusion:** people can value a result more when they see the work being done (Buell & Norton 2011, https://ideas.repec.org/a/inm/ormnsc/v57y2011i9p1564-1579.html). Only the abstract was read. Applied to us, the user should see their own photos being sorted and their own jerseys being named, not a generic loader.

Reduce Motion
- Apple: replace movement, scaling and depth with fades, and never let motion alone carry information. Add a haptic for the payoff (https://developer.apple.com/design/human-interface-guidelines/accessibility).
- Reanimated's default (`ReduceMotion.System`) jumps animations to their end and does not start infinite repeats, so without a designed alternative the flow becomes hard cuts (https://docs.swmansion.com/react-native-reanimated/docs/guides/accessibility/).

Not verified: concrete numbers for a "celebration" duration, Duolingo's own words on restraint (only a LinkedIn post), and Disney's 12 principles applied to UI.

## What this means for us: one stage, five beats

The flow becomes **one screen with one stage** (the user's photos) and **one title line that changes**, the way Uber changes its sheet. The photos the user picked are the shared element from start to finish. There is no new route and no restart between phases. Each beat ends at a cycle boundary before the next begins.

| Beat | What the user sees | Driven by | Progress shown |
| --- | --- | --- | --- |
| 1. Picked | The chosen photos fly from the picker into one loose pile on the stage. | Tap "Sortér" | "24 fotos" |
| 2. Getting ready | The pile breathes. Each photo gets a subtle tick as it is prepared. | Prepare step | "Gør fotos klar · 9 af 24", determinate |
| 3. Sorting | Photos slide from the pile into small stacks, one stack per jersey. | Grouping result | "Finder dine trøjer · 7 fundet" |
| 4. Naming | Each stack turns into a row card as Vision answers: three at a time, each inserted where its answer lands. | Identity results | "Læser 4 af 7", even pace |
| 5. Payoff | Once, at the end: the finished rows settle into the collection, with a short count and one button. | All read | "7 trøjer klar" |

Rules for the build (drawn from the list above):
1. State drives the beats, not timers. A new phase only queues the next beat, and the running loop finishes its cycle first.
2. A beat that is over in under 1 s is skipped. One that is shown stays for at least one full loop.
3. Each hand-off takes 225–300 ms with ease-out, exits are about 20% shorter, and nothing is over 500 ms except the payoff.
4. Rows are inserted as answers land, top to bottom, with no batching.
5. Progress is determinate as soon as the total is known, with text and a counter beside every loop.
6. Over 10 s there is an estimate and a way out: "Fortsæt i baggrunden".
7. Only one big moment, and it is quieter on later imports.
8. Every finished row can be tapped at once, even while the choreography runs.
9. Reduce Motion gets its own designed version: cross-fades, counters and a haptic at the payoff.
10. The single-photo flow is the same stage with one photo, which skips beat 3.

## Round 2: the storyboard against the market (2026-12-03)

The draft storyboard is in Paper, page "20 Trøjerummet 2.0", board "Storyboard · Ét flow · fem trin (udkast)". This round compares it with apps that add many collectibles at once. Most are card scanners, which are the closest market to ours.

### What comparable apps do
- **CollX (sports cards):**
  - Has a Batch mode one tap away from Single.
  - Cards appear one by one as they finish, each with its median price on it.
  - When some fail, it says how many and why.
  - A wrong match is fixed by tapping the right card.
  - https://apps.apple.com/us/app/collx-sports-card-scanner/id1581164444
- **ManaBox (Magic cards):**
  - Scans into a session list.
  - Can show a running total value.
  - Has three optional scan sounds, one per price tier.
  - "Quick Mode" accepts the first match; with it off, the user confirms each doubtful card.
  - Users report wrong versions when the first match is taken silently.
  - https://manabox.app/guides/scanner/getting-started/, https://www.manabox.app/guides/scanner/faq/
- **Grimoria and SortSwift:**
  - Items go into a queue, and the user reviews them all together at the end.
  - SortSwift scores each match, flags the doubtful ones, and lets the user approve all confident ones in one action.
  - https://grimoria.app/help/scanner/group-scanning, https://sortswift.com/features/scanning-batch-sessions
- **Ludex and Discogs:** show the alternatives ("Parallel Suggestions", every release with the same barcode), and nothing is saved until the user picks one.
  - https://ludex.featurebase.app/help/articles/8273814-how-to-scan-a-card-with-ludex
  - https://www.discogs.com/forum/thread/1015281
- **Dragon Shield:** fixing a wrong version means leaving scan mode, and reviewers call that slow at scale. This is the anti-pattern.
  - https://dorcishlibrarian.blogspot.com/2022/08/dragon-shield-mtg-card-manager.html
- **eBay "Scan cards" (Mobbin):**
  - The camera stays open, and a badge on the review icon counts the scanned items.
  - Review goes "1 of 2" with "Add to My Collection (2)" and "Continue scanning".
  - Doubtful items open "Choose a matching card".
  - The end is a toast: "1 card added to My Collection".
  - https://mobbin.com/flows/41a3827c-0af7-4da7-a807-56bba8611faa
- **Waiting copy and placeholders (Mobbin):**
  - Canva writes a human line while it works ("It's hard work transforming those images…") and offers Cancel.
  - ElevenLabs shows a placeholder in the exact shape of the result, with the percentage inside it.
- **Achievement screens (Mobbin):**
  - Apple Games shows a big "5/57" for the total completed.
  - PlayStation singles out the "Rarest trophy earned".
- **Instagram:** an upload keeps showing its progress in a Live Activity on the lock screen and in the Dynamic Island.
  - https://9to5mac.com/2023/07/07/instagram-live-activities-ios-app/

Not verified:
- Collectr's bulk mode: only a third-party review mentions it.
- TCGplayer: its help pages could not be opened.
- Haptics: none of these apps document them.

### Storyboard, beat by beat

| Beat | Holds up | Gap the market shows | Upgrade |
| --- | --- | --- | --- |
| 1 Picked | One stage with no new screen matches Uber and the scanners' "camera stays open". | Nothing. | None. |
| 2 Getting ready | A determinate "9 af 24" matches Google Photos' items-left count. | Nothing to read while it runs. | Each photo's tick is a small reaction (see below). Under 1 s the beat is skipped as planned. |
| 3 Sorting | Nobody else shows the grouping. This is our own story beat. | Nothing. | Name the stacks as soon as each has one photo identified. |
| 4 Reading | Rows arrive as each finishes, the same as CollX. | No running total, no per-item reaction, and no clear look for doubtful rows. | Add a running count, a reaction per jersey, and inline choices for doubtful rows. |
| 5 Done | One button and one moment, like Duolingo. | There is no highlight, and failures are only a line of small text. | Show the "best find" and a clear "7 tilføjet · 1 skal ses på". |

### Ideas to try in the next storyboard version
1. **A reaction per jersey:**
   - When a row resolves, the crest pops in with a small overshoot, the counter ticks, and a light haptic plays.
   - A rare find (old season or a player print) gets a slightly stronger haptic.
   - Inspired by ManaBox's price-tier sounds. Sound stays off by default; haptics are our own addition.
2. **A running count in the counter line,** e.g. "5 trøjer · 3 klubber", carried straight into the payoff number. Inspired by ManaBox's running total.
3. **Doubtful rows keep their photos and show 2–3 suggestions inline.** Nothing is saved silently, and fixes happen on the row, never by leaving the flow. From Ludex and Discogs, and avoiding Dragon Shield's exit.
4. **"Godkend alle sikre"** as one action, with only the doubtful rows left to tap. From SortSwift; it matches our existing confidence rule (≥ 0.85).
5. **The payoff gets one highlight:** "Ældste trøje: Arsenal 2002/03" or "Med spillertryk: Henry 12". From PlayStation's "rarest trophy".
6. **Set progress on the payoff**, e.g. "Arsenal 11/12" when we know the club's seasons. From Apple Games' "5/57". It depends on season master data (Track B).
7. **Failures get a number and a reason**, e.g. "7 tilføjet · 1 skal ses på", as a button, not small text. From CollX.
8. **"Fortsæt i baggrunden" continues as a Live Activity** showing "4 af 7 læst". From Instagram. It needs a native build, so it is not possible in Expo Go.
9. **One human line while waiting longer than about 5 s,** in our own voice, e.g. "Vi kigger på kraver og sponsorer…". From Canva. Used once, never as a loop of jokes.

### What to avoid
- Picking the first match without telling the user. Near-identical kits from neighbouring seasons are our version of reprints.
- Making the user leave the flow to fix one jersey.
- A quota that can stop an import halfway. If bulk adding is Plus-only or capped, the limit must show before "Sortér", never in the middle of beat 4.

## Backend steps and the choreographer (so transitions do not stutter)

The prototype is at https://claude.ai/artifact/BZA3hSn673ANmtTVhY1Qyj (private).

What the backend really does today (code in `apps/mobile/src/capture/`):

| Step | How it runs | What that does to the screen if shown raw |
| --- | --- | --- |
| Prepare photos | Local resize, 4 at a time (`GROUPING_PREPARE_BATCH = 4`). It takes 0.1–1.2 s per photo and is uneven. | The counter jumps, e.g. 0 → 4 → 5 → 7. |
| Grouping | One Vision job per 20 photos (`VISION_GROUPING_CHUNK_SIZE`), polled every 2 s (`GROUPING_POLL_INTERVAL_MS`), capped at 180 s. | The screen gets nothing for 3–45 s, then everything at once. With more than 20 photos it comes in waves. |
| Identity | One job per jersey, 3 at a time, each polled every 2 s (`VISION_POLL_INTERVAL_MS`). The answer takes about 2 s. | Answers come in bursts: jobs started together are seen on the same poll. |
| JS thread | Resize and base64 work runs while the screen animates. | JS-driven updates (counter text, `setState`) lag behind animations. |

The model: **the backend fills a queue, and a choreographer empties it at its own pace.** The two never block each other.

1. **The backend starts at once on "Sortér"** and runs at its own speed. The screen never waits for the backend to start a beat it can already show. Beat 1 needs no data.
2. **Every number on screen is metered.** "x af 7" follows the real count but advances at most one step per ~0.5 s. It never jumps or goes backwards.
3. **A beat ends only when three things hold:**
   - its backend step is done;
   - its own minimum time on screen has passed;
   - its loop has finished the current cycle.
4. **Waiting stays inside the beat.** While grouping runs:
   - the pile keeps breathing under a new title ("Finder dine trøjer");
   - the condition question uses the time;
   - after 5 s one waiting line appears.

   Nothing restarts or swaps screens.
5. **Answers land one at a time,** with a floor of ~0.3 s for stack names and ~0.45 s for rows. A burst of three on one poll becomes three calm landings. This is the existing `landingQueue` idea (`LANDING_BACKLOG = 6`), extended to every step.
6. **Grouping waves only add.** A second wave of 20 photos adds stacks and rows below the existing ones. It never re-sorts or restarts beat 3.
7. **Animations run on the UI thread** (Reanimated worklets and shared values). The JS thread only feeds the queue, so heavy prepare or upload work cannot drop frames. The counter text is the only JS-driven element, and it is metered anyway.
8. **Failure is a landing too.** A timeout or a "no answer" lands as an "Ukendt trøje" row through the same queue, with the same floor. It is never a toast that interrupts the beat.

The prototype's panel "Backend og skærm" shows both clocks side by side:
- **API:** when each answer really arrived.
- **Skærm:** when it was shown.

It also shows when the screen waited, or metered a burst.

## Review against the animation skills (2026-12-03)

Prototype v5 (https://claude.ai/artifact/BZA3hSn673ANmtTVhY1Qyj) was checked against three skills:
- `emilkowalski/improve-animations`, using its AUDIT.md categories;
- `emilkowalski/animate-expo`;
- `expo/expo-animation`.

The two Expo skills share the same rule set. Sources:
- https://github.com/emilkowalski/skills/tree/main/skills
- https://github.com/expo/skills/tree/main/plugins/expo/skills/expo-animation

The app already has the right tokens in `apps/mobile/src/kit-theme/theme.ts` (`motionFor`):
- easing `out (0.23,1,0.32,1)`, `inOut (0.77,0,0.175,1)` and `sheet (0.32,0.72,0,1)`;
- springs `{300|400 ms, dampingRatio 0.8|1}`.

The stack is Reanimated 4.7.1, worklets 0.13, Gesture Handler 3.3 (hook API) and expo-haptics. The prototype does not use those tokens yet; most findings below follow from that.

### Gate and purpose (step 1–2)
| Beat | Frequency tier | Purpose | Verdict |
| --- | --- | --- | --- |
| 1 Picked | Occasional (once per import) | Spatial consistency: the photos come from the picker | Keep |
| 2 Getting ready | Occasional | State indication | Keep, but quiet (see H3) |
| 3 Sorting | Occasional | Explanation: shows what Vision did | Keep |
| 4 Reading | Occasional, one landing per jersey (tens per import) | State indication | Keep, near-imperceptible per row |
| 5 Done | Rare or first-time per import | Delight | Keep. The only place for overshoot and a longer duration |

### Findings

| # | Severity | Category | Finding | Fix |
| --- | --- | --- | --- | --- |
| H1 | HIGH | Easing | Exits use `ease-in` (`cubic-bezier(0.3,0,0.8,0.15)`): the title fade-out, the sheet down, rows letting go, the buttons sliding away. "Never ease-in on UI." | Exits use `out (0.23,1,0.32,1)` and run about 20% shorter than the entry. |
| H2 | HIGH | Easing and duration | Calm comes from making each move longer: tempo ×1.6, and ×1.7 again in the finale. Card flights then take 0.9–1.5 s, far above the "UI under 300 ms" budget, so motion feels floaty, not calm. | Each move stays short: 250–350 ms with the app's `out` for enter/exit and `inOut` for cards moving across the screen. The calm comes from the gaps between moves (stagger 60–120 ms, rests of 300–600 ms between beats). Only beat 5 may run to about 700 ms. |
| H3 | HIGH | Frequency and scale | The pacing floor (one photo per about 0.5 s, one row per 0.46 s) holds the screen back once there are many photos. 100 photos would take ~50 s on screen even if the backend finishes in 10 s. "The animation never holds back what Vision found." | The floor shrinks with volume: per step = min(floor, budget ÷ waiting). Above `LANDING_BACKLOG` (6), the backlog lands at once, as in `landingQueue.ts`. The counter may count up in steps of more than one. |
| H4 | HIGH | Haptics | Haptic on each jersey landing and when the stack is gathered. The landings are caused by the system, not the user: "never on an entrance the user didn't cause", "one per semantic event". | Haptics only on: the tap on "Sortér" (Light, same frame as the photos lifting); choosing a season chip (`selectionAsync`); the finale (`notificationAsync(Success)`, the same frame as the number landing). None on rows or the gathered stack. |
| M1 | MEDIUM | Physicality | The tick grows from `scale(.4)`, and the crest pop overshoots to 1.08 on every jersey. "Never scale(0)", and "bounce only when a gesture carried momentum". | Tick and crest: `scale 0.9 → 1` plus opacity, 180–200 ms `out`, no overshoot. Overshoot (`dampingRatio 0.8`) only on the finale fan. |
| M2 | MEDIUM | Performance (for the build) | The prototype animates `width`/`height`/`top` on cards and rows, and the doubtful row grows in `height`. In RN that is a Yoga pass per frame, and it stutters during resize work. | Cards have one fixed size and only `translate`/`scale`/`rotate`/`opacity` change. Rows move with `translateY`. The doubtful row's extra height uses `LinearTransition` (`itemLayoutAnimation`), not a `height` animation. |
| M3 | MEDIUM | Thread | The choreographer and prepare/resize both run on the JS thread. | Every move is a Reanimated `withTiming`/`withSequence` on the UI thread. JS only queues the next step. Callbacks go through `scheduleOnRN`, never per frame. The breathing pile is a Reanimated CSS animation (`animationName`), stopped at a cycle boundary by letting the current iteration finish. |
| M4 | MEDIUM | Interruptibility | While the finale runs, nothing can be tapped until the buttons arrive (about 3 s at the current tempo). "Stagger must never block interaction." | "Se trøjerne" is tappable from the moment the stack starts to fan out. A tap skips the rest of the finale to its end state. |
| L1 | LOW | Cohesion | The prototype's own curves (M3 `(0.2,0,0,1)` and a `linear()` spring) duplicate and differ from the app tokens. | Use only `theme.motion` tokens. Add a `land`/`gather` step to `pileToJersey` if one is missing, not a new curve. |
| L2 | LOW | Crossfades | The title swap is a fade-out then a fade-in, with a moment of empty title in between. | A crossfade over 200 ms with `filter: blur(2px)` on the outgoing text masks the double exposure (the skill's crossfade fix). |

### Missed opportunities
- The sheet uses `translateY('100%')` (its own height) instead of 110% and fixed pixels.
- The finale haptic should be `notificationAsync(Success)` on the frame the number reaches its total. It is the one place that earns it.

### What cannot be judged here
Both Expo skills say feel is only verified on a release build on the slowest phone we support. A browser prototype and Expo Go do not count. Before locking the design, it must be run in a development or TestFlight build:
- Check that `CADisableMinimumFrameDurationOnPhone` is set for 120 fps (it is not in `app.json`; SDK 58 may set it by default).
- Test it with 7, 30 and 100 photos.

### Verdict
The model holds up against all three skills: one stage, a queue and a choreographer, beats ending at a cycle boundary, and reduced motion as fades. The execution must change before it is locked: H1–H4 and M1–M4. Most of them make each move shorter and the overall rhythm calmer, which also answers "it goes too fast": the pace should come from rests between moves, not from slow moves.

## Next (step 2)

Storyboard the five beats and the screens they touch in Paper. Check them against these rules and lock them in `docs/design-system.md` before anything is built.
