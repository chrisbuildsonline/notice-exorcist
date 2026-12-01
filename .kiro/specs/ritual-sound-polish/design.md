# Design: ritual-sound-polish

## Layout
```
apps/web/
  lib/sound.ts                              new: AudioLike, startWind, thud, rustle, ritualCues, scheduleCues,
                                            createSoundEngine, sound
  lib/sound.test.ts                         new [unit]
  components/SoundToggle.tsx                new, client component; readChoice, writeChoice, STORAGE_KEY
  components/SoundToggle.test.tsx           new [component]
  components/DraftWorkspace.tsx             schedules the ritual cues beside runRitual, cancels them with it
  components/NoticeRitual.tsx               unchanged (on the allowlist in case the ghost needs a class)
  lib/confirm.ts                            skip a repeated value; 409 already_confirmed
  lib/confirm-conflict.test.ts              new [integration]
  app/api/notices/[id]/confirm/route.ts     passes `confirmed` through on 409
  components/ConfirmForm.tsx                conflict alert, refresh, typed values kept
  components/ConfirmForm.conflict.test.tsx  new [component]
  app/api/specimens/route.ts                open=1 answers 303 to the notice
  app/api/specimens/open.test.ts            new [integration]
  components/EmptyInbox.tsx                 SpecimenPill `open` prop; the empty inbox sends open=1
  components/GhostGlyph.tsx                 unchanged unless task 11 finds an overlap
  app/globals.css                           skip link text colour; paper ghost start; phone padding if needed
  app/skip-link-contrast.test.ts            new [css]
  app/page.tsx                              toggle in the header; phone Upload in the Notices card
  app/notices/[id]/page.tsx                 toggle in the header; phone padding if needed
  app/notices/[id]/exorcise/page.tsx        toggle in the header; phone padding if needed
e2e/
  sound-and-polish.spec.ts                  new [e2e] [a11y]
```
The code agent writes only the non-test files above. The test agent writes only the seven test files. Everything else is a human step (section 9 and task 14).

## Why this shape
The synth functions take an `AudioLike` and an output node, so a test can pass a fake context and read the graph: node types, connections, every value set on every `AudioParam` and when. The engine is a factory with injected `make` and `watch`, so the same tests can check when a context is made and closed without a browser. The app instance `sound` lives at module scope, so it survives client navigation between the three pages (R1.8). The ritual already runs on timers from `lib/ritual.ts`; the cues are a second list of timers derived from the same constants, so sound cannot drift from the picture and the picture does not depend on sound.

## 1. The engine (`lib/sound.ts`)
```ts
export type AudioLike = Pick<AudioContext,
  'createGain' | 'createBiquadFilter' | 'createOscillator' | 'createBufferSource' | 'createBuffer' |
  'destination' | 'currentTime' | 'sampleRate' | 'state' | 'resume' | 'close'>;
export type CueKind = 'thud' | 'rustle';
export type Cue = { kind: CueKind; atMs: number };
export type SoundEngine = {
  enable(): void; disable(): void; isOn(): boolean; setReduced(reduced: boolean): void; cue(kind: CueKind): void;
};
export function createSoundEngine(deps: {
  make: () => AudioLike | null;                                  // null when the browser has no AudioContext
  watch: (onChange: (seance: boolean) => void) => () => void;   // calls onChange once at start, then on each change
  later?: (fn: () => void, ms: number) => unknown;              // setTimeout, injectable for tests
}): SoundEngine;
export const sound: SoundEngine;                                 // make: window.AudioContext; watch: seanceWatcher
```
- State: `on`, `reduced`, `seance`, `ctx | null`, `bus | null`, `wind | null`, `unwatch | null`, and a `cues` cancel set by `DraftWorkspace` through `scheduleCues`.
- `enable()`: if `on`, return. Set `on`. `ctx = make()`; if null, return (R1.4). `ctx.resume()`, `bus = ctx.createGain()` at 1, `bus.connect(ctx.destination)`. `unwatch = watch((s) => { seance = s; sync(); })`.
- `sync()`: wanted = `on && ctx && seance && !reduced`. Start the wind when wanted and none plays; stop it when not wanted (R2.6, R2.7, R2.8).
- `disable()`: if not `on`, return. Clear `on`. `unwatch()`. Cancel pending cues. Wind `stop()`. Bus: `cancelScheduledValues(now)`, `setValueAtTime(bus.gain.value, now)`, `linearRampToValueAtTime(0, now + 0.8)`. `later(() => ctx.close(), 850)`. Drop the references at once, so a fast `enable()` makes a new context while the old one closes.
- `cue(kind)`: when `on && ctx && bus`, call `thud(ctx, bus, ctx.currentTime)` or `rustle(...)`. Otherwise nothing.
- `seanceWatcher(onChange)`: one `MutationObserver` on `document.documentElement` with `{ childList: true, subtree: true, attributes: true, attributeFilter: ['data-exorcised'] }`. Each callback computes `!!document.querySelector('.haunt:not([data-exorcised])')` and calls `onChange` only when it changed. The `Haunt` component mounts and unmounts `.haunt` and sets `data-exorcised` at `leaving`, so the wind follows the room.
- `make` for the app: `() => (typeof window !== 'undefined' && window.AudioContext ? new window.AudioContext() : null)`. Nothing runs at import.

## 2. The sounds
```ts
export const WIND = { gain: 0.04, ceiling: 0.05, inS: 1.5, outS: 0.8, cutoffHz: 450, q: 0.7, swellHz: 0.08, swellDepthHz: 150 } as const;
export const THUD = { peak: 0.25, ceiling: 0.3, fromHz: 110, toHz: 45, attackS: 0.01, dropS: 0.2, decayS: 0.35, stopS: 0.4 } as const;
export const RUSTLE = { peak: 0.06, ceiling: 0.08, bandHz: 2800, q: 0.9, lengthS: 0.5 } as const;
export const GAIN_CEILING = 0.3;

export function noiseBuffer(ctx: AudioLike, seconds: number, seed: number): AudioBuffer; // mono, seeded LCG in [-1, 1]
export function startWind(ctx: AudioLike, out: AudioNode): { stop(): void };
export function thud(ctx: AudioLike, out: AudioNode, at: number): void;
export function rustle(ctx: AudioLike, out: AudioNode, at: number): void;
```
- Wind (R2.2 to R2.5): `source(loop, noise 2 s) → lowpass(450 Hz, Q .7) → gain → out`; `osc(sine, .08 Hz) → depth gain(150) → lowpass.frequency`. Gain: `setValueAtTime(0, t)`, `linearRampToValueAtTime(0.04, t + 1.5)`. `stop()`: `cancelScheduledValues(now)`, `setValueAtTime(gain.value, now)`, `linearRampToValueAtTime(0, now + 0.8)`, `source.stop(now + 0.8)`, `osc.stop(now + 0.8)`. The swell moves the cutoff, not the gain, so the loudness never passes 0.04 and the fade starts from silence.
- Thud (R3.1): a sine dropping from 110 to 45 Hz with a 10 ms attack and an exponential decay to 0.0001 by 0.35 s. Low and short, like wax pressed by a stamp. Exponential ramps never target 0 (they cannot), hence 0.0001.
- Rustle (R3.2): band-passed noise at 2800 Hz, a 30 ms rise to 0.06, a fall to 0.025 at 0.18 s and to 0 at 0.45 s. Dry paper, quieter than the thud.
- Noise (R3.4): `x = (x * 1664525 + 1013904223) >>> 0`, sample `x / 2147483648 - 1`. Fixed seeds per sound. This is sample data, not money; no `decimal.js` concern applies.
- A modulation gain (the 150 Hz depth) feeds an `AudioParam`. The ceilings in R3.3 apply to sound gains only, which the fake tells apart by what each node is connected to.

## 3. The ritual cues
```ts
export const SEAL_DELAY_MS = 300;   // .ritual-seal: calc(var(--i) * var(--stagger) + 300ms)
export const STAMP_LAND_MS = 308;   // 55% of the 560ms ritual-stamp, when the seal reaches the paper
export function ritualCues(r: Pick<Ritual, 'lines' | 'count' | 'sealed'>, reduced: boolean): Cue[];
export function scheduleCues(cues: Cue[], play: (k: CueKind) => void, later = setTimeout, clear = clearTimeout): () => void;
```
- With motion: a thud per sealed line at `index × STAGGER_MS + 608`, and, when `sealed > 0`, a rustle at `timeline(count, sealed).leaving`. For a notice of 3 lines with only the first sealed (index 0), that is a thud at 608 ms and a rustle at 2 × 260 + 900 + 500 = 1920 ms.
- With reduced motion: a single thud at 0 when `sealed > 0` (R4.4). The end state is shown at once, so the one thud marks it.
- `sound.test.ts` reads `globals.css` and checks that the `.ritual-seal` delay is `+ 300ms`, `ritual-stamp` is 560ms and its 55% keyframe is the first at `scale(.92)`, so a CSS change that moves the seal fails the test.

### In `DraftWorkspace.tsx`
```ts
const cancelCues = useRef<() => void>(() => {});
function startRitual() {
  cancelRun.current(); cancelCues.current();
  if (!notice) return;
  cancelRun.current = runRitual(notice.ritual.count, notice.ritual.sealed, reduced, setRun);
  cancelCues.current = scheduleCues(ritualCues(notice.ritual, reduced), (k) => sound.cue(k));
  if (card.current) revealGently(card.current, reduced);
}
function stopRitual() { cancelRun.current(); cancelCues.current(); setRun('done'); }
// and the unmount effect cancels both
```
Nothing else in the component changes. The cues are always scheduled; `sound.cue` is a no-op while off, so the component does not need to know the choice, and the ritual's phases are the same with sound on or off (R4.10).

## 4. The toggle (`components/SoundToggle.tsx`)
```ts
export const STORAGE_KEY = 'ritual-sound';
export function readChoice(s: Pick<Storage, 'getItem'> | null | undefined): boolean;      // true only for 'on'; throws -> false
export function writeChoice(s: Pick<Storage, 'setItem' | 'removeItem'> | null | undefined, on: boolean): void; // throws ignored
export function SoundToggle(props: { engine?: SoundEngine }): JSX.Element;                // engine defaults to `sound`
```
- State `on`, starting `false` on the server and in the first client render (R5.2). An effect after mount sets it to `readChoice(window.localStorage)`.
- When the stored choice is on and the engine is not on, the effect adds one `pointerdown` and one `keydown` listener on `window` (capture, once). The first event whose target is not inside the toggle calls `engine.enable()` and removes both. A press on the toggle first turns it off (R5.5).
- Click: `next = !on`; `setOn(next)`; `writeChoice(localStorage, next)`; `next ? engine.enable() : engine.disable()`.
- `useReducedMotion()` feeds `engine.setReduced` in an effect (R5.6).
- Markup:
  ```tsx
  <button type="button" aria-pressed={on} title={on ? 'Ritual sound is on' : 'Ritual sound is off'}
    className="inline-flex h-11 items-center gap-2 rounded-full px-3 text-body font-medium text-text-secondary transition duration-120 hover:bg-surface-muted">
    <SpeakerIcon muted={!on} /> Ritual sound
  </button>
  ```
  (Shown to fix the structure and the tokens; the build writes the final code.) The visible text `Ritual sound` is the whole accessible name and never changes, so there is no `aria-label` (WCAG 2.5.3). The state is `aria-pressed`, the icon and the `title` (R5.2). `text-secondary` is 7.1:1 on `canvas` lit and `seance-text-secondary` is above 4.5:1 on the fogged séance canvas (DESIGN.md 2.1), so R5.9 holds through the existing swap with no `seance:` class.
- `export function SpeakerIcon({ muted }: { muted: boolean })`: an 18×18 `<svg aria-hidden="true">` with `stroke="currentColor"`, a speaker body, and either two sound waves (`muted={false}`, `data-sound-icon="on"`) or a cross (`muted`, `data-sound-icon="off"`). No `<title>` and no text inside, so the button's text content stays `Ritual sound`. Exported so the component test can render both states in static markup.
- Placement: each page header is `flex h-16 items-center justify-between`. The notice page and the Exorcise page already have that; the inbox header gets `justify-between`. The toggle is the header's last child.
- The test can pass a fake engine through `engine`, so `SoundToggle.test.tsx` can render the markup and call `readChoice`, `writeChoice` and an engine from `createSoundEngine` with a fake `make`, with no DOM.

## 5. Confirm conflict
### `lib/confirm.ts`
```ts
export type ConfirmResult =
  | { ok: true }
  | { ok: false; status: 400 | 404 | 409; error: string; path?: string; confirmed?: { value: string; prov: 'stated'; source: string } };

const stored = new Map(confirmationsFor(noticeId).map((c) => [c.path, c.value]));
for (const c of values) {
  const prior = stored.get(c.path);
  if (prior !== undefined) {
    const checked = checkConfirmValue(fieldKind(c.path), c.value);
    if (checked.ok && checked.value === prior) continue;                       // R6.2: a double submit is a no-op
    const leaf = leafAt(current, c.path);
    return { ok: false, status: 409, error: 'already_confirmed', path: c.path,
             confirmed: { value: prior, prov: 'stated', source: leaf?.prov.source ?? 'confirmed by you' } }; // R6.3, R6.4
  }
  // ...the existing not_flagged, 400 and schema checks, unchanged
}
```
- `current` already has the confirmations applied, so `leaf.prov.source` already ends with ` · confirmed by you`.
- A skipped total is not in `clean`, so the total-name loop does not re-add its name (R6.9).
- If `clean` is empty after the loop, skip the transaction and return `{ ok: true }` (R6.7).
- Comparison is by string after `checkConfirmValue`, the same normal form that is stored. `44.5` and `44.50` are the same value; `$44.50` too. No arithmetic.

### The route
`if (!r.ok) return Response.json({ error: r.error, path: r.path, ...(r.confirmed ? { confirmed: r.confirmed } : {}) }, { status: r.status });`. `confirmed` carries `prov` and `source`, so `sourced()` and `no-model-math.md` are satisfied even though `confirmed` is not a money key.

### `ConfirmForm.tsx`
- `sendConfirmation` returns `{ ok: false; error: string; refresh?: boolean; conflict?: { path: string; label: string; confirmed: string } }`. 409 `already_confirmed` and 409 `not_flagged` set `refresh: true` with the R7.2 and R7.3 texts. The `{title}` is a new fifth argument after `post`, with a default of `'Confirm values'`, so the existing calls `sendConfirmation(id, values, flags, post)` keep working.
- `export function conflictMessage(label: string, value: string, title: string): string` holds the R7.2 text, so the component test can check it exactly.
- The component keeps `typed: Record<string, string>`, set from the form data on each submit. Each input gets `key={f.path}` and `defaultValue={typed[f.path] ?? f.read ?? ''}`. After `router.refresh()` the server sends the new `flags`; the field that was confirmed elsewhere is gone, and each remaining field keeps its typed value (R7.5).
- On `r.refresh`: `setError(r.error)`, then `router.refresh()`. This sits in `export function afterSend(r, router, setError)`, which the component calls after `sendConfirmation`, so the component test can check the refresh with a fake router. The `role=alert` paragraph already exists; it now also clears on any field change (R7.6).
- `export function ConfirmFields(props: { flags; typed; error; fieldErrors; title; busy; id; onSubmit?; onFieldChange? })` is the markup of the form, used by `ConfirmForm`. `id` is the prefix of the input ids (`useId()` in `ConfirmForm`). The two handlers are optional, so the component test can render it with the data props alone. The test renders it with typed values and an error to check R7.4, R7.5 and R7.7 in static markup.
- `LinePanel.tsx` also renders `ConfirmForm` with a line's flags. It needs no change: it passes `noticeId` and `flags`, and `title` keeps its default.

## 6. Skip link
```css
.skip-link { ...; background:var(--color-ink); color:var(--color-surface); ... }
```
Lit: `#fff` on `#14161c`, 18.1:1. Séance: `#17132b` on `#f3f0ff`, 16.1:1. Both are registered colours, so the link fades with the room like every other token. `skip-link-contrast.test.ts` parses `globals.css`: the `.skip-link` rule's `background` and `color` variables, their lit values from `@theme static`, their séance values from the `:root:has(.haunt:not([data-exorcised]))` block and the `--seance-*` values in `:root`, and the WCAG 2.x contrast of each pair. `SkipLink.test.tsx` checks position, transform, height and z-index only, so it still passes.

## 7. Phone layout
### Bottom padding
Measured from the classes today, at 390 with no safe-area inset:

| Page | Padding | Thumb bar |
|---|---|---|
| Inbox | `pb-32`, 128px | 24 + 56 + 16 = 96px |
| Notice | `pb-40`, 160px | 24 + 56 + 8 + 18 (one-line reason) + 16 = 122px; 140px with a two-line reason |
| Exorcise | `pb-[200px]` | 24 + the bar approval check + 8 + the bar export pill with its helper line + 12; not known from the classes |

The e2e test decides. For each page that fails, the build sets its phone padding to the measured bar height plus 24px, rounded up to a multiple of 8, with `env(safe-area-inset-bottom)` added: `pb-[calc(Npx+env(safe-area-inset-bottom))] md:pb-16`. The bars stay `fixed`; making them `sticky` would move `Try a specimen` out of its DOM place in the header, which keeps its Tab order (exorcism-flow F19).

### Upload on the phone inbox
In `app/page.tsx`, the Notices card header becomes a row: the `Notices` label on the left and, only with notices, `<UploadButton className={`${PILL} ${WHITE} inline-flex h-11 md:hidden`}><UploadIcon />Upload a notice</UploadButton>` on the right. Same component and file input as the header's upload, so there is one upload path. Secondary style, so `inkPills` still finds only `Try a specimen`.

### Ghost and status pills
- The paper ghost: `.ritual-ghost` sits at `right:24px` (desktop `44px`) and its peel starts at `translateY(34px) scale(.7, .12)` from `bottom:calc(100% - 20px)`, so between about 3% and 25% of its animation it lies on the ritual card's status pill at the top right. Fix in `globals.css`: anchor it left of the pill, `left:calc(50% - 38px); right:auto` (desktop `left:calc(50% - 48px)`), centred on the card. The keyframes keep their transforms, so it still floats up and left. The card has `overflow-x:clip` with a 12px margin, so a centred ghost cannot cause sideways scroll.
- The ghost glyph: the 24px logo shares its header row with nothing but the new toggle, and the 96px hero glyph sits above the empty inbox's headline. No overlap is expected. The e2e check covers every screen at both viewports; `GhostGlyph.tsx` changes only if it fails.
- The e2e check for the paper ghost pauses the ghost's CSS animation from the test (`document.getAnimations()`, `currentTime`) at 0, 5, 10, 15, 20, 25, 50, 75 and 100% and compares its box with `[data-testid=ritual-pill]`, skipping frames where its computed opacity is 0. Test code may drive animations; app code may not.

## 8. Try a specimen opens the notice
### The route
```ts
const open = form?.get('open') === '1';
// reuse branch unchanged: it already answers 303 to the reused or restarted notice
const filed = fileSpecimen(specimen);
if (!filed) return Response.json({ error: 'unknown_specimen' }, { status: 404 });
await filed.settled;
return new Response(null, { status: 303, headers: { location: open ? `/notices/${filed.id}` : '/' } });
```
`fileSpecimen` returns `fileNotice`'s `{ id, settled }`. The reading is settled before the redirect, so the notice page opens with its figures, not "Reading the notice…".

### The form
`TrySpecimen` gets `open?: boolean` and renders `<input type="hidden" name="open" value="1"/>` after the `reuse` input when set. `SpecimenPill` gets `open?: boolean` and passes it. `EmptyInbox` renders `<SpecimenPill open />`. `app/page.tsx` renders `<SpecimenPill />` for the inbox with notices, unchanged. The `reuse` input and the form's `action` and `method` stay as they are, so `EmptyInbox.test.tsx` still matches.

## 9. Changes outside the allowlists (human, task 14)
- `apps/web/components/ConfirmForm.test.tsx`, case "treats 409 already confirmed as success": `not_flagged` is now an error with `refresh: true` (R7.3). Change the expectation to that result.
- `e2e/empty-inbox.spec.ts`, the keyboard check: after `a:Skip to main content` the next stop is now `button:Ritual sound`, then `button:Try a specimen`.
- `e2e/specimen-button.spec.ts`, the 390 Tab check: the stops become `['Skip to main content', 'Ritual sound', 'computed', 'Try a specimen']`. If a test in that file starts from an empty inbox and expects `/`, it now lands on the notice.
- `e2e/keyboard.spec.ts`, "inbox to notice": the Tab stops from the top include the toggle after the skip link and the logo link.
- `e2e/demo.spec.ts`, step "When I try a specimen": from the empty inbox the press now opens the notice. Check the notice there, then go back to the inbox for the at-stake figure, or drop the inbox step.
- `e2e/local-mode.spec.ts`: the same, after `Try a specimen` the page is the notice, not the inbox row.
- `e2e/served.docker.ts` already handles both answers (`location === '/'` or a notice); check it still passes.
- Any other test that presses `Try a specimen` on an empty inbox and expects the inbox gets the same change. Tests that post to `/api/specimens` directly send no `open` and are not affected.
- `README.md` Run it, step 1: "Press Try a specimen, then open the CBP Form 29 notice" becomes "Press Try a specimen; the CBP Form 29 notice opens". A line on the optional ritual sound, off by default, made in the browser with no audio files. Add `ritual-sound-polish` to the spec list and update the feature, ticked and open counts (`test/writeup.test.ts` recounts them).
- `docs/DEVPOST.md`: the same notes.
- `design/DESIGN.md`: section 4, a "Sound toggle" entry (ghost button, 44px, visible text `Ritual sound` as the whole name, state in `aria-pressed`, the speaker icon and the `title`, off by default); section 3.3, the three sounds and when they play, with reduced motion; section 3.2, the skip link text takes `surface`; section 3.3, the paper ghost starts at the card's centre; section 5.1, the phone Upload in the Notices card and Try a specimen opening the notice from the empty inbox; section 4 Confirm form, the conflict alert. Section 6 "Not done if": a sound that plays before the user turns it on, an `AudioContext` before a gesture, a sticky bar over content.

## 10. Decisions
1. Web Audio synthesis, not files. No asset to load, nothing on the network, and the graph is testable.
2. Off by default and opt-in. Unexpected sound is an accessibility problem (WCAG 1.4.2); the toggle is the only way to start it.
3. The context is made only in a gesture. Browsers start a context made outside one as suspended; making it in the click avoids that and keeps the promise of R1.2.
4. The wind follows the séance through a `MutationObserver` in the engine, not through each page. The pages need no wiring beyond the toggle, and a lit screen without a toggle (the enter page) still stops the wind.
5. Reduced motion turns off the wind, the one sound that is ambience. The thud stays as a single marker of the end state, as asked.
6. The thud lands at the seal's impact (55% of the stamp), not at its start, because that is when the picture shows wax meeting paper.
7. A confirm conflict saves nothing, as before. Saving the other values silently would hide the conflict; the user sees what was confirmed and presses again.
