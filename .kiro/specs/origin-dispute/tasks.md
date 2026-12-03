# Tasks: origin-dispute

Run `bun run test` and `bun run typecheck` after each task. Each task writes its named test first, sees it fail, then makes it pass. Each task names the test that covers it, and a task is ticked only when that test passes and the file exists (the `spec-task-has-test` hook checks this). Prerequisite for the tests: `bun run --cwd packages/tariff-data data:build`.

Test tags: `[unit]` Vitest under Node with no index · `[integration]` Vitest under Node against the built tariff index and the recorded specimens · `[manual]` done by hand, no test.

Tasks 1 to 5 and 7 are done by the agents; task 6 is done by a human before the full run.

All tests are in one file, `apps/web/lib/origin-dispute.test.tsx`. It files the bundled specimens with `fileSpecimen` under `freshDataDir` and confirms the flagged fields as read, as `apps/web/lib/dispute-route.test.ts` does.

---

- [x] 1. [integration] A listed line with no printed origin is origin unknown.
  - Test first: `apps/web/lib/origin-dispute.test.tsx`. On `specimen-3-courier`, the lines with hts `7117.19.90.00` and `6307.10.20` have `section301` with state `origin_unknown`, List 4A, `origin: null` and `covered` equal to their hts. Their duty and state are as before. `explainLine` gives each the text a `missing` line gets.
  - Then change `apps/web/lib/assess.ts` and `apps/web/lib/explain.ts` (design 1).
  - Covers R1.1 to R1.4.
- [x] 2. [integration] The line panel says what was checked.
  - Test first: more cases in `apps/web/lib/origin-dispute.test.tsx`. On `specimen-3-courier`, the MPF line gives `checkedSentence` `''`, and the two List 4A lines give the exact R2.3 sentence followed once by the exclusions sentence. On `specimen-5-form29-301`, line 2 gives the exact R2.4 sentence followed once by the exclusions sentence, and its panel shows the R2.6 paragraph and no Candidate HTS codes or CROSS rulings sections.
  - Then change `apps/web/components/LinePanel.tsx` (design 2).
  - Covers R2.1 to R2.6.
- [x] 3. [integration] The letter asks for the basis of an origin finding and ends like a letter.
  - Test first: more cases in `apps/web/lib/origin-dispute.test.tsx`. On `specimen-5-form29-301`, `buildDraft` gives the paragraph with the `not_china` sentence followed by the exact R3.1 sentences with Vietnam. After the closing paragraph come `Sincerely,`, `[Your name]`, `[Your title]`, the importer's name and the build date (like `3 December 2026`), then `Enclosures: the calculation trail` with the exact R3.4 text for line 2.
  - Then change `apps/web/lib/draft-builder.ts` (design 3).
  - Covers R3.1 to R3.4.
- [x] 4. [integration] Letter figures show the amount only.
  - Test first: more cases in `apps/web/lib/origin-dispute.test.tsx`. `renderToStaticMarkup` of `DraftEditor` for the `specimen-5-form29-301` draft shows `$24,100.00` with no `(stated)` or `(computed)` in the letter body, and the token's title and accessible description name its provenance. `pdfHtml` shows the letter figures with no tag and keeps the tags in the calculation trail.
  - Then change `apps/web/components/DraftEditor.tsx` and `apps/web/lib/pdf.ts` (design 4).
  - Covers R4.1 to R4.3.
- [x] 5. [integration] Duty-free and no-301 lines say so in the trail.
  - Test first: more cases in `apps/web/lib/origin-dispute.test.tsx`. On `specimen-4-form29-rate`, line 3 (9403.60.80 at Free) has formula `This line is duty-free under HTS 9403.60.80`, and no trail text holds `× rate (Free)` or `× 0`. On `specimen-5-form29-301`, line 2's formula is the exact R5.4 text with `9903.88.03` and Vietnam.
  - Then change `apps/web/lib/calc.ts` and `apps/web/lib/assess.ts` (design 5).
  - Covers R5.1 to R5.5.
- [ ] 6. [manual] Human steps outside the agents' allowlists.
  - Existing tests whose expectations change: tests that check the old 301 sentences on 9903.88 lines, the checked sentence on fee lines, the candidate and ruling sections on 9903.88 lines, figure tags in the letter, the end of the draft, and the `× rate (Free)` trail, in Vitest and in e2e.
  - Decide the open cases in design.md (`{n}` in R3.4, more than one `not_china` line).
  - `README.md`: what is checked, the spec list ("Twenty-two features" becomes twenty-three, with `origin-dispute`) and the task counts.
  - `docs/DEVPOST.md`: the same wording on what is checked and on the letter.
  - For R6: in `apps/web/lib/section301.test.ts`, the case `a covered line from Vietnam has no section301` expects the `charged` state instead.
  - Then run `bun run test`, `bun run typecheck` and `bun run e2e`, all green.
  - Test: none.
- [x] 7. [integration] A product line whose 301 duty is on a 9903.88 line says where it is charged.
  - Test first: more cases in `apps/web/lib/origin-dispute.test.tsx`. On `specimen-5-form29-301`, line 1 has `section301` state `charged`, List 3, heading `9903.88.03`, `covered` its own hts and `chargedOn` 2; line 3 has List 4A, heading `9903.88.15` and `chargedOn` 4. Their duty and state are as before, and `explainLine` gives each the text a `missing` line gets. Their checked sentences are the rate-check sentence, then the exact R6.5 sentence, then the exclusions sentence once, and neither holds `this line has no 301 duty`.
  - Then change `apps/web/lib/assess.ts`, `apps/web/lib/explain.ts` and `apps/web/components/LinePanel.tsx` (design 6).
  - Covers R6.1 to R6.6.
