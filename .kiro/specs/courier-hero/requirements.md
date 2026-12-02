# Requirements: courier-hero

F32. The courier duty invoice becomes the hero specimen. The Form 29 stays as the second example.

Why: the jury says the hero's error (a Form 29 MPF with no cap) is staged, because CBP's own systems compute the MPF. Small sellers are overcharged on courier duty invoices. The courier specimen now carries a statutory error that a source proves.

The courier specimen (`fixtures/specimens/specimen-3-courier.*`) and its recorded reading were changed by a human. It has an entered value of 2180.00 and an entry date of 2026-10-14. Its three duty lines are right: 94.60, 28.62 and 26.52. A fee row named `Merchandise Processing Fee (informal entry)` charges 34.58, the formal-entry MPF minimum. A `Duty disbursement fee` of 18.00 is the courier's own fee and is not checked. Total payable is 202.32.

Sources. A shipment of 2,500 dollars or less may be entered informally (19 CFR 143.21(a)). The FY 2027 informal-entry MPF, automated and not prepared by CBP personnel, is 2.77 (CBP Dec. 26-14, 91 FR 48398, July 31, 2026, Table 2, row (a)(10)(C)(i), 19 CFR 24.23(b)(2)(i)). It is in force from 2026-10-01 to 2027-09-30. The engine's total is 170.51, an overcharge of 31.81.

## R1. The informal-entry MPF in the duty engine

1. The fee table (`packages/duty-engine/src/fee-table.ts`, `packages/duty-engine/data/fees.json`) SHALL have a fee `mpf_informal` with a fixed amount instead of a rate.
2. The `mpf_informal` entry SHALL quote the saved source `data/sources/fy2027-user-fees-notice.txt` verbatim, with these two quotes:
   - `set forth in this notice for Fiscal Year 2027 are required as of October 1, 2026.`
   - `(a)(10)(C)(i)......................... (b)(2)(i)................ Fee: Informal Entry or 2.77 Release; Automated and Not Prepared by CBP Personnel.`
3. `computeInformalMpf({ entryDate, table })` in `src/fees.ts` SHALL return the fixed amount with `tariff` provenance and formula id `fee.mpf_informal` when a table entry covers the entry date.
4. WHEN no table entry covers the entry date, `computeInformalMpf` SHALL return unsupported with reason `no_fee_table_for_date`.
5. `computeInformalMpf` SHALL be exported from `src/index.ts`.

## R2. Assessment picks the informal fee

1. WHEN an MPF fee line's printed name contains `informal` in any case, `apps/web/lib/assess.ts` SHALL check it with `computeInformalMpf` and not with `computeMpf`.
2. Other MPF fee lines SHALL still be checked with `computeMpf`.
3. For the recorded courier, the assessment SHALL give a total of 170.51, an over direction and a difference of 31.81.

## R3. Specimen order

1. `SPECIMENS` in `apps/web/lib/db.ts` SHALL list `specimen-3-courier` first, then `specimen-2-form29`, then `specimen-1-form28`.
2. Try a specimen and the landing stake SHALL use the courier invoice.

## R4. The stake names the courier invoice

1. `apps/web/components/StakeHero.tsx` and `apps/web/components/SpecimenCard.tsx` SHALL name the specimen by its kind, `Specimen courier duty invoice`, and not `CBP Form 29`.
2. For an invoice, the stake SHALL say `The invoice bills` and `Recomputed:`.
3. The coverage sentence SHALL say that the engine checks the line duties at the printed rates and the MPF for an informal entry from the FY 2027 fee table, that the courier's own fees are taken as printed, and that Section 301, Chapter 99, AD/CVD and other additional duties are not checked.
4. For this case the why sentence SHALL be: `It charges a Merchandise Processing Fee of $34.58, the formal-entry minimum, on an informal entry; the FY 2027 fee table sets the informal-entry MPF at $2.77 (CBP Dec. 26-14).`

## R5. The reply draft

1. `feeBasis` in `apps/web/lib/draft-builder.ts` SHALL handle formula id `fee.mpf_informal`, with no rate.
2. The fee paragraph SHALL state the fixed amount and cite the fee table as a citation of kind `fee`.
