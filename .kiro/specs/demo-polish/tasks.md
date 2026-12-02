# Tasks: demo-polish

Run `bun run test` and `bun run typecheck` after each task. Each task writes its named test first, sees it fail, then makes it pass. Each task names the test that covers it, and a task is ticked only when that test passes and the file exists (the `spec-task-has-test` hook checks this). Prerequisite for the tests: `bun run --cwd packages/tariff-data data:build`.

Test tags: `[integration]` Vitest under Node against the store and the recorded hero · `[component]` Vitest with `renderToStaticMarkup` · `[manual]` done by hand, no test.

Tasks 1 to 6 are open. Tasks 1 to 5 are done by the agents; task 6 is done by a human before the full run.

---

- [ ] 1. [integration] The repeated fee total.
  - Test first: `apps/web/lib/repeat-fee-total.test.ts`. In a fresh store from `apps/web/lib/test-env.ts`, file the hero with `fileSpecimen` and let it settle. Its reading has an honesty record with rule `form29_total_repeats_fee` on a `statedTotals[j]` path. `noticeView` with `confirmationsFor` gives an assessment with no flag and no confirm item, and no flag or confirm item path starts with `statedTotals[j]`. The printed total is not total j. `notes` has exactly one entry, the R1.4 text with the fee name of total j. The stated values of total j are still in the reading. With `CONFIRM_BELOW` set above the confidence of another field, that field is still flagged and still a confirm item, and total j still is not.
  - Then change `assess` in `apps/web/lib/assess.ts` (design 1).
  - Covers R1.1 to R1.6.
- [ ] 2. [integration] The amount in dispute.
  - Test first: more cases in `apps/web/lib/repeat-fee-total.test.ts`. For the hero view, `totals.direction` is `'over'` and `totalDisputed([view])` is a computed figure with formula id `'notice.disputed'` and value equal to the view's `totals.difference` (367.37). `totalDisputed([])` is `null`, and so is `totalDisputed` of a list whose views are not over.
  - Then add `totalDisputed` to `apps/web/lib/inbox.ts` and pass it from `apps/web/app/page.tsx` (design 2).
  - Covers R2.1, R2.2.
- [ ] 3. [component] The inbox heading.
  - Test first: `apps/web/components/demo-polish.test.tsx`. `InboxHeading` with a disputed figure renders `In dispute` and that figure, and not `Recomputed duty and fees`. With the disputed figure null it renders `Recomputed duty and fees` and its figure, and not `In dispute`.
  - Then change `InboxHeading` in `apps/web/components/EmptyInbox.tsx` (design 2).
  - Covers R2.3, R2.4.
- [ ] 4. [component] Inbox rows wrap.
  - Test first: more cases in `apps/web/components/demo-polish.test.tsx`. In the markup of `InboxRow`, the title and the summary have no `truncate` and no `md:truncate` class, and the title has `line-clamp-2`.
  - Then change `apps/web/components/InboxRow.tsx` (design 3).
  - Covers R3.1, R3.2.
- [ ] 5. [component] The approval card and the source chip.
  - Test first: more cases in `apps/web/components/demo-polish.test.tsx`. `ApprovalCard` renders the R4.1 sentence and not `Every claim cites an HTS line, a CROSS ruling or a box on the notice`. `SourceChip` for each source renders its label once in its text, with no `aria-hidden` and no `sr-only`. `LinePanel` renders one chip, after `Candidate HTS codes` and before `CROSS rulings`, and `via tariff-mcp` appears once in its text.
  - Then change `apps/web/components/ApprovalCard.tsx` and `apps/web/components/LinePanel.tsx` (design 4, 5).
  - Covers R4.1, R4.2, R5.1 to R5.3.
- [ ] 6. [manual] Human steps outside the agents' allowlists.
  - `e2e/helpers.ts`: skip the confirm post when nothing is flagged.
  - Existing tests that pinned the old confirm step on the hero get the matching change.
  - The notice page plausibility line: check it reads right with no confirm step.
  - `README.md`: add `demo-polish` to the spec list, change "Seventeen features" to "Eighteen features", update the task counts, and rewrite demo step 2, which no longer asks to confirm a Printed total.
  - `docs/DEVPOST.md`: the hero opens with no confirm step, and the inbox heading shows the amount in dispute.
  - Then run `bun run test`, `bun run typecheck` and `bun run e2e`, all green.
  - Test: none.
