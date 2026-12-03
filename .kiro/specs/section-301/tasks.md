# Tasks: section-301

Run `bun run test` and `bun run typecheck` after each task. Each task writes its named test first, sees it fail, then makes it pass. Each task names the test that covers it, and a task is ticked only when that test passes and the file exists (the `spec-task-has-test` hook checks this). Prerequisite for the tests: `bun run --cwd packages/tariff-data data:build`.

Test tags: `[unit]` Vitest under Node with no index · `[integration]` Vitest under Node against the built tariff index and the recorded specimens · `[manual]` done by hand, no test.

All tasks are open. Tasks 1 to 3 are done by the agents; task 4 is done by a human before the full run.

---

- [x] 1. [unit] Section 301 lookups from the snapshot.
  - Test first: `apps/web/lib/section301.test.ts`. `listOf('4202.32.10.00')` is List 3 at `25%` via `9903.88.03`. `listOf('6302.91.00')` is List 4A at `7.5%` via `9903.88.15`. `listOf('3924.10.40')` is `null`. `listByHeading('9903.88.03')` is List 3; an unknown heading gives `null`. `originOf('Card wallets (origin: Vietnam)')` is `Vietnam`; a description with no origin gives `null`. The edition is exported.
  - Then write `apps/web/lib/section301.ts` (design 1).
  - Covers R1.1 to R1.5.
- [x] 2. [integration] Section 301 lines are checked.
  - Test first: more cases in `apps/web/lib/section301.test.ts`. Build a Form 29 reading from the recorded hero reading as `apps/web/lib/rate-check.test.ts` does. Give the line descriptions `(origin: Vietnam)` or `(origin: China)`, and add a fifth line: hts `9903.88.03`, rate text `25%`, the value of line 2, description `Section 301 duty on line 2`, then `assess`.
  - Line 2 from Vietnam: the fifth line is `not_china`, computed duty 0.00 with provenance `computed` and a source naming List 3 and 9903.88.03, and it disagrees.
  - Line 2 from China: the fifth line is `ok`. With rate text `7.5%` it is `rate`, recomputed at 25%, and disagrees.
  - Point the fifth line at a line whose code is on no list: `not_listed`, duty 0.00.
  - A China line on a list that no fifth line covers: `missing`, duty unchanged. Lines without any of this have no `section301`.
  - Then change `apps/web/lib/assess.ts` (design 2).
  - Covers R2.1 to R2.11.
- [x] 3. [integration] The line panel says what was checked for Section 301.
  - Test first: more cases in `apps/web/lib/section301.test.ts`. `checkedSentence(line)` from `apps/web/components/LinePanel.tsx` ends with the exact R3.2 to R3.7 sentence for each state, followed once by the R3.8 sentence, and no longer holds the old "not in the snapshot" sentence.
  - Then change `apps/web/components/LinePanel.tsx` (design 3).
  - Covers R3.1 to R3.8.
- [ ] 4. [manual] Human steps outside the agents' allowlists.
  - Specimen: decide whether a specimen gets origins and a Section 301 line, then regenerate with `bun run specimens:generate` and record its reading.
  - Existing tests whose expectations change: any test that checks the old "Section 301 and other Chapter 99 duties are not in the snapshot and are not checked." sentence, in Vitest and in e2e.
  - Decide the open cases in design.md (no `line N`, unknown heading).
  - `README.md`: what is checked, the spec list ("Twenty-one features") and the task counts.
  - `docs/DEVPOST.md`: the same wording on what is checked.
  - Then run `bun run test`, `bun run typecheck` and `bun run e2e`, all green.
  - Test: none.
- [x] 5. [integration] The reply letter states the Section 301 finding.
  - Test first: more cases in `apps/web/lib/section301.test.ts`. File the bundled specimen `specimen-5-form29-301` with `fileSpecimen` under `freshDataDir`, confirm the flagged fields as read, as `apps/web/lib/dispute-route.test.ts` does, and call `buildDraft`. Pass tariff results for line 2 with a printed candidate and a ruling, to show both sentences are left out.
  - Line 2 is the `not_china` Section 301 line (List 3, `9903.88.03`, U.S. note 20(f)) covering line 1, polyester backpacks of origin Vietnam: stated $24,100.00, recomputed $0.00.
  - The paragraphs hold the R4.3 sentence with Vietnam. The citation of R4.7 is there once. Line 2's paragraph has no `Applying` sentence, no printed-rate sentence and no CROSS ruling sentence.
  - Then change `apps/web/lib/draft-builder.ts` (design 4).
  - Covers R4.1 to R4.8.
- [x] 6. [integration] What this means states the Section 301 finding.
  - Test first: more cases in `apps/web/lib/section301.test.ts`. `explainLine(line)` from `apps/web/lib/explain.ts` gives the exact R5.2 to R5.5 text for the `not_china`, `not_listed`, `rate` and `ok` lines that task 2's cases build. A line with no `section301` (line 2 of the plain reading) keeps today's text for its state. Exact text means the guard dropped no sentence.
  - Then change `apps/web/lib/explain.ts` (design 5).
  - Covers R5.1 to R5.7.
