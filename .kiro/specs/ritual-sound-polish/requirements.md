# Requirements: ritual-sound-polish

App: `apps/web`. Feature F28. Part A adds an optional ritual sound, off by default, made in the browser with the Web Audio API. Part B fixes four points from the last jury review that are still wrong in the code: a confirm conflict that drops typed values, the skip link in the séance, the phone layout, and Try a specimen on the empty inbox.

## Status: planned
Today the app makes no sound. On the confirm form, a 409 `not_flagged` from `POST /api/notices/[id]/confirm` counts as saved (`sendConfirmation` in `ConfirmForm.tsx`), although the server saved nothing, so the other values the user typed are dropped without a word. The skip link is `background:var(--color-ink); color:#fff`, and in the séance `--color-ink` becomes `#f3f0ff`, so white text sits on a near-white pill. On a 390 wide inbox with notices, Upload is only in the `Add a notice` card at the end of the page. The paper ghost on the Exorcise screen starts its peel at `translateY(34px)` from `bottom:calc(100% - 20px)`, so while it fades in it covers the ritual card's status pill. Try a specimen on the empty inbox files the specimen and answers 303 to `/`, so the user lands back on the inbox.

This spec changes no duty or fee figure, no engine rule, no extraction schema, no draft rule and no approval rule. `packages/*` are not changed. No dependency is added.

## Terms
- Séance: the state in which an element matching `.haunt:not([data-exorcised])` is in the document (`design/DESIGN.md` 3.2).
- Sound on: the user's choice, stored as `localStorage['ritual-sound'] === 'on'`. Any other value, a missing key or a storage error means off.
- Context: the one `AudioContext` the app makes, owned by the sound engine (R1).
- AudioLike: the part of the `AudioContext` API that `lib/sound.ts` uses (design 2). A test passes a fake that records every node, connection, parameter value and time.
- Bus: one `GainNode` at gain 1 between every sound and `destination`. It is not a boost; it is the one place that turning sound off fades.
- Sound gain: a `GainNode` whose output goes to an audio node. A modulation gain feeds an `AudioParam` instead (the wind's swell depth) and is not a sound gain.
- Gesture: a `click`, `pointerdown` or `keydown` event from the user.
- Cue: one sound in the ritual, `{ kind: 'thud' | 'rustle', atMs }`, with `atMs` counted from the moment the server accepted the approval.
- Thumb bar: the fixed bottom bar on a phone (`data-testid="thumb-bar"`) of the inbox, the notice page and the Exorcise page.
- Viewport pair: 1440×900 and 390×844.
- Serious violation: an axe-core result with impact `serious` or `critical`.

## Requirements

### R1. The sound engine and its context
1. `createSoundEngine(deps)` in `apps/web/lib/sound.ts` SHALL return an engine with `enable()`, `disable()`, `isOn()`, `setReduced(reduced)` and `cue(kind)`. The app uses one instance, `sound`, made at module load with no context.
2. THE engine SHALL make no context until `enable()` is called. Importing `lib/sound.ts`, rendering any page, reading the stored choice and calling `cue()` while off SHALL make none.
3. `enable()` SHALL make the context once (or again after a `disable()`), call `resume()` on it, connect the bus to `destination` and start watching for the séance (R2.1).
4. IF `window.AudioContext` is missing, THEN `enable()` SHALL make no sound and throw nothing, and the toggle SHALL still store the choice.
5. `disable()` SHALL, at the moment it is called: cancel every pending ritual cue, stop watching for the séance, start no new node, and ramp the bus from its current value to 0 over 0.8 s. IT SHALL call `close()` on the context once the ramp has ended, within 0.9 s of the call. After `disable()`, no node from that context is audible past 0.8 s.
6. `cue(kind)` SHALL play the sound at the context's current time when the engine is on and has a context, and SHALL do nothing otherwise.
7. `enable()` and `disable()` SHALL be idempotent: a second call in a row changes nothing and makes no second context.
8. THE engine SHALL keep its state across client navigations between the inbox, the notice page and the Exorcise page. Unmounting a toggle SHALL NOT turn sound off.
9. `lib/sound.ts` SHALL use only the Web Audio API: no audio file, no `fetch`, no `new Audio(`, no `decodeAudioData`, and no import other than `./ritual`. No dependency is added to any `package.json`.
10. `lib/sound.ts` and every file changed for sound SHALL contain no `requestAnimationFrame` and no `.animate(` call (`apps/web/no-js-animation.test.ts`). Timing uses `AudioParam` ramps on the audio clock and `setTimeout`.
11. THE sound code SHALL show, compute and change no figure. It reads only line indexes, the line count and the sealed count from the ritual.

### R2. The wind
1. WHILE sound is on, the séance is present and reduced motion is off, THE engine SHALL play the wind. It SHALL watch the document with one `MutationObserver` (child list, subtree, and the `data-exorcised` attribute) and check `document.querySelector('.haunt:not([data-exorcised])')`.
2. `startWind(ctx, out)` SHALL build: an `AudioBufferSourceNode` with `loop = true` over a 2 s mono noise buffer, then a `BiquadFilterNode` of type `lowpass` at 450 Hz with Q 0.7, then a sound gain, then `out`.
3. THE swell SHALL be an `OscillatorNode` of type `sine` at 0.08 Hz, through a modulation gain of 150, into the filter's `frequency`. The cutoff moves between 300 and 600 Hz over 12.5 s.
4. THE wind's sound gain SHALL be set to 0 at the start time and ramp linearly to 0.04 at the start time + 1.5 s. Its ceiling is 0.05: no value set on it is above 0.05.
5. `stop()` on the wind SHALL cancel scheduled values, hold the current value, ramp linearly to 0 over 0.8 s, and stop the source and the oscillator at the end of the ramp.
6. WHEN the séance ends (the room lights at the ritual's `leaving`, or the user navigates to a lit screen), THE wind SHALL stop as in R2.5. WHEN the séance comes back, a new wind SHALL start as in R2.4.
7. WHEN reduced motion is on, THE wind SHALL not start, and a wind that is playing SHALL stop as in R2.5. `setReduced` follows the setting live.
8. AT most one wind SHALL play at a time.

### R3. The thud and the rustle
1. `thud(ctx, out, at)` SHALL build an `OscillatorNode` of type `sine` into a sound gain into `out`. Frequency: 110 Hz at `at`, exponential ramp to 45 Hz at `at + 0.2`. Gain: 0.0001 at `at`, linear ramp to 0.25 at `at + 0.01`, exponential ramp to 0.0001 at `at + 0.35`. Start at `at`, stop at `at + 0.4`. Ceiling 0.3.
2. `rustle(ctx, out, at)` SHALL build an `AudioBufferSourceNode` with `loop = false` over a 0.5 s noise buffer, a `BiquadFilterNode` of type `bandpass` at 2800 Hz with Q 0.9, and a sound gain into `out`. Gain: 0 at `at`, linear ramps to 0.06 at `at + 0.03`, to 0.025 at `at + 0.18` and to 0 at `at + 0.45`. Start at `at`, stop at `at + 0.5`. Ceiling 0.08.
3. EVERY sound gain in the app SHALL stay at or below 0.3, and the bus at or below 1.
4. NOISE buffers SHALL be filled from a fixed seed, so the same call gives the same samples.

### R4. The ritual cues
1. `ritualCues(ritual, reduced)` in `lib/sound.ts` SHALL return the cues for a `Ritual` from `lib/ritual.ts`, sorted by `atMs`.
2. WITH motion: one thud for each line with `seal: true`, at `index × STAGGER_MS + SEAL_DELAY_MS + STAMP_LAND_MS`. `SEAL_DELAY_MS` is 300 (the delay of `.ritual-seal` in `globals.css`). `STAMP_LAND_MS` is 308 (55% of the 560 ms `ritual-stamp`, the keyframe at which the seal reaches the paper).
3. WITH motion and at least one sealed line: one rustle at `timeline(count, sealed).leaving`, when the paper ghost lets go of the paper.
4. WITH reduced motion: one thud at 0 when at least one line is sealed, and no rustle.
5. WITH no sealed line: no cue.
6. `scheduleCues(cues, play)` SHALL start one `setTimeout` per cue and return a cancel that clears every timer not yet run.
7. `DraftWorkspace` SHALL schedule the cues when the server accepts an approval (in `startRitual`) and cancel them wherever it cancels the ritual (untick, edit, a save that clears approval, unmount).
8. CUES SHALL be scheduled only for an approval accepted in this session. An approved draft opened later is settled at once and plays nothing.
9. THE cues SHALL call `sound.cue(kind)`, which does nothing while sound is off (R1.6). Scheduling cues SHALL never make a context.
10. THE ritual's phases and timings SHALL not change. With sound on or off, `data-ritual` goes through the same phases at the same times.

### R5. The sound toggle
1. `SoundToggle` (`apps/web/components/SoundToggle.tsx`, a client component) SHALL be a `<button type="button">` with `aria-pressed` and the visible text `Ritual sound`. That text is its whole accessible name: no `aria-label` and no `aria-labelledby`. The text does not change with the state.
2. THE toggle SHALL show its state three ways, none of them in the name: `aria-pressed` (`"true"` on, `"false"` off), an icon (a speaker with waves when on, a speaker with a cross when off) and a `title` of `Ritual sound is on` or `Ritual sound is off`. The icon is `aria-hidden` and has no `<title>`, so the name stays `Ritual sound`.
3. THE server render and the first client render SHALL be off: `aria-pressed="false"`, the speaker with a cross and the title `Ritual sound is off`, whatever is stored. AFTER hydration, THE toggle SHALL read the stored choice with `readChoice(localStorage)` and show it.
4. PRESSING the toggle SHALL flip the choice, store it (`'on'`, or remove the key for off), and call `sound.enable()` or `sound.disable()` inside the click handler, so the context is made in a gesture.
5. WHEN the stored choice is on after a load, THE toggle SHALL show on (`aria-pressed="true"`) but SHALL NOT call `enable()` until the first gesture on the page that is not on the toggle. That gesture calls `enable()` once. A press on the toggle before that turns sound off and makes no context.
6. THE toggle SHALL pass `useReducedMotion()` to `sound.setReduced`.
7. THE toggle SHALL sit at the right end of the page header on the inbox, the notice page and the Exorcise page.
8. THE toggle SHALL be at least 44px tall and use the ghost button style of `design/DESIGN.md` 4: no fill, `text-secondary`, `surface-muted` on hover, `rounded-full`, an 18px speaker icon with `aria-hidden` (R5.2). It SHALL not be a near-black pill, so each screen keeps one.
9. THE toggle text SHALL have a contrast of at least 4.5:1 on the canvas, lit and in the séance.
10. A storage error (private mode, a full quota) SHALL be treated as off when reading and ignored when writing.

### R6. Confirm conflict: the server
1. `confirmFields` in `apps/web/lib/confirm.ts` SHALL check each value in order against the stored confirmations of the notice.
2. A value for a path that already has a stored confirmation, whose checked value (`checkConfirmValue(fieldKind(path), value)`) equals the stored value, SHALL be skipped. A double submit is a no-op.
3. A value for a path that already has a stored confirmation with a different value (or a value that fails the check) SHALL make `confirmFields` return `{ ok: false, status: 409, error: 'already_confirmed', path, confirmed }` and save nothing.
4. `confirmed` SHALL be `{ value, prov: 'stated', source }`: the stored value exactly as stored, and the field's source with ` · confirmed by you`, as `applyConfirmations` writes it.
5. A value for a path that is neither flagged nor confirmed SHALL still return 409 `not_flagged` and save nothing.
6. THE other checks (400 for a bad value, 400 for a notice that no longer validates, 404) SHALL stay as they are, in input order, and still save nothing.
7. WHEN every value is skipped, `confirmFields` SHALL return `{ ok: true }` and write nothing.
8. WHEN some values are skipped and the rest are valid, THE rest SHALL be saved in one transaction, as today.
9. A skipped printed total SHALL not re-add its total name (`statedTotals[i].name`).
10. `POST /api/notices/[id]/confirm` SHALL answer the 409 with `{ error, path, confirmed }` (with `confirmed` only for `already_confirmed`), and 200 with the notice view as today.

### R7. Confirm conflict: the form
1. `sendConfirmation` SHALL return, for a 409 `already_confirmed`, `{ ok: false, error, refresh: true, conflict: { path, label, confirmed } }`, with `label` from the flags it was given.
2. THE error SHALL be `{label} was already confirmed as {value} in another tab or window, so nothing was saved. Check the values below and press {title} again.`, with `{value}` the stored value as returned and `{title}` the form's submit text.
3. FOR a 409 `not_flagged`, `sendConfirmation` SHALL return `{ ok: false, error: '{label}: this value no longer needs confirming, so nothing was saved. Check the values below and press {title} again.', refresh: true }`. It SHALL no longer count as saved.
4. ON `refresh: true`, THE form SHALL show the error inline with `role=alert` and call `router.refresh()`.
5. THE form SHALL keep every value the user typed in each field that is still flagged after the refresh. It SHALL not reset them to the value as read.
6. THE alert SHALL stay until the next submit or until the user changes a field.
7. THE alert SHALL name the field by its label and quote the confirmed value as stored. It SHALL show no computed figure.
8. ALL other answers SHALL behave as today.

### R8. Skip link contrast
1. `.skip-link` in `globals.css` SHALL use a text colour token that the séance swaps together with `--color-ink`: `color:var(--color-surface)` on `background:var(--color-ink)`.
2. THE text SHALL have a contrast of at least 4.5:1 on the background, lit (`--color-surface` on `--color-ink`) and in the séance (`--seance-surface` on `--seance-ink`).
3. THE rest of the rule (fixed, 44px tall, `z-index:50`, hidden until focus) SHALL not change.

### R9. Phone layout (390×844)
1. ON the inbox, the notice page and the Exorcise page, with the page scrolled to the bottom, THE last line of text and the last control in the page content SHALL end above the top of the thumb bar. Each page's bottom padding on a phone is at least the thumb bar's height.
2. THIS SHALL hold for the inbox with notices and empty, a notice with a one-line and a two-line disabled reason, and the Exorcise screen as a draft and approved.
3. ON the inbox with notices, below 768px, THE Notices card SHALL show a secondary `Upload a notice` control at the top of the card, next to the `Notices` label, at least 44px tall. It opens the same file picker as the header's `Upload a notice` (`UploadButton`).
4. THE new control SHALL be hidden from 768px up, where the header shows `Upload a notice`. It SHALL not be a near-black pill.
5. THE ghost glyph (`.ghost-glyph`) and the paper ghost (`[data-testid=ghost]`) SHALL not overlap any visible status pill on any screen, at either viewport of the viewport pair. For the paper ghost this holds at every point of its animation.
6. NO page SHALL scroll sideways at 390.

### R10. Try a specimen opens the notice
1. WHEN `POST /api/specimens` gets `open=1` and files a specimen, IT SHALL answer 303 to `/notices/{id}`, with `id` the notice it filed, after the reading has settled.
2. WHEN it gets `open=1` together with `reuse=1` and a copy is reused or restarted, IT SHALL answer 303 to that notice, as today.
3. WITHOUT `open=1`, THE route SHALL answer exactly as today, including 303 to `/` after filing.
4. AN unknown specimen SHALL still be 404, with or without `open=1`.
5. THE empty inbox's `Try a specimen` SHALL send `open=1` and `reuse=1`. The `Try a specimen` on the inbox with notices SHALL send only `reuse=1`.
6. ON the empty inbox, one press of `Try a specimen` SHALL land on the haunted Form 29 notice page.
7. THE form SHALL stay a plain POST that works without JavaScript.

### R11. Boundaries
1. THE code SHALL change only these files: `apps/web/lib/sound.ts`, `apps/web/components/SoundToggle.tsx`, `apps/web/components/DraftWorkspace.tsx`, `apps/web/components/NoticeRitual.tsx`, `apps/web/lib/confirm.ts`, `apps/web/components/ConfirmForm.tsx`, `apps/web/app/api/notices/[id]/confirm/route.ts`, `apps/web/app/api/specimens/route.ts`, `apps/web/components/EmptyInbox.tsx`, `apps/web/components/GhostGlyph.tsx`, `apps/web/app/globals.css`, `apps/web/app/page.tsx`, `apps/web/app/notices/[id]/page.tsx` and `apps/web/app/notices/[id]/exorcise/page.tsx`.
2. THE tests SHALL be only these files: `apps/web/lib/sound.test.ts`, `apps/web/components/SoundToggle.test.tsx`, `apps/web/lib/confirm-conflict.test.ts`, `apps/web/components/ConfirmForm.conflict.test.tsx`, `apps/web/app/api/specimens/open.test.ts`, `apps/web/app/skip-link-contrast.test.ts` and `e2e/sound-and-polish.spec.ts`.
3. NO sound plays unless the user turned it on. Nothing in this feature files, sends or approves anything.
4. THE approval gate is unchanged: sound plays only after the server accepted an approval, and never stands in for one.

### R12. Tests and wiring
1. EVERY task writes its named test first and sees it fail.
2. COMPONENT tests SHALL render static markup only (`renderToStaticMarkup`), as the honest-reading component tests do. Every interactive check goes in `e2e/sound-and-polish.spec.ts`.
3. THE e2e test SHALL run at both viewports of the viewport pair, save screenshots into `test-results/f28/`, and fail on any console error other than a deliberate 4xx.
4. THE axe scan (WCAG 2.0, 2.1, 2.2 A and AA) SHALL find no serious violation on the inbox (empty and with notices), the notice page and the Exorcise page, with sound off and on, in the séance and lit, and on the confirm form with the conflict alert shown.
5. EXISTING tests whose expectations F28 changes SHALL be updated by a human (task 14). No agent edits an existing test.
6. `bun run test`, `bun run typecheck` and `bun run e2e` SHALL pass once task 14 is done.

## Out of scope
- A volume control, other sounds, or sound on other screens (the enter page, the drawer).
- Syncing the sound choice between open tabs.
- Sound in the exported PDF or anywhere on the server.
- Changing the ritual's look or timings.
- Resolving a confirm conflict for the user (choosing a value, merging). The user decides and presses again.

## Open questions
- Resolved: WCAG 2.5.3 (label in name). The visible text `Ritual sound` is the whole accessible name, so a voice control user who says "click Ritual sound" reaches it. The state is in `aria-pressed`, the icon and the `title`, not in the name (R5.1, R5.2). The `title` becomes the button's accessible description, not its name, because the button has text content.
- "Turning it off stops every sound at once" and "the wind fades out over about 0.8 s when the toggle is turned off" pull in different directions. Assumed: every sound starts its end at the press (no new sound, cues cancelled), the bus fades over 0.8 s, and the context is closed by 0.9 s.
- With sound on after a reload, the context waits for the first gesture (R5.5), because a context made on load starts suspended in Chromium and Safari and logs a warning. So the wind on a reloaded séance starts on the first click or key, not on load.
- When the conflicting field was the only flagged field in its form, the refresh removes the form and its alert. The page then shows the confirmed value in place. Assumed acceptable; nothing the user typed is lost, because there is no other field.
- R7.3 turns `not_flagged` from a success into an error. That is the same silent drop as the conflict, so it is fixed with it; it changes one existing test (task 14).
- The toggle in the header comes before the main content in DOM order, so it becomes the first Tab stop after the skip link. That changes three existing Tab-order tests (task 14). Placing it after the content would break the reading order.
