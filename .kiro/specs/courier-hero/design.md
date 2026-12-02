# Design: courier-hero

The engine gains one fixed fee. The web app picks it by the printed fee name, puts the courier invoice first, and words the stake and the draft for it. No model computes a figure.

## 1. Fee table entry (R1.1, R1.2)

- `packages/duty-engine/data/fees.json` gets an entry with fee `mpf_informal`, valid from 2026-10-01 to 2027-09-30, `amount` `"2.77"` and no `rate`, `min` or `max`.
- The entry's source names CBP Dec. 26-14, 91 FR 48398, Table 2, row (a)(10)(C)(i), 19 CFR 24.23(b)(2)(i), and the saved file `data/sources/fy2027-user-fees-notice.txt`.
- Its quotes are the two R1.2 strings, copied byte for byte from that file.
- `src/fee-table.ts` widens the entry type so an entry has either a rate or a fixed amount, and validates that the quotes appear in the saved source.

## 2. computeInformalMpf (R1.3 to R1.5)

- `computeInformalMpf({ entryDate, table })` finds the `mpf_informal` entry whose date range holds `entryDate`.
- Found: it returns the amount as a decimal.js figure with `tariff` provenance, formula id `fee.mpf_informal`, the entry's source, and the inputs `entryDate` and `amount`. There is no rounding step, since the amount is already in cents.
- Not found: it returns `{ kind: 'unsupported', reason: 'no_fee_table_for_date' }`.
- It does no I/O. `src/index.ts` exports it.

## 3. Assessment (R2)

- In `apps/web/lib/assess.ts`, the MPF branch tests the fee line's printed name with `/informal/i`.
- A match calls `computeInformalMpf` with the notice's entry date. Anything else keeps `computeMpf`.
- Stated and computed fees are compared as before. The 34.58 stated MPF is flagged against 2.77.
- The `Duty disbursement fee` is not an MPF or HMF line, so it is taken as printed, as today.
- Recorded courier: 94.60 + 28.62 + 26.52 + 2.77 + 18.00 = 170.51, against 202.32 printed: over by 31.81.

## 4. Specimen order (R3)

- `SPECIMENS` in `apps/web/lib/db.ts` becomes `specimen-3-courier`, `specimen-2-form29`, `specimen-1-form28`.
- Try a specimen and `specimenStake` both take the first entry, so both move to the courier invoice.

## 5. Stake wording (R4)

- `StakeHero.tsx` and `SpecimenCard.tsx` take the label from the specimen's kind: `Specimen courier duty invoice` for the courier.
- For an invoice the lead says `The invoice bills` and the second figure is introduced with `Recomputed:`.
- The coverage sentence and the why sentence are fixed text chosen by kind and by the flagged formula id. The figures in them come from provenance records, not literals.

## 6. Draft (R5)

- `feeBasis` in `apps/web/lib/draft-builder.ts` gets a `fee.mpf_informal` case that returns the fixed amount and no rate.
- The fee paragraph for that case states the printed fee, the fixed amount from the fee table, and the difference.
- It cites the fee table entry as a citation of kind `fee`.

## Out of scope

- The courier's own fees are never checked.
- Form 29 logic does not change.
