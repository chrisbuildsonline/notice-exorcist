# Tasks: courier-hero

Run `bun run test` and `bun run typecheck` after each task. Each task writes its named test first, sees it fail, then makes it pass. Each task names the test that covers it, and a task is ticked only when that test passes and the file exists (the `spec-task-has-test` hook checks this). Prerequisite for the tests: `bun run --cwd packages/tariff-data data:build`.

Test tags: `[unit]` Vitest on the duty engine alone · `[integration]` Vitest under Node against the store and the recorded courier specimen · `[manual]` done by hand, no test.

Tasks 1 to 5 are ticked; task 6 is open. Tasks 1 to 5 are done by the agents; task 6 is done by a human before the full run.

---

- [x] 1. [unit] The informal-entry MPF.
  - Test first: `packages/duty-engine/src/mpf-informal.test.ts`. The fee table has one `mpf_informal` entry with amount 2.77 and no rate, and both R1.2 quotes appear in `data/sources/fy2027-user-fees-notice.txt`. `computeInformalMpf` for 2026-10-14 returns 2.77 with `tariff` provenance and formula id `fee.mpf_informal`. For 2026-09-30 it returns unsupported `no_fee_table_for_date`. It is exported from `src/index.ts`.
  - Then change `data/fees.json`, `src/fee-table.ts`, `src/fees.ts` and `src/index.ts` (design 1, 2).
  - Covers R1.1 to R1.5.
- [x] 2. [integration] Assessment picks the informal fee.
  - Test first: `apps/web/lib/courier-hero.test.tsx`. In a fresh store from `apps/web/lib/test-env.ts`, file the recorded courier and let it settle. Its MPF line has formula id `fee.mpf_informal`, computed 2.77, stated 34.58, and is flagged. The three duty lines are not flagged. The total is 170.51, direction `'over'`, difference 31.81. The Form 29's MPF still uses `computeMpf`.
  - Then change `apps/web/lib/assess.ts` (design 3).
  - Covers R2.1 to R2.3.
- [x] 3. [integration] Specimen order.
  - Test first: more cases in `apps/web/lib/courier-hero.test.tsx`. `SPECIMENS` ids are `specimen-3-courier`, `specimen-2-form29`, `specimen-1-form28` in that order. `specimenStake` uses the courier, with stated 202.32 and computed 170.51.
  - Then change `apps/web/lib/db.ts` (design 4).
  - Covers R3.1, R3.2.
- [x] 4. [integration] The stake names the courier invoice.
  - Test first: more cases in `apps/web/lib/courier-hero.test.tsx`. The `StakeHero` and `SpecimenCard` markup for the courier stake has `Specimen courier duty invoice`, `The invoice bills`, `Recomputed:`, the R4.3 coverage sentence and the R4.4 why sentence, and not `CBP Form 29`.
  - Then change `apps/web/components/StakeHero.tsx` and `apps/web/components/SpecimenCard.tsx` (design 5).
  - Covers R4.1 to R4.4.
- [x] 5. [integration] The reply draft.
  - Test first: more cases in `apps/web/lib/courier-hero.test.tsx`. `buildDraft` for the courier has a fee paragraph with 34.58 and 2.77 and no rate, and a citation of kind `fee` for the fee table entry. Every figure in the draft has provenance.
  - Then change `feeBasis` and the fee paragraph in `apps/web/lib/draft-builder.ts` (design 6).
  - Covers R5.1, R5.2.
- [ ] 6. [manual] Human steps outside the agents' allowlists.
  - Existing tests that pin the Form 29 as the hero, or the old courier MPF, get the matching change.
  - `packages/duty-engine/src/fee-table.test.ts`: it expects every entry to have a rate; allow an entry with a fixed amount.
  - e2e specs that open Try a specimen and expect the Form 29.
  - The courier specimen files in `fixtures/specimens/`: check they match the facts at the top of `requirements.md` and `specimen-3-courier.fields.json`.
  - `README.md`: the hero paragraph, the demo walk, the screenshots, the spec list ("Nineteen features") and the task counts.
  - `docs/DEVPOST.md`: lead with the courier invoice; the Form 29 is the second example.
  - Then run `bun run test`, `bun run typecheck` and `bun run e2e`, all green.
  - Test: none.
