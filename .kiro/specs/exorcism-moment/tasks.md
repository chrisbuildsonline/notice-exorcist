# Tasks: exorcism-moment

Run `bun run test` and `bun run typecheck` after each task. Run `bun run e2e` for tasks tagged `[e2e]` or `[a11y]`. Each task names the test that covers it. A task is ticked only when its named test passes and the file exists (the `spec-task-has-test` hook checks this).

Test tags: `[unit]` Vitest on pure logic or a render · `[css]` Vitest reading CSS or sources · `[e2e]` Playwright · `[a11y]` Playwright with axe-core · `[manual]` done by hand, no test.

## 1. Design first

- [x] 1. [css] Design decision in `design/DESIGN.md` and steering.
  - Add the seal wax (a deep red radial gradient with its stops and edge), the seal text (cream, at least 4.5:1 on every wax stop), the ghost paper (fill, edge, ink) with computed contrast, the ritual durations (stagger 260ms, line, ghost, room 900ms) and the rules of R1 to R8. Amend 3.1 (The exorcism) and 3.2 (The exorcism lights the room): the room lights as the ghost leaves, not at approval. Add the F22 items to section 6 "Not done if". Update `.kiro/steering/design-spooky.md` to agree.
  - Test: `apps/web/app/ritual-css.test.ts` reads the DESIGN.md drop-in (the tokens and their contrast figures). Covers R10.1, R10.3, R10.4, R10.5, R10.6.
- [x] 2. [unit] Signed difference per line in the assessment.
  - `assess.ts` carries, for each disagreeing line, the engine's signed difference (or its sign), computed by the engine. The ritual model reads the direction from it and never compares figures.
  - Test: `apps/web/lib/ritual.test.ts` (an over line and an under line from the engine's figures give `over` and `under`; no arithmetic in `ritual.ts`). Covers R3.3, R3.4, R4.2.

## 2. Model and helper

- [x] 3. [unit] The ritual model.
  - `apps/web/lib/ritual.ts`: `buildRitual(lines, total)` returns lines with `seal`, `check`, `direction`, `index`, plus `count`, `sealed` and `total`; it throws when a figure lacks `prov` or `source`. Also `STAGGER_MS`, `LINE_MS`, `GHOST_MS`, `ROOM_MS` and `timeline(n)`.
  - Test: `apps/web/lib/ritual.test.ts` (seal only on `disagrees`, check only on `matches`, `unsupported` and `confirm` get neither, over/under, total passed through untouched, sealed count equals disagreeing lines, indices in notice order, missing provenance throws, timeline offsets, no ghost when nothing is sealed). Covers R3.2, R3.3, R3.6, R3.7, R3.8, R4.2, R4.6, R7.6, R9.1.
- [x] 4. [unit] `figureAmount` in `Figure.tsx`.
  - Returns the amount text for decoration, throws when `prov` or `source` is missing, formats exactly like `<Figure>` (2 decimals, grouping, true minus). The `no-raw-money` test still passes with no exception added.
  - Test: `apps/web/components/Figure.test.tsx` (formats, throws without prov, throws without source) and the existing `no-raw-money` test. Covers R7.5, R12.3.

## 3. The card

- [x] 5. [css] Tokens and the ritual block in `globals.css`.
  - `--seal-*` and `--ghost-paper-*` defined once; one block marked `/* ritual */ ... /* /ritual */` with the keyframes (fog clear, settle, check draw, seal stamp, ghost float), delays from `calc(var(--i) * var(--stagger))`, and the `@media (prefers-reduced-motion: reduce)` override. Only `opacity`, `transform`, `filter` and `stroke-dashoffset` animate.
  - Test: `apps/web/app/ritual-css.test.ts` (keyframes, tokens equal DESIGN.md, `--i` and `--n` delays, reduced-motion override, CSS durations equal the constants in `ritual.ts`). Covers R3.1, R3.2, R3.3, R8.3, R9.1, R9.3, R9.4, R10.2.
- [x] 6. [unit] Seal and ghost contrast.
  - Seal text on every wax stop, ghost ink on ghost paper in the séance and lit, and the fogged line, each at 4.5:1 or more.
  - Test: `apps/web/app/a11y-contrast.test.ts` (new ritual pairs). Covers R1.6, R10.1.
- [x] 7. [unit] `NoticeRitual` card.
  - Header with the notice title and the notice pill; one row per assessed line (label on one line with ellipsis and `title`, stated `<Figure>`, recomputed `<Figure>` on a disagreeing line, status pill, state text for screen readers); fog band behind the text; seal in its own slot; ghost only in `leaving`; summary with `role=status` only in `settled`; `data-ritual`, `--n` and `--i`; no `refund`, `credit` or `recovered`.
  - Test: `apps/web/components/NoticeRitual.test.tsx` (seals count equals disagreeing lines in `settled` and zero in `haunted`; seals and ghost are `aria-hidden`; each line has its state text with the difference and direction; figures carry `stated` or `computed` tags; summary exists only in `settled`; ghost only in `leaving`; pill `! Haunted · n` then `✓ At peace`; banned words absent; unsupported line keeps `⊘ Not checked` with no seal). Covers R1.3, R1.4, R1.5, R3.2, R3.3, R3.4, R3.5, R3.6, R3.7, R3.8, R4.1, R4.3, R5.2, R5.3, R5.4, R7.1, R7.4, R7.6, R11.3.

## 4. The ritual in the workspace

- [x] 8. [unit] Phase machine in `DraftWorkspace`.
  - `phase` is `settled` for an approved draft on first render, else `haunted`. A server-accepted approval starts `playing`, then `leaving` and `settled` by timers at the `timeline(n)` offsets. `data-exorcised` on the mist is set only at `leaving`. Untick and edit cancel the timers and return to `haunted`. A stale approval answer starts nothing. The card is keyed by the approval count, so a second approval replays. The export pill follows the approval, not the phase.
  - Test: `apps/web/components/DraftWorkspace.test.tsx` (fake timers: offsets, `data-exorcised` timing, untick, edit, stale answer, second approval, initial approved state, export enabled while playing, no timers started on render or on a failed approval). Covers R2.1, R2.2, R2.3, R2.4, R2.5, R2.6, R2.7, R5.1, R6.1, R6.2, R6.4, R6.5, R9.5, R11.1, R11.4, R11.5.
- [x] 9. [unit] Reduced motion in the workspace.
  - With `useReducedMotion()` true, approval goes straight to `settled`: no timers, no ghost, the summary shown, `data-exorcised` set at once.
  - Test: `apps/web/components/DraftWorkspace.test.tsx` (reduced-motion case) and `apps/web/no-js-animation.test.ts` (no `requestAnimationFrame`, no `.animate(` in the ritual files). Covers R8.1, R8.3, R9.2.
- [x] 10. [unit] The Exorcise page passes the lines.
  - The page gives `DraftWorkspace` the assessed lines, the notice title and the engine's total difference, all with provenance. The card sits at the top of the side column above the Approve card.
  - Test: `apps/web/components/DraftWorkspace.test.tsx` (the card renders above the Approve card; lines and total come from the props). Covers R1.1, R1.7, R4.2.

## 5. End to end

- [x] 11. [e2e] The ritual on the demo Form 29.
  - At 1440 and 390: the card position, the fog before approval, the room staying dark while lines verify, the phases in order, the seal count equal to the disagreeing lines, the ghost appearing and being removed, the room lit only after `leaving` starts, the summary line and `✓ At peace`, export enabled during the ritual, and the 403 gates unchanged. No horizontal overflow sampled during the ritual.
  - Test: `e2e/exorcism-moment.spec.ts` (ritual cases at both viewports). Covers R1.1, R1.3, R2.1, R2.4, R3.7, R3.8, R4.3, R4.4, R5.1, R5.2, R5.3, R6.4, R11.9, R12.2, R12.6.
- [x] 12. [e2e] Nothing covered, and cancel and replay.
  - Sample the bounding boxes of every seal and every figure during and after the ritual: no intersection (and the ghost's box once its opacity is above 0.5). Untick mid-ritual and edit after settled return to `haunted` with the séance. A reload of an approved draft is `settled` at once with `document.getAnimations()` empty. A second approval replays once.
  - Test: `e2e/exorcism-moment.spec.ts` (decoration, cancel, reload and replay cases). Covers R2.5, R2.6, R6.1, R6.2, R6.3, R6.5, R7.2, R7.3, R11.2, R11.4, R11.5.
- [x] 13. [e2e] Reduced motion.
  - With `reducedMotion: 'reduce'`: tick; the card is `settled` at once, with seals, checks, summary and a lit room; `document.getAnimations()` is empty before, during and after.
  - Test: `e2e/exorcism-moment.spec.ts` (reduced-motion cases at both viewports). Covers R8.1, R8.2, R8.4, R11.7.
- [x] 14. [a11y] Axe on the Exorcise screen through the ritual.
  - Axe (WCAG 2.0, 2.1, 2.2 A and AA) with no serious violation before approval, mid-ritual and settled, at both viewports; the line state text is in the accessibility tree and the seal and ghost are not.
  - Test: `e2e/exorcism-moment.spec.ts` (axe cases). Covers R7.1, R7.4, R12.4.
- [x] 15. [e2e] Existing specs wait for the ritual's end.
  - `e2e/seance.spec.ts` and `e2e/haunting.spec.ts` wait for `[data-ritual="settled"]` before asserting the lit room; the lit values they assert are unchanged. Grep the other specs for `data-exorcised` and the canvas colour after a tick (`e2e/approval.spec.ts`, `e2e/draft.spec.ts`, `e2e/demo.spec.ts`) and fix any that fail the same way. The séance stays on the Exorcise screen on phone and on navigation.
  - Test: `e2e/seance.spec.ts` and `e2e/haunting.spec.ts` (changed cases), plus the full `bun run e2e`. Covers R5.1, R12.1, R12.6.
- [x] 16. [e2e] Screenshots.
  - At 1440 and 390, with the viewport set to the page height: before approval, mid-ritual and settled, written to `test-results/exorcism/`. Each shot asserts its phase and the room (séance, séance, lit) before it is taken.
  - Test: `e2e/exorcism-moment.spec.ts` (screenshot cases). Covers R1.5, R5.1, R5.5.

## 6. Done

- [x] 17. [manual] Look at the shots.
  - Open the six images: the fog band is behind the text, the seal sits clear of every figure, the ghost is legible and does not cross content, the settled card reads calm. Decide whether to add one to the README (`docs/screenshots/`) and the Devpost write-up by hand.
  - Test: none. Covers R1.5, R4.5, R7.2.
- [x] 18. [e2e] Full run.
  - `bun run test`, `bun run typecheck` and `bun run e2e` pass. The approval gate, the export 403s, `no-raw-money`, the provenance guard, the PDF and the axe scans are unchanged apart from the cases above.
  - Test: `e2e/exorcism-moment.spec.ts` with the full suite. Covers R12.1, R12.2, R12.3, R12.4, R12.5, R12.6.
