# Requirements: seance-theme

App: `apps/web`. Features F17 and F18: the séance. While a screen is haunted, the page turns into a dark, ink-violet canvas (F17), and since F18 the content goes dark with it: every surface becomes an ink surface with a violet glow edge. It extends `haunting-ux` (F15), which built the haunt layer on the light theme.

## Status: F17 built, F18 planned
`design/DESIGN.md` is the source of truth for every visual value (section 1, the `seance-*` tokens, shadows and status hues in 2.1, the drop-in in 2.4, 3.2, 5.2 and the "Not done if" list in 6). It has been amended for F18. This spec holds no hex values. It quotes tokens by name (R10 of `haunting-ux`).

F17 is built with a lit paper on the dark canvas. F18 replaces that decision (R4.1 and R6 below, and the "A dark paper" item in Out of scope). Tasks 1 to 8 are F17 and stay as ticked. Tasks 14 onward are F18.

This spec replaces an earlier plan that chose a night theme from the OS setting `prefers-color-scheme: dark`. That plan is dropped. The build does not read the OS colour scheme at all.

## Assumptions
- The dark canvas and the ink surfaces are applied **per screen, by state**. They are not a theme and have no toggle.
- The trigger is CSS only: `:root:has(.haunt:not([data-exorcised]))`. It holds while the page mist (the `.haunt` element) is drawn and not exorcised. No JavaScript, cookie or stored state chooses it.
- The OS setting `prefers-color-scheme` has no effect. There is no `color-scheme: light dark` declaration and no dark block in `globals.css`.
- "Séance" means a deep, cool ink-violet canvas with a violet glow, and surfaces that are ink-violet with a violet glow edge. It is not a black page, an orange page or props.
- The haunt layer, the approval gate, the provenance rules and the "not legal advice" notice are unchanged. Only colour, glow, shadow and fog values change, on the canvas and inside surfaces.
- The exported PDF stays lit. A dark PDF stays out of scope.

## Terms
- **Séance**: a screen on which `:root:has(.haunt:not([data-exorcised]))` matches.
- **Lit**: a screen on which it does not match. It uses the light theme of `design/DESIGN.md` 2.1, unchanged.
- **Canvas**: the page background and anything drawn directly on it.
- **Surface**: a card, the paper, the notice summary, the side panel and line view, the drawer, a popover or tooltip, an input, the secondary pill, the approval card, the reply draft, the `Add a notice` card and the specimen card.
- **Ink surface**: a surface in the séance. It takes `seance-surface`, the séance text tokens and a `seance-shadow-*` glow edge.
- **Ink fill**: the primary pill, the toast and a ticked approval box. They keep `ink` in the séance.
- **Séance token**: a `seance-*` token in `design/DESIGN.md` 2.1. Each stands in for the light token named in its row, on the canvas and inside every surface.
- **Fogged canvas**: the worst case behind canvas text: `seance-glow` and both mist layers at full strength over `seance-canvas`.
- **Fogged surface**: the worst case behind text on the paper: `seance-fog` twice (both fog gradients where they meet) over `seance-surface`.
- **Screens**: Inbox empty, Inbox with notices, Notice view, calculation drawer open, Exorcise draft, Exorcise approved.
- **Viewport pair**: 1440×900 and 390×844.
- **Serious violation**: an axe-core result with impact `serious` or `critical`.

## Requirements

### R1. Design first
1. `design/DESIGN.md` SHALL hold every séance value (2.1, including the séance shadows and séance status hues) and the rules for it (3.2), each text token with its computed contrast on the canvas, the fogged canvas, the surface and the fogged surface.
2. `design/DESIGN.md` section 1 "Never" SHALL bar a pure-black page and an orange page, and SHALL say the séance canvas is a cool ink-violet and that orange appears only as the status glow of a disagreeing line.
3. `.kiro/steering/design-spooky.md` SHALL agree with `design/DESIGN.md`. If the two disagree, `design/DESIGN.md` wins.
4. THE séance canvas and `seance-surface` SHALL NOT be pure black and SHALL NOT be a warm or orange hue.

### R2. When the séance applies
1. THE séance SHALL apply while the page mist is drawn and not exorcised, which is:
   - a Notice view with a disagreeing line, or with unverified lines (the notice is haunted or unverified);
   - an Inbox with any haunted notice;
   - the empty Inbox, whose hero is the haunted specimen;
   - the Exorcise screen while the reply is a draft.
2. A notice at peace, an Inbox where every notice is at peace, and an approved reply SHALL be lit.
3. THE selection SHALL be made in CSS by `:root:has(.haunt:not([data-exorcised]))`. It SHALL NOT use JavaScript, a cookie or stored state, and SHALL NOT read `prefers-color-scheme`.
4. A user whose OS is in dark mode SHALL see a lit screen when nothing is haunted. A user whose OS is in light mode SHALL see the séance on a haunted screen.
5. THE Exorcise screen SHALL be a séance with ink surfaces while the reply is a draft. WHEN the approval is accepted, THE room SHALL light up over `calm` 900ms ease-out: every swapped token (canvas, canvas glow, surfaces, text, accent, status hues, mist colour) SHALL fade back to its light value, so the ink surfaces turn into lit paper and do not flash white. The mist SHALL lift over 1.2s and the calm ring SHALL go out meanwhile. Unticking SHALL bring the séance back over the same 900ms.
6. THE server-rendered HTML SHALL NOT depend on the theme. No flash of a light page SHALL occur on a haunted screen's first paint (R5.3).

### R3. The canvas and its text
1. THE séance tokens SHALL be defined once in `globals.css` and swapped in by the rule in R2.3. Components SHALL NOT branch on the séance.
2. THE canvas SHALL be `seance-canvas` with two violet glows from `seance-glow`: an ellipse 80% × 55% at the top centre and one 50% × 40% at the bottom right, each fading out by 70%.
3. Text on the canvas and on a surface SHALL take `seance-ink`, `seance-text-secondary` and `seance-text-muted`. Provenance chips, wells and row hover SHALL take `seance-surface-muted`, and hairlines inside a surface SHALL take `seance-line`.
4. EVERY séance text token SHALL be at least 4.5:1 on `seance-surface` and on the fogged surface, as well as on the fogged canvas (and so on the plain canvas).
5. THE status hues SHALL keep their meaning, their label and their icon (`!` `?` `✓` `◐` `⊘`). A status SHALL NOT rely on colour alone (R9.7 of `haunting-ux`). Their séance values are in R6.2.
6. THE disabled controls SHALL stay visibly disabled and SHALL stay paired with muted helper text. In the séance they take `seance-disabled-bg` and `seance-disabled-fg`.

### R4. Surfaces, accent, focus and ink fills
1. EVERY surface (see Terms) SHALL take `seance-surface` in the séance, with the séance text tokens inside it, and SHALL keep its radius. Its shadow SHALL change with its level: `float` becomes `seance-shadow-float`, `raised` becomes `seance-shadow-raised`, and `overlay` becomes `seance-shadow-overlay`, so each sits on the canvas with a violet glow edge. No surface SHALL stay white in the séance. WHEN the paper burns (R5.4), its aura SHALL take the place of the edge. This replaces F17's "every surface keeps the light tokens".
2. LINKS in the séance SHALL take `seance-accent`, and hover SHALL take `seance-accent-hover`. Citation and USITC chips SHALL take `seance-accent-50` with `seance-accent` text. The accent stays the only colour for links, selection, focus and citation chips. A status hue SHALL NOT be used for these.
3. EVERY focus ring in the séance SHALL be `seance-accent`, on the canvas and inside a surface. THE ring SHALL be at least 3:1 against the canvas, the fogged canvas, `seance-surface` and the fogged surface. In a lit screen the ring stays `accent`.
4. THE one primary pill SHALL stay near-black (`ink`) with white text and SHALL NOT be filled violet. In the séance it SHALL gain a 1px `seance-edge` ring and a `0 0 28px -4px seance-halo` glow so it reads as the one thing to press.
5. THE toast and a ticked approval box SHALL stay `ink` fills with white text, in the séance and while the room lights up. THE primary pill, the toast and the ticked box SHALL NOT fade or flash during the 900ms transition.

### R5. The haunt layer in the séance
1. EVERY effect of `haunting-ux` R1 to R7 SHALL work in the séance with the same hooks and timings.
2. THE page mist SHALL take `seance-mist` and SHALL use denser vertical masks: layer A runs 100% → 85% at 50% → 60% at the top, and layer B runs 100% → 80% at 45% → 30% at the top. The opacity function (`0.15 + 0.85 × (unverified + disagreeing) / total lines`) and the drift SHALL be unchanged. The mist SHALL NOT use the accent or a status hue (R1.9 of `haunting-ux`) other than `seance-mist`.
3. THE first-load veil SHALL take `seance-veil`, so the page emerges from the dark and does not flash white.
4. THE paper SHALL burn: `aura-haunt` becomes `seance-aura-haunt` and `glow-haunt` becomes `seance-glow-haunt`. The latter is also used by the haunted pill, the kind icon and the wisp. The keyframes are unchanged. The aura stays a shadow on the paper, never a fill change (R3.5 of `haunting-ux`).
5. THE empty Inbox SHALL drop the card under the Notices list so the hero sits straight on the canvas: the ghost glyph in `seance-ink` with a `drop-shadow(0 0 14px seance-halo)`, the headline, the line, the `Try a specimen` pill and the tilted specimen paper with its ember aura. The `Add a notice` card and the specimen paper SHALL be ink surfaces beside and in it (R4.1).
6. THE haunt layer SHALL NOT add a figure, a count or text, and SHALL NOT use props.

### R6. Ink surfaces: what is inside
1. THE paper SHALL be an ink surface. This replaces F17's "paper stays lit", and the decision in `design/DESIGN.md` 3.2 it came from.
2. ROWS, status pills and callouts inside a surface SHALL take the séance status hues: `seance-haunt`, `seance-unverified`, `seance-calm`, `seance-confirm` and `seance-unsupported`, each as a dark tint (`-bg`) with a light word (`-fg`). A possessed line SHALL still read as burning, with a label and an icon.
3. THE 3px row edges and the glows SHALL keep their light values from 2.1, so a possessed line still burns ember on the dark. The dropzone edge SHALL take `seance-dropzone-edge`.
4. THE stated, computed and tariff figures and their provenance tags SHALL keep their size, tabular digits and side-by-side layout. Only their colours change. The provenance tag SHALL stay on every figure.
5. THE fog over the paper SHALL stay the same function and take `seance-fog`. It SHALL stay behind row text.

### R7. Reduced motion
1. Under `prefers-reduced-motion: reduce`, THE séance SHALL have no motion of its own. The glows are static, the mist rests (R5 of `haunting-ux`), the aura is static at its first frame, the possessed figure keeps a static afterimage, the wisp is hidden, and the exorcism is instant with no ring.
2. Approval SHALL light the room at once, with no 900ms fade (R2.5). Unticking SHALL bring the séance back at once.
3. `document.getAnimations()` SHALL be empty.

### R8. Print and export
1. THE exported PDF SHALL be the lit document. It is rendered as its own page with no `.haunt` element, so the séance and its ink surfaces never apply to it, whatever the OS colour scheme is. A dark PDF is out of scope.
2. THE PDF SHALL carry the "not legal advice" notice, the approved hash and the citations on every page, unchanged.

### R9. Accessibility
1. THE e2e axe scan (WCAG 2.0, 2.1, 2.2 A and AA) SHALL pass with no serious violation on every screen in the Terms, at both viewports, whether the screen is a séance or lit.
2. THE tab order, focus ring, skip link and route focus SHALL be unchanged, and the ring SHALL be visible on the canvas and on every surface (R4.3).
3. EVERY interactive target SHALL stay at least 44px.
4. CONTRAST in the séance SHALL be computed from the token values and SHALL hold:
   - every séance text token at least 4.5:1 on `seance-surface` and on the fogged surface, and on the fogged canvas (R3.4);
   - each séance status `-fg` at least 4.5:1 on its own `-bg`;
   - `seance-ink` at least 4.5:1 on each séance status `-bg`;
   - `seance-accent` text at least 4.5:1 on `seance-accent-50`, and `seance-text-secondary` at least 4.5:1 on `seance-surface-muted`;
   - each status edge at least 3:1 on `seance-surface`;
   - the ring at least 3:1 (R4.3).

### R10. No regressions, no new surface
1. `bun run test`, `bun run typecheck` and `bun run e2e` SHALL pass. Existing assertions SHALL stay unchanged unless a requirement above changes them, and each such change SHALL be noted in the task. F17 assertions that expect a lit paper or a lit surface (tasks 4 and 5) are changed by R4.1 and R6.1, and the F18 task that changes them SHALL say so.
2. THE light theme, its contrast tests (`a11y-contrast.test.ts`) and its axe scans SHALL pass on lit screens unchanged.
3. THE approval gate SHALL be unchanged: no new request, no change to `approval.ts`, the hash or the export endpoint.
4. NO new dependency SHALL be added. The séance uses CSS custom properties (registered with `@property`) and the existing Tailwind setup.
5. THE `no-raw-money` test and the provenance guard SHALL keep passing. The séance renders no figure.
6. THE README SHALL describe the séance and show screenshots from the running app on the bundled specimens, and SHALL keep its in-sample caveat. No eval or accuracy figure changes.

### R11. Full height
1. THE canvas glows SHALL be fixed to the viewport (`background-attachment: fixed`) and the page mist SHALL be `position: fixed`, so a scrolled tall page keeps both at every scroll position.
2. A full-page screenshot draws fixed layers in its first viewport only. Full-page screenshots of séance pages (the README's, and the e2e checks) SHALL therefore be taken with the viewport set to the page height.

### R12. Phone
1. AT 390×844, THE Notice view's summary (Notice says, Recomputed, Difference) SHALL be a compact list: one row per figure, label left, figure right, `See the math` under its label. Line 1 SHALL sit above the sticky `Exorcise this notice` pill on first load.
2. THE pages SHALL keep bottom padding taller than the thumb bar, so the last line or the approval card scrolls clear of the pill.

## Out of scope
- A night theme chosen by `prefers-color-scheme`, and any in-app toggle or stored preference.
- A dark PDF. The exported PDF stays lit (R8.1).
- New effects, new copy or new spooky words.
- `prefers-contrast: more` handling beyond what the light theme already does.

## Open questions
- Whether an unverified-only notice (no disagreeing line) should stay a séance. DESIGN.md 3.2 says yes, because the mist is drawn. If that changes, R2.1 changes with it.
- Branding: whether the "séance" naming should show up in copy. Today the spooky words are limited to titles, notice-level pills and empty states, and this spec does not widen that list.
