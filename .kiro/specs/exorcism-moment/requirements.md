# Requirements: exorcism-moment

App: `apps/web`, plus `design/DESIGN.md`. Feature F22: the exorcism played on the notice itself. The AI jury found the haunting mostly a dark theme with fog, and the approval simply flipping the room from dark to light. F22 gives the approval a short ritual on the Exorcise screen: the lines of the notice are verified one by one, each disagreeing line is sealed, a paper ghost carrying the total difference leaves the notice, and only then does the room light.

## Status: F22 planned
`design/DESIGN.md` is the source of truth for every visual value. It does not yet hold the F22 tokens (seal wax, seal text, ghost paper) or the ritual rules; task 1 adds them before any code, as `seance-theme` did. This spec holds no hex values. It quotes tokens by name.

F22 changes one rule of `seance-theme` (R2.5) and of DESIGN.md 3.1 and 3.2: the room no longer lights at the instant the server accepts the approval. It lights as the ghost leaves the paper. Everything else about the séance, the approval gate and the provenance rules stays.

## Assumptions
- The ritual belongs to the Exorcise screen (`apps/web/components/DraftWorkspace.tsx`). The Notice view is not changed.
- The lines come from the same assessment the Notice view uses (`apps/web/lib/assess.ts`). A line's state (matches, disagrees, unsupported, needs confirmation) and its figures are engine data, never model output.
- The engine's computed difference of each disagreeing line, and the total difference, are passed to the card as figures with `computed` provenance. The ritual does no arithmetic. The direction (`over` or `under`) is read from the sign of the engine's signed difference for the line. If `assess.ts` carries only the absolute difference today, task 2 adds the sign there, computed by the engine and not in the component.
- The approval gate is unchanged. The export pill is enabled when the server accepts the approval, as now. The ritual is decoration and never delays or gates the export.
- `apps/web/components/useReducedMotion.ts` exists and is reused. `apps/web/no-js-animation.test.ts` stays green: JavaScript only sets a phase, it never animates.
- The calm ring on the approval card (DESIGN.md 3.1) still goes out when the server accepts the tick, since it confirms the click. The mist lift and the room light follow the ghost.

## Terms
- **Assessed line**: a line of the notice with a state from `assess.ts`: `matches`, `disagrees`, `unsupported` or `needs confirmation`.
- **Disagreeing line**: an assessed line whose state is `disagrees`.
- **Ritual card**: the `The notice` card (R1).
- **Phase**: the card's state, set on the card as `data-ritual`: `haunted` (before approval), `playing` (lines verifying), `leaving` (the ghost leaves and the room fades) and `settled` (the end state).
- **Seal**: the red wax stamp on a disagreeing line (R3).
- **Ghost**: the small paper ghost that carries the total difference out of the card (R4).
- **Direction word**: `over` when the notice states more than the recomputation, `under` when it states less.
- **Total difference**: the engine's computed difference over the notice, as shown on the Notice view.
- **Stagger**: 260ms between one line's start and the next. Line `i` (from 0) starts at `i × 260ms`.
- **Viewport pair**: 1440×900 and 390×844.
- **Serious violation**: an axe-core result with impact `serious` or `critical`.

## Requirements

### R1. The ritual card
1. THE Exorcise screen SHALL show a card titled `The notice` at the top of the side column, above the Approve card. On phone, it SHALL come after the draft and just above the sticky approval bar, with enough bottom padding that its last line scrolls clear of the bar.
2. THE card SHALL be a surface, an ink surface in the séance (R2 of `seance-theme`), with radius `lg`. It SHALL NOT be a second near-black pill or add a primary action.
3. THE card header SHALL show the notice title (for example `CBP Form 29 · Notice of Action`) and the notice-level status pill. The pill reads `! Haunted · n` while any line disagrees, and `✓ At peace` once the ritual has settled (R5.3).
4. THE card SHALL list every assessed line of the notice, in notice order. Each line SHALL show:
   - its label on one line, truncated with an ellipsis, with the full label in its accessible text;
   - the stated figure as a `<Figure>` with `stated` provenance;
   - FOR a disagreeing line, also the recomputed figure as a `<Figure>` with `computed` provenance;
   - a line-level status pill (`! Disagrees`, `✓ Verified`, `⊘ Not checked`, `◐ Confirm`).
5. BEFORE approval, every line SHALL sit under a violet fog band: a gradient behind the line's text, never over it. A disagreeing line SHALL also glow ember and show its `! Disagrees` pill.
6. THE fog band SHALL never lower text contrast. Every text token on a fogged line keeps at least 4.5:1 (the fogged surface case of `seance-theme` R3.4).
7. THE card SHALL NOT change the draft, the hash, the approval card or any figure of the draft.

### R2. The ritual plays when the server accepts
1. THE ritual SHALL start when the server accepts the approval for the current hash, and only then. It SHALL NOT start on page load, on a tick the server has not answered, or on a failed approval.
2. THE phase SHALL go `haunted`, `playing`, `leaving`, `settled`, and each phase SHALL be set by a timer started at acceptance. Timers SHALL NOT be started again by a re-render.
3. LINES SHALL verify one by one, in notice order, starting 260ms apart (the stagger). Line `i` starts at `i × 260ms`. The values come from the CSS custom properties `--i` (the line's index) and `--n` (the number of lines) on the card and its lines. The stagger and every duration SHALL be CSS custom properties or keyframe durations, and the JS timer durations SHALL be the same numbers (R9.3).
4. THE `playing` phase SHALL end when the last line has finished. THE `leaving` phase starts with the ghost's departure (R4) and ends 900ms later, when the room has fully lit. THE `settled` phase is the end state (R5).
5. EACH new accepted approval SHALL replay the ritual once, including an approval after an untick or an edit.
6. THE ritual SHALL NOT replay on reload. A reload of a draft whose stored approval is valid SHALL render the `settled` end state at once, with no animation and the room lit.
7. THE ritual SHALL NOT start for an approval answered after a later edit or untick (the same generation guard as `approve()` in `DraftWorkspace.tsx`).

### R3. What each line does
1. WHEN a line starts, THE fog band on it SHALL clear: it is blown sideways and fades out. The line's own text SHALL stay readable throughout.
2. A MATCHING line SHALL settle: its ink goes from a brief blur to sharp, and a calm check mark draws in (the stroke draws itself). The check is quiet: `calm-fg` (`seance-calm-fg` in the séance), not a glow. The pill reads `✓ Verified`.
3. A DISAGREEING line SHALL be stamped with a red wax seal: it scales and rotates in, then rests. The seal SHALL show the line's difference amount and the direction word:
   - `over` when the notice states more than the recomputation;
   - `under` when the notice states less.
4. THE seal SHALL NOT call an undercharge a refund, a credit or `recovered`, and SHALL NOT use any word that claims money was returned. The direction word is the only claim.
5. THE seal SHALL sit in its own slot at the right of the line. It SHALL NOT overlap the stated figure, the recomputed figure, the label or a pill (R7.1).
6. AN unsupported line SHALL keep its `⊘ Not checked` pill and its fog SHALL clear with the others, but it gets no seal and no check. A line that needs confirmation SHALL be handled the same way, with its `◐ Confirm` pill.
7. WHEN the ritual has settled, every disagreeing line SHALL carry exactly one seal, and every matching line exactly one check.
8. THE seal count SHALL equal the number of disagreeing lines. It SHALL NOT depend on the number of ritual replays.

### R4. The ghost
1. AFTER the last line has finished, a small paper ghost SHALL peel out of the top edge of the ritual card. It carries the total difference as a computed figure and the word `exorcised`.
2. THE total difference SHALL be the engine's computed figure (the one the Notice view shows as Difference). The component and the ritual model SHALL NOT sum, round or convert it.
3. THE ghost SHALL float up and away from the content and fade out. WHEN it is gone, it SHALL be removed from the DOM.
4. THE ghost SHALL never widen the page: at 390px the document has no horizontal overflow at any time during the ritual.
5. THE ghost SHALL NOT cover a figure of the card or of the approval card at the moment it is readable (R7.2).
6. IF there is no disagreeing line, THE ritual SHALL play the line verifications and settle, with no seal and no ghost. The summary line says no lines needed a reply (R5.2).

### R5. The end state
1. AS the ghost leaves the paper, THE room SHALL fade from the séance to light over `calm` 900ms, using the existing token fade (`data-exorcised` on the page mist, DESIGN.md 3.2). The room SHALL NOT light at the instant of approval. The `data-exorcised` attribute SHALL be set when the `leaving` phase starts, not before.
2. WHEN the ritual has settled, A summary line on the card with `role=status` SHALL say how many lines were sealed into the reply, with the total difference as a computed `<Figure>`. For example: `2 lines sealed into the reply · difference $852.25 computed`. WHEN no line disagrees, it SHALL read `No lines needed a reply`.
3. WHEN the ritual has settled, THE notice-level pill SHALL read `✓ At peace`.
4. THE summary line SHALL NOT be present before `settled`, so a screen reader hears it once, when the ritual ends.
5. THE end state SHALL be static: no animation runs, the fog bands are gone, the checks and seals are at rest, and the room is lit.

### R6. Cancel and replay
1. UNTICKING the approval during or after the ritual SHALL cancel it at once: timers cleared, the ghost removed, seals and checks removed, the fog bands back, the card in the `haunted` phase.
2. EDITING the draft during or after the ritual SHALL do the same, and the existing `Approval cleared` toast and the server clearing of the approval are unchanged.
3. WHEN the ritual is cancelled, THE séance SHALL come back over the same 900ms (R2.5 of `seance-theme`). If the room had not yet lit (before `leaving`), it SHALL simply stay dark.
4. THE Export PDF pill SHALL follow the approval, not the ritual: it is enabled the moment the server accepts, and disabled the moment the approval is cleared.
5. A SECOND accepted approval SHALL play the ritual again from the start, once.

### R7. Decoration never covers a figure
1. THE seal and the ghost SHALL be `aria-hidden` decoration. They SHALL NOT take focus and SHALL have `pointer-events: none`.
2. THE bounding box of a seal SHALL NOT intersect the bounding box of any `<Figure>` (number or provenance chip) in the card, at any moment of the ritual and at rest, at both viewports.
3. THE ghost SHALL float away from the content. Its bounding box SHALL NOT intersect a figure's box once its opacity is above 0.5.
4. EACH line SHALL have accessible text naming its state, so the decoration carries no meaning alone:
   - a matching line: `Verified`;
   - a disagreeing line: `Mismatch`, the difference and the direction word, for example `Mismatch, $547.20 over`;
   - an unsupported line: `Not checked`.
5. THE amounts drawn in the seal, the ghost and the line's accessible text SHALL come from a helper exported by `apps/web/components/Figure.tsx` that requires provenance (`prov` and `source`) and throws, like `<Figure>`, when either is missing. The `no-raw-money` rule holds: no money is typed or formatted anywhere else.
6. EVERY figure on the card SHALL be a `<Figure>` or come from that helper. A figure without provenance SHALL NOT render.

### R8. Reduced motion
1. WITH `prefers-reduced-motion: reduce`, THE approval SHALL go straight to the end state: fog gone, checks and seals at rest, summary line shown, room lit. No phase timers run, and the ghost is never drawn.
2. `document.getAnimations()` SHALL be empty before, during and after approval.
3. THE component SHALL branch on `useReducedMotion` and the CSS SHALL carry an `@media (prefers-reduced-motion: reduce)` override that sets every ritual animation and transition to `none`. Both SHALL hold, so a stale hook value cannot start a motion.
4. NOTHING SHALL be removed except motion: the seals, checks, summary and the end-state pill are the same as in R5.

### R9. Mechanism
1. THE per-line timings SHALL come from CSS custom properties: `--i` (line index) and `--n` (line count), with one `calc()` for the delay. JavaScript SHALL set only the phase attribute from timers.
2. THE ritual SHALL NOT use `requestAnimationFrame`, the Web Animations API (`element.animate`) or any JS-driven animation loop. `apps/web/no-js-animation.test.ts` SHALL stay green.
3. THE timer durations in `apps/web/lib/ritual.ts` and the durations in the CSS SHALL be the same numbers, checked by a test.
4. THE ritual SHALL animate only `opacity`, `transform` and `filter`, so it triggers no layout.
5. THE server-rendered HTML SHALL show the `haunted` or the `settled` state, never an in-between phase, so a first paint has no flash and a reload has no replay.

### R10. Design tokens
1. `design/DESIGN.md` SHALL hold, before code: the seal wax (a deep red radial gradient and its edge), the seal text (a cream colour with at least 4.5:1 on every stop of the wax), the ghost paper (fill, edge and ink) with its computed contrast, the new motion durations, and the rules of R1 to R8.
2. THE tokens SHALL be defined once in `globals.css` as `--seal-*` and `--ghost-paper-*` properties. Components SHALL NOT use a hex value.
3. THE seal wax SHALL NOT be the `haunt` ember: the ember means a disagreeing line's glow, the wax means sealed. The wax SHALL be a cool, deep red, and the same wax SHALL serve in the séance and in the light theme.
4. THE ghost paper SHALL be legible in the séance and in the light theme, so the ghost still reads while the room is fading.
5. `.kiro/steering/design-spooky.md` SHALL agree with `design/DESIGN.md`. If the two disagree, `design/DESIGN.md` wins.
6. DESIGN.md section 6 "Not done if" SHALL gain the F22 items (R11).

### R11. Not done if
1. THE room lights at the instant of approval, instead of as the ghost leaves.
2. A seal, the ghost or a fog band covers a figure, or lowers text contrast below 4.5:1.
3. AN undercharge is called a refund, a credit or `recovered`, or a seal shows no direction word.
4. THE ritual plays on page load, on a reload, or twice for one approval.
5. THE ritual survives an untick or an edit.
6. THE page scrolls sideways at 390px at any time.
7. REDUCED motion shows any animation, or hides the seals, checks or summary.
8. A figure on the card, the seal or the ghost has no provenance.
9. THE card is not above the Approve card (desktop), or not directly above the sticky bar after the draft (phone).

### R12. No regressions
1. `bun run test`, `bun run typecheck` and `bun run e2e` SHALL pass. Existing assertions stay unchanged unless a requirement above changes them. The two that expect the room to light at the instant of approval (`e2e/seance.spec.ts`, `e2e/haunting.spec.ts`) SHALL wait for the end of the ritual instead, and the task says so.
2. THE approval gate SHALL be unchanged: no change to `approval.ts`, the hash or the export endpoint (403 without a valid approval for the current hash).
3. THE `no-raw-money` test and the provenance guard SHALL keep passing.
4. THE axe scan (WCAG 2.0, 2.1, 2.2 A and AA) SHALL pass with no serious violation on the Exorcise screen before, during and after the ritual, at both viewports.
5. THE exported PDF SHALL be unchanged, and stays lit.
6. THE séance canvas SHALL stay on every haunted screen, the Exorcise screen and phone included. The only change of theme is the end of the ritual. Navigating to or from the Exorcise screen SHALL NOT flip the theme.

## Out of scope
- Sound, haptics or confetti.
- A replay button, or a ritual on the Notice view or the Inbox.
- A seal on the exported PDF.
- A ritual for an unticked-then-reticked draft that is faster than the previous one (it plays in full, R6.5).
- Changing how lines are assessed or how differences are computed.
- Localised direction words.

## Open questions
- Whether the calm ring on the approval card should move to the moment the room lights. Assumed no: it confirms the click.
- Whether a line that needs confirmation can exist on the Exorcise screen. The draft builder only runs on confirmed notices, so assumed it cannot, and R3.6 is a guard.
- The exact wording of the summary line. Assumed as in R5.2; the test fixes the figure and the count, not the surrounding words.
