# Tasks: judge-ready

Run `bun run test` and `bun run typecheck` after each task. Each task writes its named test first, sees it fail, then makes it pass. Each task names the test that covers it, and a task is ticked only when that test passes and the file exists (the `spec-task-has-test` hook checks this). Prerequisite for the tests: `bun run --cwd packages/tariff-data data:build`.

Test tags: `[integration]` Vitest under Node against the store and the recorded specimens · `[manual]` done by hand, no test.

All tasks are open. Tasks 1 to 3 are done by the agents; task 4 is done by a human before the full run.

---

- [x] 1. [integration] The confirm step needs no guessing.
  - Test first: `apps/web/lib/judge-ready.test.tsx`. File the recorded courier with `fileSpecimen` and an id. `noticeView` with `confirmationsFor` gives flags on `importer.name` and `importer.address` with the R1.1 note, and a `noticeType` flag with the R1.2 note and suggestion `Duty and Tax Invoice`. `renderToStaticMarkup` of ConfirmForm has that value pre-filled in an editable input, and the notes under the fields.
  - Then change `apps/web/lib/assess.ts` and `apps/web/components/ConfirmForm.tsx` (design 1).
  - Covers R1.1 to R1.4.
- [x] 2. [integration] One recomputed total everywhere.
  - Test first: more cases in `apps/web/lib/judge-ready.test.tsx`. The courier's inbox row and the inbox heading show 170.51, the same as the notice, not 152.51. The total's formula reads the R2.3 text for the courier and `total = the sum of the checked lines` for the Form 29. `buildDraft` uses the R2.4 sentence for the courier and today's sentence for the Form 29.
  - Then change `apps/web/lib/inbox.ts`, `apps/web/components/InboxRow.tsx`, `apps/web/lib/calc.ts` and `apps/web/lib/draft-builder.ts` (design 2).
  - Covers R2.1 to R2.4.
- [x] 3. [integration] A usable letter.
  - Test first: more cases in `apps/web/lib/judge-ready.test.tsx`. The courier draft's first three paragraphs are `To: Tumbleweed Air Parcel`, `From: Marigold Thimble Studio, ...` and `Re:` with TAP-448120, 7731 0492 5586 and ZZ9-0431962-4, all before the greeting. The Form 29 draft is addressed to CBP at its port and cites its entry number. The `fee.mpf_informal` step has rounding `none, a fixed amount from the fee table`. The PDF HTML has the `Not legal advice` footer once per page.
  - Then change `apps/web/lib/draft-builder.ts` and `apps/web/lib/pdf.ts` (design 3).
  - Covers R3.1 to R3.3.
- [ ] 4. [manual] Human steps outside the agents' allowlists.
  - Specimen order: check the courier still leads Try a specimen and the Form 29 comes second.
  - Existing tests whose expectations change: inbox row figures (152.51 becomes 170.51), the total formula and letter wording, the draft's paragraph count and hash, and the trail's rounding text.
  - e2e specs that check the inbox figure, the confirm step values, the draft text or the approval card counts.
  - `README.md`: the demo walk (the importer and title fields come with a note and a pre-filled title), the spec list ("Nineteen features") and the task counts.
  - `docs/DEVPOST.md`: the same demo walk changes.
  - Then run `bun run test`, `bun run typecheck` and `bun run e2e`, all green.
  - Test: none.
