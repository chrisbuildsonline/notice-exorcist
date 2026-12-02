# Tasks: rate-check

Run `bun run test` and `bun run typecheck` after each task. Each task writes its named test first, sees it fail, then makes it pass. Each task names the test that covers it, and a task is ticked only when that test passes and the file exists (the `spec-task-has-test` hook checks this). Prerequisite for the tests: `bun run --cwd packages/tariff-data data:build`.

Test tags: `[integration]` Vitest under Node against the built tariff index and the recorded specimens · `[manual]` done by hand, no test.

All tasks are open. Tasks 1 to 3 are done by the agents; task 4 is done by a human before the full run.

---

- [x] 1. [integration] The general rate of a printed code.
  - Test first: `apps/web/lib/rate-check.test.ts`. `generalRate('6302.91.00')` gives text `9.2%`. `generalRate('4202.32.10.00')` gives `12.1¢/kg + 4.6%`, its 8-digit parent's rate. A code not in the snapshot gives `null`. Each result carries the edition.
  - Then change `apps/web/lib/tariff.ts` (design 1).
  - Covers R1.1 to R1.4.
- [x] 2. [integration] Each duty line is checked against the snapshot rate.
  - Test first: more cases in `apps/web/lib/rate-check.test.ts`. Take the recorded Form 29 hero reading as `apps/web/lib/repeat-fee-total.test.ts` does. Set line 2's rate text to `20%` and its printed duty to `11574.00`, then `assess`. Line 2 has `rateCheck.state` `differs`, a duty of 3187.16 with rate provenance `tariff` and source `HTS {code} general rate, {edition}`, and disagrees. Its printed rate is still `20%`, `stated`. The unchanged lines are `matches` and compute as before.
  - Then change `apps/web/lib/assess.ts` (design 2).
  - Covers R2.1 to R2.7.
- [x] 3. [integration] The line panel says what was checked.
  - Test first: more cases in `apps/web/lib/rate-check.test.ts`. `checkedSentence(line)` from `apps/web/components/LinePanel.tsx` gives the exact R3.2, R3.3 and R3.4 sentences, each followed by the R3.5 sentence.
  - Then change `apps/web/components/LinePanel.tsx` (design 3).
  - Covers R3.1 to R3.6.
- [ ] 4. [manual] Human steps outside the agents' allowlists.
  - Existing tests whose expectations change: any specimen line whose printed rate differs from the snapshot now disagrees, and its duty, totals, draft text and hash change. Check the courier invoice lines too.
  - e2e specs that check the line panel text or the line states.
  - Decide the state for a snapshot rate that `parseRateText` cannot parse (design 2, open case).
  - `README.md`: what Verified means, the spec list ("Twenty features") and the task counts.
  - `docs/DEVPOST.md`: the same wording on what is checked.
  - Then run `bun run test`, `bun run typecheck` and `bun run e2e`, all green.
  - Test: none.
