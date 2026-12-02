# Requirements: demo-polish

F31. Five fixes from our jury's pass over the hosted app. On the hero Form 29, Exorcise waits for the user to confirm a "Printed total" of 1038.23, which is the MPF row read a second time. After the exorcism the inbox headline shows the recomputed total, $17,151.72, not the $367.37 in dispute. Inbox rows truncate at 1440px with free space beside them. The approval card says every claim cites an HTS line, a CROSS ruling or a box on the notice, but the MPF reply cites a Federal Register fee table and 19 CFR. The line panel shows "via tariff-mcp" twice, and each chip holds its words twice.

No duty or fee figure changes. The approval gate does not change.

## R1. A fee row read twice among the totals

- R1.1 When the honesty guard has recorded rule `form29_total_repeats_fee` on `statedTotals[j].name` or `statedTotals[j].stated`, `assess` in `apps/web/lib/assess.ts` shall treat total j as the fee row read twice.
- R1.2 The paths of that total shall not be flags and shall not be confirm items.
- R1.3 That total shall never be taken as the printed total.
- R1.4 The assessment shall have a field `notes: string[]`. For each such total it shall hold one entry: `The reader listed the {fee name} row a second time among the totals. It is the same row, so it is counted once and not asked again.` With no such total, `notes` is empty.
- R1.5 Every other flag shall stay as it is. With `CONFIRM_BELOW` set, other low-confidence fields shall still wait for the user.
- R1.6 For the recorded hero Form 29, the assessment shall have no flag, so Exorcise opens with no confirm step.

## R2. The amount in dispute in the inbox heading

- R2.1 `apps/web/lib/inbox.ts` shall export `totalDisputed(views)`. It returns the sum of `totals.difference` over the views whose `totals.direction` is `'over'`, as one computed figure made with duty-engine `computeTotal` and `makeFig`, formula id `'notice.disputed'`.
- R2.2 When no view is over, `totalDisputed` shall return `null`.
- R2.3 When `totalDisputed` is not null, `InboxHeading` in `apps/web/components/EmptyInbox.tsx` shall show that figure under the label `In dispute`. `apps/web/app/page.tsx` passes it in.
- R2.4 When it is null, `InboxHeading` shall show the `Recomputed duty and fees` figure, as today.

## R3. Inbox rows wrap on wide screens

- R3.1 In `apps/web/components/InboxRow.tsx`, from `md` up, the title and the summary shall wrap. Neither carries `truncate` or `md:truncate`.
- R3.2 On a phone the title shall keep `line-clamp-2`.

## R4. The approval card names every kind of source

- R4.1 `apps/web/components/ApprovalCard.tsx` shall say: `Every claim cites its source: a box on the notice, an HTS line, a CROSS ruling, a Federal Register fee table or a rule in 19 CFR.`
- R4.2 The old sentence shall not appear.

## R5. One source chip, said once

- R5.1 `apps/web/components/LinePanel.tsx` shall export `SourceChip`.
- R5.2 The line panel shall show one chip, beside `Candidate HTS codes` only. None beside `CROSS rulings`.
- R5.3 The chip's text shall hold its words once: the visible label `via tariff-mcp` or `in-process`. The label is not `aria-hidden`, and the chip has no `sr-only` copy.
