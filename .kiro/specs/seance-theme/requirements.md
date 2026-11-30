# Requirements: seance-theme

App: `apps/web`. Feature F17: the séance. While a screen is haunted, the page turns into a dark, ink-violet canvas and the notice stays a lit page on it. It extends `haunting-ux` (F15), which built the haunt layer on the light theme.

## Status: built
`design/DESIGN.md` section 3.2 is the source of truth for every visual value and has been amended (section 1 "Never", the `seance-*` tokens in 2.1). This spec holds no hex values. It quotes tokens by name (R10 of `haunting-ux`).

This spec replaces an earlier plan that chose a night theme from the OS setting `prefers-color-scheme: dark`. That plan is dropped. The build does not read the OS colour scheme at all.

## Assumptions (as built)
- The dark canvas is applied **per screen, by state**. It is not a theme and has no toggle.
- The trigger is CSS only: `:root:has(.haunt:not([data-exorcised]))`. It holds while the page mist (the `.haunt` element) is drawn and not exorcised. No JavaScript, cookie or stored state chooses it.
- The OS setting `prefers-color-scheme` has no effect. There is no `color-scheme: light dark` declaration and no dark block in `globals.css`.
- "Séance" means a deep, cool ink-violet canvas with a violet glow. It is not a black page, an orange page or props.
- The haunt layer, the approval gate, the provenance rules and the "not legal advice" notice are unchanged. Only colour, glow and fog values change, and only on the canvas.

## Terms
- **Séance**: a screen on which `:root:has(.haunt:not([data-exorcised]))` matches.
- **Lit**: a screen on which it does not match. It uses the light theme of `design/DESIGN.md` 2.1, unchanged.
- **Canvas**: the page background and anything drawn directly on it. **Surface**: a card, the paper, the side panel, the drawer, a popover, the white secondary pill, and every `ink` fill (primary pill, toast).
- **Séance token**: a `seance-*` token in `design/DESIGN.md` 2.1. Each stands in for the light token named in its row, on the canvas only.
- **Fogged canvas**: the worst case behind canvas text: `seance-glow` and both mist layers at full strength over `seance-canvas`.
- **Screens**: Inbox empty, Inbox with notices, Notice view, calculation drawer open, Exorcise draft, Exorcise approved.
- **Viewport pair**: 1440×900 and 390×844.
- **Serious violation**: an axe-core result with impact `serious` or `critical`.

## Requirements

### R1. Design first
1. `design/DESIGN.md` SHALL hold every séance value (2.1) and the rules for it (3.2), each text token with its computed contrast on the canvas and on the fogged canvas.
2. `design/DESIGN.md` section 1 "Never" SHALL bar a pure-black (`#000`) page and an orange page, and SHALL say the séance canvas is a cool ink-violet and that orange appears only as the status glow of a disagreeing line.
3. `.kiro/steering/design-spooky.md` SHALL agree with `design/DESIGN.md`. If the two disagree, `design/DESIGN.md` wins.
4. THE séance canvas SHALL NOT be `#000` and SHALL NOT be a warm or orange hue.

### R2. When the séance applies
1. THE séance SHALL apply while the page mist is drawn and not exorcised, which is:
   - a Notice view with a disagreeing line, or with unverified lines (the notice is haunted or unverified);
   - an Inbox with any haunted notice;
   - the empty Inbox, whose hero is the haunted specimen;
   - the Exorcise screen while the reply is a draft.
2. A notice at peace, an Inbox where every notice is at peace, and an approved reply SHALL be lit.
3. THE selection SHALL be made in CSS by `:root:has(.haunt:not([data-exorcised]))`. It SHALL NOT use JavaScript, a cookie or stored state, and SHALL NOT read `prefers-color-scheme`.
4. A user whose OS is in dark mode SHALL see a lit screen when nothing is haunted. A user whose OS is in light mode SHALL see the séance on a haunted screen.
5. WHEN the approval is accepted, THE page SHALL light up at once: canvas, text and ring go back to the light tokens while the mist lifts over 1.2s and the calm ring goes out. Unticking SHALL bring the séance back.
6. THE server-rendered HTML SHALL NOT depend on the theme. No flash of a light page SHALL occur on a haunted screen's first paint (R5.3).

### R3. The canvas and its text
1. THE séance tokens SHALL be defined once in `globals.css` and swapped in by the rule in R2.3. Components SHALL NOT branch on the séance.
2. THE canvas SHALL be `seance-canvas` with two fixed violet glows from `seance-glow`: an ellipse 80% × 55% at the top centre and one 50% × 40% at the bottom right, each fading out by 70%.
3. Canvas text SHALL take `seance-ink`, `seance-text-secondary` and `seance-text-muted`. Provenance chips and wells on the canvas SHALL take `seance-surface-muted`.
4. EVERY séance text token SHALL be at least 4.5:1 on the fogged canvas (and so on the plain canvas).
5. THE status hues SHALL keep their meaning, their label and their icon (`!` `?` `✓` `◐` `⊘`). Status pills keep their own fills, so their ratios are those of 2.1. A status SHALL NOT rely on colour alone (R9.7 of `haunting-ux`).
6. THE disabled controls SHALL stay visibly disabled and SHALL stay paired with muted helper text. On the canvas they take `seance-disabled-bg` and `seance-disabled-fg`.

### R4. Surfaces, accent, focus and the primary pill
1. EVERY surface SHALL keep the light tokens of 2.1 and `ink` text inside it. Every contrast pair measured for the light theme SHALL still hold there.
2. LINKS on the canvas SHALL take `seance-accent`, and hover SHALL take `seance-accent-hover`. The accent stays the only colour for links, selection, focus and citation chips. A status hue SHALL NOT be used for these.
3. A control on the canvas SHALL show a `seance-accent` focus ring. A control inside a surface SHALL keep the `accent` ring. THE ring SHALL be at least 3:1 against what it is drawn on.
4. THE one primary pill SHALL stay near-black (`ink`) and SHALL NOT be filled violet. On the canvas it SHALL gain a 1px `seance-edge` ring and a `0 0 28px -4px seance-halo` glow so it reads as the one thing to press.

### R5. The haunt layer in the séance
1. EVERY effect of `haunting-ux` R1 to R7 SHALL work in the séance with the same hooks and timings.
2. THE page mist SHALL take `seance-mist` and SHALL use denser vertical masks: layer A runs 100% → 85% at 50% → 60% at the top, and layer B runs 100% → 80% at 45% → 30% at the top. The opacity function (`0.15 + 0.85 × (unverified + disagreeing) / total lines`) and the drift SHALL be unchanged. The mist SHALL NOT use the accent or a status hue (R1.9 of `haunting-ux`) other than `seance-mist`.
3. THE first-load veil SHALL take `seance-veil`, so the page emerges from the dark and does not flash white.
4. THE paper SHALL burn: `aura-haunt` becomes `seance-aura-haunt` and `glow-haunt` becomes `seance-glow-haunt`. The latter is also used by the haunted pill, the kind icon and the wisp. The keyframes are unchanged. The aura stays a shadow on the paper, never a fill change (R3.5 of `haunting-ux`).
5. THE empty Inbox SHALL drop the card under the Notices list so the hero sits straight on the canvas: the ghost glyph in `seance-ink` with a `drop-shadow(0 0 14px seance-halo)`, the headline, the line, the `Try a specimen` pill and the tilted specimen paper with its ember aura. The `Add a notice` card SHALL stay a lit surface beside it.
6. THE haunt layer SHALL NOT add a figure, a count or text, and SHALL NOT use props.

### R6. Paper stays lit
1. THE document paper SHALL stay a lit page (`surface`) on the dark canvas. This is decided in `design/DESIGN.md` 3.2.
2. THE stated, computed and tariff figures and their provenance tags SHALL keep their Day contrast and their side-by-side layout.
3. THE fog over the paper SHALL stay the same function. Only its colour changes.

### R7. Reduced motion
1. Under `prefers-reduced-motion: reduce`, THE séance SHALL have no motion of its own. The glows are static, the mist rests (R5 of `haunting-ux`), the aura is static at its first frame, the possessed figure keeps a static afterimage, the wisp is hidden, and the exorcism is instant with no ring.
2. `document.getAnimations()` SHALL be empty.

### R8. Print and export
1. THE exported PDF SHALL be the lit document. It is rendered as its own page with no `.haunt` element, so the séance never applies to it, whatever the OS colour scheme is.
2. THE PDF SHALL carry the "not legal advice" notice, the approved hash and the citations on every page, unchanged.

### R9. Accessibility
1. THE e2e axe scan (WCAG 2.0, 2.1, 2.2 A and AA) SHALL pass with no serious violation on every screen in the Terms, at both viewports, whether the screen is a séance or lit.
2. THE tab order, focus ring, skip link and route focus SHALL be unchanged, and the ring SHALL be visible on the canvas and on every surface (R4.3).
3. EVERY interactive target SHALL stay at least 44px.

### R10. No regressions, no new surface
1. `bun run test`, `bun run typecheck` and `bun run e2e` SHALL pass. Existing assertions SHALL stay unchanged unless a requirement above changes them, and each such change SHALL be noted in the task.
2. THE light theme, its contrast tests (`a11y-contrast.test.ts`) and its axe scans SHALL pass on lit screens unchanged.
3. THE approval gate SHALL be unchanged: no new request, no change to `approval.ts`, the hash or the export endpoint.
4. NO new dependency SHALL be added. The séance uses CSS custom properties and the existing Tailwind setup.
5. THE `no-raw-money` test and the provenance guard SHALL keep passing. The séance renders no figure.
6. THE README SHALL describe the séance and show screenshots from the running app on the bundled specimens, and SHALL keep its in-sample caveat. No eval or accuracy figure changes.

## Out of scope
- A night theme chosen by `prefers-color-scheme`, and any in-app toggle or stored preference.
- A dark paper or a dark PDF.
- New effects, new copy or new spooky words.
- `prefers-contrast: more` handling beyond what the light theme already does.

## Open questions
- Whether an unverified-only notice (no disagreeing line) should stay a séance. DESIGN.md 3.2 says yes, because the mist is drawn. If that changes, R2.1 changes with it.
- Branding: whether the "séance" naming should show up in copy. Today the spooky words are limited to titles, notice-level pills and empty states, and this spec does not widen that list.
