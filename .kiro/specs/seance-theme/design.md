# Design: seance-theme

This file says where the séance lives in the code and how it is tested. It adds no visual value: every value comes from `design/DESIGN.md` 2.1 and 3.2.

## Layout
```
design/DESIGN.md                  seance-* tokens (2.1), the séance rules (3.2), section 1 "Never" wording
.kiro/steering/design-spooky.md   agrees with DESIGN.md
apps/web/
  app/
    globals.css                   --seance-* custom properties on :root; the séance block, marked
                                  /* séance */ ... /* /séance */, under :root:has(.haunt:not([data-exorcised]))
    page.tsx                      empty Inbox: the hero takes the `seance-hero` class, no card under it
    tokens.test.ts                the séance tokens and block (describe 'the séance (DESIGN.md 3.2)')
    a11y-contrast.test.ts         séance text on the canvas and on the fogged canvas
  components/
    EmptyInbox.test.tsx           the hero sits on the séance canvas, the ghost glowing
e2e/
  seance.spec.ts                  the séance at both viewports, reduced motion, Inbox, focus ring
  focus-ring.spec.ts              ring colour: seance accent on the canvas, accent inside a surface
README.md, docs/screenshots/      screenshots of the séance
```

## Key decisions

### One switch: state, not the OS setting
The séance is chosen by what is on the page, in CSS: `:root:has(.haunt:not([data-exorcised]))`. The `Haunt` component already renders the `.haunt` mist while anything is unverified, and sets `data-exorcised` once the reply is approved. Reusing that hook means no new markup, no prop, no JavaScript and no stored state, and the page lights up the moment approval is accepted.

`prefers-color-scheme` is not read. A dark OS gets a lit screen when nothing is haunted, and a light OS gets the séance on a haunted screen. This is deliberate: the dark is part of the haunting, not a user theme.

Rejected: an OS-driven night theme (`@media (prefers-color-scheme: dark)` redefining the whole palette). It would darken calm screens, which contradicts "calm is the goal" and "at peace is lit", and it would need night values for every surface, status and shadow. A `data-theme` attribute set by a script was also rejected (JavaScript, risk of a flash). Both were the earlier plan for this spec.

### Tokens
The light tokens stay on `:root`. The séance adds a small set of `--seance-*` properties on `:root`: `canvas`, `ink`, `text-secondary`, `text-muted`, `accent`, `accent-hover`, `surface-muted`, `line`, `disabled-bg`, `disabled-fg`, `glow`, `mist`, `veil`, `aura-haunt`, `glow-haunt`, plus `edge` and `halo` for the primary pill and the hero. They do nothing until the marked séance block uses them. Surfaces are not redefined: the block re-asserts the light `ink` colour inside `.bg-surface`, `.bg-ink` and `[popover]`, so text on a surface keeps its light-theme contrast.

### The block
The séance block (between the `/* séance */` markers) does four things under the `:has` rule:
1. Sets the canvas colour and the two fixed violet glows on `body`, and sets canvas text and link colours.
2. Re-asserts light text colours inside surfaces.
3. Swaps `aura-haunt` and `glow-haunt` for their séance values, and the mist and veil colours and masks.
4. Gives the primary pill its edge and halo, and the focus ring its accent value on the canvas only.

`tokens.test.ts` reads the block between the markers (comments stripped) and checks it against the DESIGN.md values.

### The haunt layer
No hooks change. `Haunt`, `HauntVeil`, `.paper[data-aura]`, `.possessed`, `.pill-haunted`, `.kind-haunted`, `.exorcise-ring` and the ghost glyph keep their markup and keyframes. Only token values and the mist masks differ.

### Empty Inbox
The empty Inbox list drops its card (`seance-hero` instead of `bg-surface shadow-float`) so the hero sits on the canvas. Its ghost uses `seance-ink` and a halo drop-shadow. The `Add a notice` card stays a lit surface.

### The paper
The paper stays lit: a lit page on a dark desk. The document is the thing under review, so its figures and provenance tags keep their verified light contrast and the fog over it stays legible.

### Reduced motion
The séance adds no animation. Its glows are static, and the haunt layer's reduced-motion resting state is unchanged. Under `prefers-reduced-motion: reduce` the aura is static at its first frame, the afterimage is static, the wisp is hidden, and the exorcism is instant.

### Export
The PDF is rendered from its own HTML page, which has no `.haunt` element, so the `:has` rule never matches and the document is always lit. No colour-scheme emulation is needed because the app has no dark mode to inherit.

### Tests
- Pure tests compute contrast from the CSS values, as `a11y-contrast.test.ts` does: each `seance-*` text token on `seance-canvas` and on the fogged canvas (4.5:1). The light-theme cases are unchanged.
- `tokens.test.ts` checks the séance tokens and the marked block against the DESIGN.md values.
- `e2e/seance.spec.ts` checks, at both viewports, that a haunted notice and an Inbox with haunted notices resolve the séance canvas, canvas ink and ring, that the paper stays lit, and that the possessed line burns. It checks that with reduced motion the halo and aura are static and nothing animates.
- `e2e/focus-ring.spec.ts` checks the ring is the séance accent on the canvas and the accent inside a surface.
- `apps/web/components/EmptyInbox.test.tsx` checks the hero class and the glowing ghost.
- Animations are checked through `document.getAnimations()` and computed styles, not by sleeping.

## Not in scope
- A theme toggle, an OS-driven night theme and any stored preference.
- A dark paper or a dark PDF.
- New effects, new copy or new spooky words.
- Changes to the engine, extraction, tariff data, the approval gate or the eval figures.
