# Tasks: seance-theme

Run `bun run test` and `bun run typecheck` after each task. Run `bun run e2e` for tasks tagged `[e2e]` or `[a11y]`. Each task names the test that covers it. A task is ticked only when its named test passes and the file exists (the `spec-task-has-test` hook checks this).

Test tags: `[unit]` Vitest on pure logic · `[css]` Vitest reading CSS or sources · `[e2e]` Playwright · `[a11y]` Playwright with axe-core · `[manual]` done by hand, no test.

The séance is applied per screen while the notice is haunted (`:root:has(.haunt:not([data-exorcised]))`), not from `prefers-color-scheme`. An earlier plan for an OS-driven night theme was dropped; its tasks (a dark media block, `theme.test.ts`, `night.spec.ts`, a dark/light axe matrix, PDF colour-scheme emulation) are not part of this spec.

- [x] 1. [css] Design decision in `design/DESIGN.md` and steering.
  - Add the `seance-*` tokens with computed contrast to 2.1, write 3.2, reword section 1 "Never" (no `#000` or orange page; the canvas is ink-violet), and update `.kiro/steering/design-spooky.md` to agree.
  - Test: `apps/web/app/tokens.test.ts` reads the DESIGN.md drop-in. Covers R1.
- [x] 2. [css] Séance tokens and block in `globals.css`.
  - `--seance-*` custom properties on `:root`, and one marked `/* séance */ ... /* /séance */` block under `:root:has(.haunt:not([data-exorcised]))`. No dark media query, no `color-scheme: light dark`.
  - Test: `apps/web/app/tokens.test.ts` (describe `the séance (DESIGN.md 3.2)`: values equal DESIGN.md, the block is keyed to the `:has` rule). Covers R2.3, R3.1, R3.2.
- [x] 3. [unit] Séance contrast.
  - Test: `apps/web/app/a11y-contrast.test.ts` checks each `seance-*` text token against `seance-canvas` and against the fogged canvas (4.5:1), and the ring (3:1). Light cases unchanged. Covers R3.4, R4.3.
- [x] 4. [e2e] The haunted notice is a séance.
  - Test: `e2e/seance.spec.ts` at 1440 and 390: the canvas, canvas ink and ring resolve to the séance values, the paper stays lit, the possessed line burns with the séance aura and halo. Covers R2.1, R3.2, R5.4, R6.1.
- [x] 5. [e2e] The Inbox with haunted notices is a séance.
  - Test: `e2e/seance.spec.ts` (Inbox at both viewports, the list stays a lit surface). Covers R2.1, R4.1.
- [x] 6. [css] Empty Inbox hero on the canvas.
  - The hero drops its card (`seance-hero`), the ghost glows in `seance-ink` with a halo, and the `Add a notice` card stays lit.
  - Test: `apps/web/components/EmptyInbox.test.tsx` (the hero sits on the séance canvas, with the ghost glowing). Covers R5.5.
- [x] 7. [e2e] Focus ring on the canvas and in surfaces.
  - Test: `e2e/focus-ring.spec.ts` (the ring is the séance accent on the canvas and the accent inside a surface; the haunted notice's back link is on the canvas). Covers R4.3, R9.2.
- [x] 8. [e2e] Reduced motion in the séance.
  - Test: `e2e/seance.spec.ts` (reduced motion: static halo and aura, nothing animates, `document.getAnimations()` empty) and `e2e/reduced-motion.spec.ts` (the halo takes `seance-glow-haunt`). Covers R7.
- [ ] 9. [e2e] Exorcism lights the room, and lit screens stay lit.
  - Check that ticking the approval removes the séance at once (canvas back to the light token) and unticking brings it back, and that an at-peace notice and an all-at-peace Inbox are lit.
  - Test: add a case to `e2e/seance.spec.ts`. Not yet written, so this task stays open. Covers R2.2, R2.5.
- [ ] 10. [a11y] Axe on séance and lit screens.
  - Run the six screens at both viewports, séance and lit, with no serious violation.
  - Test: `e2e/a11y.spec.ts`. Confirm it covers the haunted notice and the haunted Inbox, and add cases if not. Covers R9.1, R9.3.
- [ ] 11. [e2e] The exported PDF stays lit.
  - Test: `e2e/draft.spec.ts` or the export spec: after approving in a séance screen, the exported document HTML resolves the light canvas and `surface`, and the 403 gates are unchanged. Covers R8, R10.3.
- [ ] 12. [manual] README and screenshots.
  - Keep the README description of the séance and the screenshots in `docs/screenshots/` in step with the build, and keep the in-sample caveat. Covers R10.6.
  - Test: none until `haunting-ux` task 19 (the image test) covers them.
- [ ] 13. [manual] Open questions.
  - Decide with the owner whether an unverified-only notice stays a séance (R2.1), and whether the "séance" naming shows up in copy.
