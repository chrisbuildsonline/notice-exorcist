# Tasks: plain-language-export

Run `bun run test` and `bun run typecheck` after each task. Run `bun run e2e` for tasks tagged `[e2e]` or `[a11y]`. Each task names the test that covers it. A task is ticked only when its named test passes and the file exists (the `spec-task-has-test` hook checks this).

Test tags: `[unit]` Vitest on pure logic · `[css]` Vitest reading CSS or sources · `[e2e]` Playwright · `[a11y]` Playwright with axe-core · `[manual]` done by hand, no test.

## 1. Plain-language confirm form

- [x] 1. [unit] Plain labels in `labelOf`.
  - Line fields: `Duty rate`, `Duty amount`, `Value of the goods`, `Tariff code (HTS)`, `Quantity`, `Unit of quantity`, `Description of the goods`. Fee figure `<short fee name> amount` (`MPF amount`, `HMF amount`). Printed total figure `<total name> amount` (`Total duty amount`). For `form29_total_repeats_fee`: the name field is `Printed total`, its figure `MPF amount`.
  - Test: `apps/web/lib/labels.test.ts` (each label; sentence case; no schema name, uppercase micro label or bare abbreviation). Covers R1.1, R1.2, R1.3, R1.4.
- [x] 2. [unit] The confirm fields carry the labels, and the hint is a description.
  - `ConfirmForm.tsx` renders the label in `body` 500 `ink` (not the `label` micro style) and the hint `Read from <source>` as a `caption` linked by `aria-describedby`.
  - Test: `apps/web/lib/confirm.test.ts` (the demo Form 29's flagged fields and their labels; the hint is the description and not part of the name). Covers R1.1, R1.5.
- [x] 3. [e2e] The confirm step on the demo Form 29.
  - At 1440 and 390: fields found by accessible name (`Printed total`, `MPF amount`, `Duty rate`, ...), the description holds `Read from ...`, the submit is a secondary pill, and the screen has one near-black pill. Axe passes with no serious violation.
  - Test: `e2e/plain-language-export.spec.ts` (confirm cases). Covers R1.5, R1.6, R1.7, R6.4.

## 2. Visible export status

- [x] 4. [unit] Export status on the approval card.
  - After a successful `Export PDF` the helper line becomes `role=status` `PDF exported · <file name>`: check and words `calm-fg`, file name mono `text-muted`. An edit that clears the approval clears it. A failed export sets none and the toast says so. The pill stays enabled and keeps its style.
  - Test: `apps/web/components/ApprovalCard.test.tsx` (success, failure, edit clears it, second export replaces the name, no figure rendered). Covers R2.1, R2.3, R2.4, R2.5, R2.6, R6.3.
- [x] 5. [e2e] Export status on desktop and phone.
  - On the demo Form 29: export is blocked before the tick, then allowed; the status shows under the header pill at 1440 and in the sticky bar at 390; an edit clears it; the pill is the one near-black pill; the 403 gates are unchanged. Axe passes before and after export.
  - Test: `e2e/plain-language-export.spec.ts` (export status cases). Covers R2.1, R2.2, R2.3, R2.4, R6.2, R6.4.

## 3. Relevant CROSS rulings only

- [x] 6. [unit] Relevance check in `rulingsFor`.
  - Goods words are the ruling title before ` from <country>`. A ruling stays only when it shares a goods word with the line description, after dropping stop words and generic ruling words (tariff, classification, ruling, country, origin, marking) and folding plurals. With a printed code, text-search matches stay in that code's chapter. The subheading, heading, text order is kept.
  - Test: `apps/web/lib/tariff.test.ts` (plural folding, stop words, no ` from `, chapter limit; `Cotton waffle-weave kitchen towels` never gets N362359 "exfoliating cloth", and a towel ruling in the same heading is kept). Covers R3.1, R3.2, R3.3, R3.6, R3.7.
- [x] 7. [unit] The built index for the specimen.
  - With the built index, every ruling `rulingsFor` returns for each specimen line shares a goods word with that line, and line 1 of the Form 29 does not list N362359.
  - Test: `apps/web/lib/tariff.test.ts` (describe the built index; needs `data:build`). Covers R3.1, R3.6.
- [x] 8. [unit] One list for the panel and the draft, and the empty text.
  - The line panel and `draft-builder.ts` use the same list. The draft cites `rulings[0]` of it and cites none when it is empty. The panel's empty text says no ruling in the index matches these goods.
  - Test: `apps/web/lib/tariff.test.ts` (draft citation equals the panel's first ruling; empty list gives no citation and the empty text). Covers R3.4, R3.5.
- [x] 9. [e2e] No wrong ruling on screen or in the draft.
  - On the demo Form 29, the line 1 panel and the reply draft never show N362359.
  - Test: `e2e/plain-language-export.spec.ts` (rulings cases at both viewports). Covers R3.4, R3.5, R3.6.

## 4. README

- [x] 10. [unit] README is checked against the specs and the images.
  - `test/writeup.test.ts` recounts ticked and open tasks in `.kiro/specs/*/tasks.md`, checks the README's numbers and feature count against them, checks every spec folder is listed, checks that every image the README links exists, and checks the Run it section names the confirm step, `I approve this exact draft`, `Export PDF` and `PDF exported`.
  - Test: `test/writeup.test.ts`. Covers R4.1, R4.2, R4.3.
- [x] 11. [manual] Edit the README.
  - Replace "158 tasks are ticked; one is open" and the "Seven features" list with the real numbers and every spec folder. Extend the demo path with the confirm step, the checkbox, `Export PDF` and the `PDF exported` status. Keep the in-sample caveat. Do this last, after the other tasks are ticked, so the numbers are final.
  - Test: none; task 10 checks the result. Covers R4.1, R4.2, R4.4.

## 5. README screenshots

- [x] 12. [e2e] Shot script.
  - From an emptied store with the three specimens, with the viewport set to the page height, take `inbox`, `notice`, `drawer`, `exorcise` (1440) and `inbox-390`, `notice-390` into `test-results/readme/`. Assert each haunted screen is in the séance before the shot.
  - Test: `e2e/readme-shots.spec.ts`. Covers R5.2, R5.3, R5.4.
- [ ] 13. [manual] Re-shoot and copy.
  - Run `bun run e2e` on `e2e/readme-shots.spec.ts`, look at the six images (ink cards, full séance glow, no cut-off), and copy them to `docs/screenshots/` by hand. Check the README captions still describe them.
  - Test: none; task 10 checks that the files exist. Covers R5.1, R5.2.

## 6. Done

- [x] 14. [e2e] Full run.
  - `bun run test`, `bun run typecheck` and `bun run e2e` pass. The export, the 403 gates, `no-raw-money` and the axe scans are unchanged apart from the cases above.
  - Test: `e2e/plain-language-export.spec.ts` with the full suite. Covers R6.1, R6.2, R6.3, R6.4, R6.5.
