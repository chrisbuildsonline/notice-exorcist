# Design: demo-polish

Five small changes in `apps/web`. No package changes, no schema changes, no new dependency.

## 1. Repeated fee total (R1)

`assess` in `apps/web/lib/assess.ts` reads `r.honesty` before it builds flags.

- Collect the indexes j where an honesty record has rule `form29_total_repeats_fee` and path `statedTotals[j].name` or `statedTotals[j].stated`.
- Skip both paths of each such total when building flags and confirm items. Only these paths are skipped; the `CONFIRM_BELOW` check and every other rule run as today.
- Leave those totals out when choosing the printed total.
- Add `notes: string[]` to the assessment type. Push one note per repeated total, with `{fee name}` taken from the stated name of that total, as read. The note is fixed text; it holds no figure.
- The stated values stay in the reading. Nothing is overwritten or deleted.

The hero Form 29 recording has one such total, the MPF row. With it skipped, the hero has no flag, so the confirm step does not show.

## 2. Amount in dispute (R2)

`totalDisputed(views)` in `apps/web/lib/inbox.ts`:

- Keep the views whose `totals.direction` is `'over'`. If there are none, return `null`.
- Pass their `totals.difference` figures to duty-engine `computeTotal`, and wrap the result with `makeFig` under formula id `'notice.disputed'`. The figure keeps `computed` provenance with its inputs. No arithmetic outside duty-engine.

`apps/web/app/page.tsx` calls it on the views it already builds and passes the result to `InboxHeading`. `InboxHeading` in `apps/web/components/EmptyInbox.tsx` renders the figure under `In dispute` when it is given, and the `Recomputed duty and fees` figure otherwise. Both render through the existing figure component, so provenance checks still apply.

## 3. Row wrapping (R3)

In `apps/web/components/InboxRow.tsx`, remove `truncate` and `md:truncate` from the title and the summary. The title keeps `line-clamp-2` below `md` and drops the clamp from `md` up (`md:line-clamp-none`).

## 4. Approval card sentence (R4)

Replace the sentence in `apps/web/components/ApprovalCard.tsx` with the R4.1 text. The citation count shown on the card does not change.

## 5. Source chip (R5)

Export `SourceChip` from `apps/web/components/LinePanel.tsx`. It renders one element whose text is the label, `via tariff-mcp` or `in-process`, with no `aria-hidden` and no `sr-only` span. The panel renders it beside the `Candidate HTS codes` heading and no longer beside `CROSS rulings`.

## Tests

- `apps/web/lib/repeat-fee-total.test.ts` [integration]: R1 and R2 on the real recorded hero, filed with `fileSpecimen` in a fresh store from `apps/web/lib/test-env.ts`, viewed with `noticeView` and `confirmationsFor`.
- `apps/web/components/demo-polish.test.tsx` [component]: R2 heading markup, R3, R4 and R5, with `renderToStaticMarkup`.

## Outside the allowlist

`e2e/helpers.ts` posts confirmations for the hero; it must skip that post when nothing is flagged. Existing tests that pin the old confirm step, the notice page plausibility line, `README.md` and `docs/DEVPOST.md` need changes too. Task 6 lists them for the human.
