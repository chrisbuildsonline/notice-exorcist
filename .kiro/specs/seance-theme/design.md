# Design: seance-theme

This file says where the séance lives in the code and how it is tested. It adds no visual value: every value comes from `design/DESIGN.md` 2.1, 2.4 and 3.2. F17 built the dark canvas. F18 carries the séance through the content: the surfaces go dark too.

## Layout
```
design/DESIGN.md                  seance-* tokens, shadows and status hues (2.1), the drop-in (2.4),
                                  the séance rules (3.2), phone (5.2), "Not done if" (6)
.kiro/steering/design-spooky.md   agrees with DESIGN.md
apps/web/
  app/
    globals.css                   --seance-* custom properties on :root, registered with @property;
                                  the séance block, marked /* séance */ ... /* /séance */, under
                                  :root:has(.haunt:not([data-exorcised]))
    page.tsx                      empty Inbox: the hero takes the `seance-hero` class, no card under it
    tokens.test.ts                the séance tokens and block (describe 'the séance (DESIGN.md 3.2)'),
                                  ink surfaces, registered tokens, the 900ms transition
    a11y-contrast.test.ts         séance text on the canvas, the fogged canvas, the surface and the
                                  fogged surface; status pairs; edges; ring
  components/
    EmptyInbox.test.tsx           the hero sits on the séance canvas, the ghost glowing
e2e/
  seance.spec.ts                  the séance at both viewports: ink surfaces, reduced motion, Inbox,
                                  approval lights the room, full-height glow, phone layout
  focus-ring.spec.ts              ring colour: seance accent on the canvas and inside a surface
README.md, docs/screenshots/      screenshots of the séance
```

## Key decisions

### One switch: state, not the OS setting
The séance is chosen by what is on the page, in CSS: `:root:has(.haunt:not([data-exorcised]))`. The `Haunt` component already renders the `.haunt` mist while anything is unverified, and sets `data-exorcised` once the reply is approved. Reusing that hook means no new markup, no prop, no JavaScript and no stored state, and the page lights up the moment approval is accepted.

`prefers-color-scheme` is not read. A dark OS gets a lit screen when nothing is haunted, and a light OS gets the séance on a haunted screen. This is deliberate: the dark is part of the haunting, not a user theme.

Rejected: an OS-driven night theme (`@media (prefers-color-scheme: dark)` redefining the whole palette). It would darken calm screens, which contradicts "calm is the goal" and "at peace is lit", and it would need night values for every surface, status and shadow. A `data-theme` attribute set by a script was also rejected (JavaScript, risk of a flash). Both were the earlier plan for this spec.

### Tokens
The light tokens stay on `:root`. The séance adds `--seance-*` properties on `:root`, as in the 2.4 drop-in:
- F17: `canvas`, `ink`, `text-secondary`, `text-muted`, `accent`, `accent-hover`, `surface-muted`, `line`, `disabled-bg`, `disabled-fg`, `glow`, `mist`, `veil`, `aura-haunt`, `glow-haunt`, `halo`, `edge`.
- F18: `surface`, `accent-50`, `dropzone-edge`, `fog`, `surface-edge`, `surface-glow`, the three shadows `shadow-float`, `shadow-raised` and `shadow-overlay`, and the status pairs `haunt`, `unverified`, `calm`, `confirm` and `unsupported` (`-fg` and `-bg`).

They do nothing until the marked séance block uses them.

### The block
The séance block (between the `/* séance */` markers) does these things under the `:has` rule:
1. Sets the canvas colour and the two glows on `body` (fixed to the viewport, R11), and sets canvas text and link colours.
2. Re-points the surface utilities at the séance tokens: `bg-surface` takes `seance-surface`; `bg-surface-muted`, `text-ink`, `text-text-secondary`, `text-text-muted`, `bg-accent-50`, the `line` hairlines, the dropzone edge, the disabled pair and the status `-fg` and `-bg` pairs take their `seance-*` stand-ins; `shadow-float`, `shadow-raised` and `shadow-overlay` take the `seance-shadow-*` values. Components do not branch on the séance (R3.1).
3. Swaps `aura-haunt` and `glow-haunt` for their séance values, and the mist and veil colours and masks. The fog over the paper takes `seance-fog`.
4. Gives the primary pill its edge and halo, and sets the focus ring to `seance-accent` everywhere (no separate rule for the canvas and for a surface).
5. Keeps the ink fills ink: the primary pill, the toast and a ticked approval box are pinned to `ink` with white text, so they are outside the swap.

`tokens.test.ts` reads the block between the markers (comments stripped) and checks it against the DESIGN.md values.

### Lighting the room: registered tokens
A plain custom property swap changes at once, because the browser cannot interpolate an unregistered property. So every swapped colour token is registered with `@property` (`syntax: '<color>'`, `inherits: true`, an initial value equal to its light value). The séance block then only changes values, and one transition on the root (`transition` on the registered properties, `calm` 900ms ease-out) carries every element that reads them: canvas, glow, surfaces, text, accent, status hues and mist colour. Unticking runs the same transition the other way. The ink fills read `ink` directly, which is not swapped, so they do not move.

The transition is declared once, in the base layer, and is switched off under `prefers-reduced-motion: reduce`, so approval is instant there (R7.2).

Rejected: a class on each surface with its own `transition: background-color`. It would miss text, borders and shadows, and put the séance in component code.

### Full height
`background-attachment: fixed` on the canvas glows and `position: fixed` on the mist keep both on a scrolled page. Full-page capture draws fixed layers in the first viewport only, so the screenshot script and the e2e check set the viewport to the page height first.

### Phone
At 390 the Notice view summary is a compact list (one row per figure) instead of three stacked tiles, so line 1 clears the sticky pill on first load at 390×844. Pages carry bottom padding taller than the thumb bar (R12.2). This is layout only: no figure, label or provenance changes.

### The haunt layer
No hooks change. `Haunt`, `HauntVeil`, `.paper[data-aura]`, `.possessed`, `.pill-haunted`, `.kind-haunted`, `.exorcise-ring` and the ghost glyph keep their markup and keyframes. Only token values and the mist masks differ. On the paper, the aura takes the place of the surface glow edge.

### Empty Inbox
The empty Inbox list drops its card (`seance-hero` instead of `bg-surface shadow-float`) so the hero sits on the canvas. Its ghost uses `seance-ink` and a halo drop-shadow. The `Add a notice` card and the specimen paper are ink surfaces like every other.

### The paper
F17 kept the paper lit, as a lit page on a dark desk. F18 reverses that: the AI jury found white cards broke the spell mid-flow. The paper is an ink surface, and its figures and provenance tags keep their size and layout. Legibility now rests on the séance text tokens on `seance-surface` and on the fogged surface (R3.4, R9.4), and on the status hues on their dark tints (R6.2).

### Reduced motion
The séance adds no animation. Its glows are static, and the haunt layer's reduced-motion resting state is unchanged. Under `prefers-reduced-motion: reduce` the aura is static at its first frame, the afterimage is static, the wisp is hidden, the exorcism is instant, and the room lights without the 900ms fade.

### Export
The PDF is rendered from its own HTML page, which has no `.haunt` element, so the `:has` rule never matches and the document is always lit. No colour-scheme emulation is needed because the app has no dark mode to inherit. A dark PDF is out of scope.

### Tests
- Pure tests compute contrast from the CSS values, as `a11y-contrast.test.ts` does: each `seance-*` text token on `seance-canvas`, on the fogged canvas, on `seance-surface` and on the fogged surface (4.5:1); each status `-fg` on its `-bg` (4.5:1); `seance-ink` on each status `-bg` (4.5:1); each status edge on `seance-surface` (3:1); the ring (3:1). The light-theme cases are unchanged.
- `tokens.test.ts` checks the séance tokens and the marked block against the DESIGN.md values, that every surface utility resolves to `seance-surface` and a `seance-shadow-*` in the block, that the ink fills are not swapped, that the swapped colours are registered with `@property`, and that the root transition is 900ms and off under reduced motion.
- `e2e/seance.spec.ts` checks, at both viewports, that a haunted notice, an Inbox with haunted notices and the Exorcise draft resolve the séance canvas, canvas ink and ring and that their surfaces resolve `seance-surface`; that the possessed line burns; that approval lights the room (and unticking brings it back); that the glow is still there when a tall page is scrolled; and, at 390, that line 1 sits above the sticky pill. It checks that with reduced motion the halo and aura are static and nothing animates.
- `e2e/focus-ring.spec.ts` checks the ring is the séance accent on the canvas and inside a surface.
- `apps/web/components/EmptyInbox.test.tsx` checks the hero class and the glowing ghost.
- Animations are checked through `document.getAnimations()` and computed styles, not by sleeping.
- F17 assertions that expect a lit paper or a lit surface (tasks 4 and 5) are updated by the F18 task that changes them, and the task says so (R10.1).

## Not in scope
- A theme toggle, an OS-driven night theme and any stored preference.
- A dark PDF.
- New effects, new copy or new spooky words.
- Changes to the engine, extraction, tariff data, the approval gate or the eval figures.
