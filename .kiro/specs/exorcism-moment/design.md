# Design: exorcism-moment

This file says where F22 lives in the code and how it is tested. It adds no visual value: every value comes from `design/DESIGN.md` (3.1 The exorcism, 3.2 The exorcism lights the room, 5.4, and the F22 section task 1 adds).

## Layout
```
design/DESIGN.md                    F22 tokens (seal wax, seal text, ghost paper), the ritual rules,
                                    "Not done if" items; 3.1 and 3.2 amended (room lights as the ghost leaves)
.kiro/steering/design-spooky.md     agrees with DESIGN.md
apps/web/
  app/
    globals.css                     --seal-*, --ghost-paper-* tokens; the ritual block, marked
                                    /* ritual */ ... /* /ritual */: keyframes, per-line delays from --i and --n,
                                    the reduced-motion override
    ritual-css.test.ts              [css] keyframes, tokens, reduced-motion override, durations equal ritual.ts
    a11y-contrast.test.ts           seal text on every wax stop; ghost ink on ghost paper (in the séance and lit)
  lib/
    ritual.ts                       pure model: buildRitual(lines, total) and the timing constants
    ritual.test.ts                  [unit]
    assess.ts                       carries the engine's signed difference per line (task 2, if absent)
  components/
    NoticeRitual.tsx                the card; renders the phase set by DraftWorkspace
    NoticeRitual.test.tsx           [unit] render test
    Figure.tsx                      exports figureAmount(): money text, provenance required
    Figure.test.tsx                 figureAmount throws without prov or source
    DraftWorkspace.tsx              owns the phase, the timers and the generation guard
    DraftWorkspace.test.tsx         [unit] phase machine with fake timers
    useReducedMotion.ts             reused
  app/notices/.../exorcise/page.tsx passes the lines, the title and the total to DraftWorkspace (server data)
e2e/
  exorcism-moment.spec.ts           the ritual at both viewports, reduced motion, cancel, reload, axe, shots
  seance.spec.ts, haunting.spec.ts  wait for the ritual's end (changed, task 15)
```

## Key decisions

### A pure model, and a card that only draws it
`apps/web/lib/ritual.ts` takes the assessed lines and the engine's total difference and returns what the card draws. It does no arithmetic:

```ts
type RitualLine = {
  id: string;
  label: string;
  state: 'matches' | 'disagrees' | 'unsupported' | 'confirm';
  stated: Money;                 // value + prov 'stated' + source
  computed?: Money;              // disagreeing lines only, prov 'computed'
  difference?: Money;            // engine's absolute difference, prov 'computed'
  direction?: 'over' | 'under';  // from the engine's signed difference
  seal: boolean;                 // state === 'disagrees'
  check: boolean;                // state === 'matches'
  index: number;                 // --i
};
type Ritual = { lines: RitualLine[]; count: number /* --n */; sealed: number; total: Money | null };
```

- `seal` is true only for `disagrees`. `check` is true only for `matches`. `unsupported` and `confirm` get neither (R3.6).
- `direction` comes from the sign the engine returned. If `assess.ts` has only the absolute difference, task 2 adds the signed one there, from the engine. The component never compares or subtracts figures. Rejected: comparing the two decimal strings in the model. It is arithmetic on money, and `no-model-math.md` keeps that in `duty-engine`.
- `total` is the engine's computed difference, passed through. `sealed` is a count of lines, not money.
- A missing `prov` or `source` on any figure makes `buildRitual` throw, so a figure with no provenance cannot reach the card (R7.6).

The timing constants live here and nowhere else in JS:

```ts
export const STAGGER_MS = 260;   // between line starts
export const LINE_MS = 900;      // one line's whole verify (fog clear, settle or seal)
export const GHOST_MS = 1800;    // the ghost's float; the room fade starts at its departure
export const ROOM_MS = 900;      // = `calm`
export const timeline = (n: number) => ({ playing: ..., leaving: ..., settled: ... });
```

`timeline(n)` returns the offsets at which the phase changes: `leaving` at `(n − 1) × STAGGER_MS + LINE_MS + GHOST_PEEL_MS`, `settled` at `leaving + ROOM_MS`. With no sealed line there is no ghost, and `leaving` starts when the last line ends. `ritual-css.test.ts` reads the same numbers from `globals.css` (R9.3).

### The phase machine lives in `DraftWorkspace`
`DraftWorkspace.tsx` already has the pieces: `approve()` with a `generation` guard, `withdraw()`, `onSaved()`, `exorcisms` (the count of accepted approvals) and `<Haunt exorcised={approved} />`. F22 adds one state, `phase`, and one timer set:

- `phase` starts as `settled` when the stored draft is approved, else `haunted` (R2.6). It is computed from the server data on the first render, so the server HTML and the first client render agree (R9.5).
- In `approve()`, after the server accepts and the generation still matches, `startRitual()` runs. With reduced motion it sets `settled` and returns. Otherwise it sets `playing` and starts two `setTimeout`s from `timeline(n)`: `leaving`, then `settled`.
- `withdraw()` and `onSaved()` call `cancelRitual()`: clear both timers, set `haunted`. Because `withdraw()` already bumps `generation`, a late answer cannot start a ritual (R2.7).
- A `useEffect` cleanup clears the timers on unmount (navigating away).
- `<Haunt exorcised={phase === 'leaving' || phase === 'settled'} />` replaces `exorcised={approved}`. The existing token fade then runs in the `leaving` phase and lasts 900ms. Nothing else in the séance block changes.
- `approved`, `ExportPill` and the approval gate keep following the draft state, not the phase (R6.4).
- The ritual card gets `key={exorcisms}`, so a second approval remounts it and replays the CSS from the start (R2.5, R6.5).

Rejected: deriving the phase from CSS `animationend` events. They do not fire with reduced motion, can fire twice, and make the end state depend on the browser. Rejected: one long `@keyframes` timeline for the whole ritual. The ghost, the room and the lines have different owners, and a timer-driven phase is easy to cancel and to test with fake timers.

### The card
`NoticeRitual.tsx` renders `data-ritual={phase}` on the card and `style={{ '--n': count }}`; each line sets `style={{ '--i': index }}`. CSS does the rest:

```
<section aria-label="The notice" data-ritual="haunted" style="--n:5">
  header: <h2>The notice</h2> title · notice pill
  <ul>
    <li data-state="disagrees" style="--i:2">
      <span class="ritual-fog" />                       fog band, behind the text
      <span class="label">Mug lids</span>               one line, ellipsis, title attribute
      <Figure stated /> <Figure computed />  <StatusPill />
      <span class="sr-only">Mismatch, $547.20 over</span>
      <span class="ritual-slot" aria-hidden><span class="ritual-seal">$547.20 over</span></span>
    </li>
  </ul>
  {phase === 'settled' && <p role="status">2 lines sealed into the reply · difference <Figure computed /></p>}
  {ghost && <span class="ritual-ghost" aria-hidden>$852.25 exorcised</span>}
</section>
```

- **Fog band:** a pseudo-layer behind the line's text with `seance-fog`. It is behind the text by stacking, like the paper fog in DESIGN.md 3, so it never lowers contrast. Its clear is a `translateX` plus `opacity` keyframe with `animation-delay: calc(var(--i) * var(--stagger))`. In `haunted` it is drawn at rest; in `settled` it is `display: none`.
- **Match:** a `filter: blur()` to none on the text and a stroke-dashoffset draw on the check, same delay.
- **Seal:** `transform: scale() rotate()` from large and turned to rest, with a small overshoot, in its own slot at the right (`.ritual-slot`, a fixed-width grid column that holds no text). The slot is part of the row grid, so the seal cannot overlap a figure: the figures are in other columns. On phone the slot stays at the right edge and the figures wrap in the remaining width. Seal amount and direction word are drawn through `figureAmount` (below).
- **Ghost:** rendered only in `leaving`, positioned at the card's top edge, translating up and away and fading. It is `position: absolute` and sits inside a wrapper with `overflow: clip` on the horizontal axis only at the page level (`overflow-x: clip` on the card's container), so it can never widen the page at 390px. It is removed by the `settled` phase, which is the timer that follows its animation, not by an event.
- **Summary:** rendered only in `settled`, with `role=status`, so the screen reader hears it once. Its figure is a `<Figure value=total prov=computed>`.

### Accessible text and the helper in `Figure.tsx`
`Figure.tsx` already has `figureText` (print text, throws without provenance) and the private `money`. F22 adds a sibling:

```ts
/** "$547.20": the amount only, for decoration. Same rule as <Figure>: no prov, no number. */
export function figureAmount({ value, prov, source }: Pick<FigureProps, 'value' | 'prov' | 'source'>): string
```

It throws on a missing `prov` or `source`, always (not only in dev), because it renders into `aria-hidden` and `sr-only` text where an empty fallback would hide the error. The seal, the ghost and the screen-reader text all call it, so the `no-raw-money` test (which allows money only in `Figure.tsx`) still holds with no exception. `Figure.test.tsx` covers it.

Each line's accessible text names its state: `Verified`, `Mismatch, $547.20 over`, `Not checked`. The seal and the ghost are `aria-hidden`, so a screen reader hears the state once, from the text, and the decoration adds nothing it needs.

### Tokens
DESIGN.md gets three groups, defined once in `globals.css`:
- `--seal-wax-*`: a deep red radial gradient (highlight, body, rim stops) and an edge, a cool red that is not the `haunt` ember.
- `--seal-ink`: a cream text colour, checked at 4.5:1 or more on every wax stop, including the lightest stop.
- `--ghost-paper`, `--ghost-paper-edge`, `--ghost-ink`: paper that reads on the séance canvas and on the lit page, with its computed contrast.

The seal and ghost are the same in the séance and in the light theme, so they need no `--seance-*` stand-ins. `a11y-contrast.test.ts` gets the new pairs.

### Room timing: one flag, moved
`globals.css` already fades every token over 900ms when `.haunt[data-exorcised]` appears (the séance block, and `@property` registered colours). F22 changes only when the attribute is set. That is why the room can light "as the ghost leaves" with no new CSS for the fade: the `leaving` phase sets `data-exorcised`, and the 900ms is the existing transition. `timeline(n)` ends `settled` exactly `ROOM_MS` after that, so the summary and the `✓ At peace` pill appear when the room has finished lighting.

### Reduced motion
Two layers, as in `seance-theme` and `haunting-ux`:
1. `DraftWorkspace` branches on `useReducedMotion()` in `startRitual()`: straight to `settled`, no timers, and the ghost is never rendered.
2. `globals.css` has `@media (prefers-reduced-motion: reduce)` setting `animation: none` and `transition: none` on every `ritual-*` rule, and the `settled` rules draw the end state statically (check drawn, seal at rest, fog `display: none`).

Both hold (R8.3). The end state is the same markup in both paths, so `settled` is tested once.

### Existing tests that change
`e2e/seance.spec.ts` and `e2e/haunting.spec.ts` assert the room is lit right after the tick. They change to wait for `[data-ritual="settled"]` first (with reduced motion they get it at once). The assertions on the lit values are unchanged. Other specs that tick and then assert are checked with a grep for `data-exorcised` and `seance-canvas` and fixed the same way if they fail; this is task 15.

### Tests
- `apps/web/lib/ritual.test.ts` [unit]: which lines get a seal (only `disagrees`), which get a check (only `matches`), direction `over`/`under` from the engine's sign, `total` passed through untouched, `sealed` equals the number of disagreeing lines, `unsupported` and `confirm` get neither, `--i` indices are 0..n−1 in notice order, a missing `prov` or `source` throws, `timeline(n)` offsets and the no-ghost case.
- `apps/web/components/NoticeRitual.test.tsx` [unit]: seal count equals disagreeing lines in `settled`; none in `haunted`; seals and ghost are `aria-hidden`; each line has the state text; every figure is a `<Figure>` with its tag (`stated`, `computed`); the label has the ellipsis class and a `title`; the summary has `role=status` and exists only in `settled`; the ghost exists only in `leaving`; the pill reads `! Haunted · n` then `✓ At peace`; the banned words (`refund`, `credit`, `recovered`) never appear.
- `apps/web/components/Figure.test.tsx` [unit]: `figureAmount` formats like `<Figure>` and throws without `prov` or `source`.
- `apps/web/components/DraftWorkspace.test.tsx` [unit]: with fake timers, the phase goes `haunted`, `playing`, `leaving`, `settled` at the `timeline(n)` offsets; `data-exorcised` is set only at `leaving`; an untick or an edit cancels it; a stale approval answer does not start it; a second approval replays; an approved initial draft starts `settled`; reduced motion goes straight to `settled`.
- `apps/web/app/ritual-css.test.ts` [css]: the keyframes exist (fog clear, settle, check draw, seal stamp, ghost float); delays use `calc(var(--i) * …)`; only `opacity`, `transform`, `filter` and `stroke-dashoffset` animate; `--seal-*` and `--ghost-paper-*` equal DESIGN.md; the reduced-motion block disables every ritual animation; the CSS durations equal `STAGGER_MS`, `LINE_MS`, `GHOST_MS`, `ROOM_MS`; no `requestAnimationFrame` or `.animate(` in the ritual files (with `no-js-animation.test.ts`).
- `apps/web/app/a11y-contrast.test.ts` [unit]: seal text on every wax stop, ghost ink on ghost paper, the fogged line (4.5:1).
- `e2e/exorcism-moment.spec.ts` [e2e] [a11y], on the demo Form 29:
  - at 1440 and 390: before approval, the card is above the Approve card (desktop) or after the draft and above the sticky bar (phone), the fog is drawn, the room is the séance; tick; the room is still the séance while lines verify; the phase goes to `leaving`, then `settled`; the seal count equals the disagreeing lines; the ghost appears and is removed; the room is lit only after `leaving` starts; the summary line and `✓ At peace` show; seals' boxes do not intersect any figure's box, sampled during and after; no horizontal overflow, sampled during the ritual; axe passes before, mid-ritual and settled.
  - untick mid-ritual: back to `haunted`, the séance returns; edit after settled: same; reload of an approved draft: `settled` at once, `getAnimations()` empty; a second approval replays.
  - reduced motion: tick; `settled` at once; seals, checks, summary, lit room; `document.getAnimations()` empty.
  - screenshots at both viewports: before, mid-ritual and settled, into `test-results/exorcism/`. The viewport is set to the page height (DESIGN.md 3.2 Full height).
  - the 403 gates are untouched; export is enabled while the ritual plays.

## Not in scope
- Changes to the engine, extraction, the draft builder, the approval gate, the PDF or the eval figures.
- A ritual anywhere but the Exorcise screen.
- Sound, replay controls, or a seal in the PDF.
