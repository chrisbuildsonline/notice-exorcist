# Design: judge-ready (F33)

No engine change. No new dependency. Every figure keeps its provenance record; the new words quote figures only through provenance tokens.

## 1. Flag notes and the suggestion (R1)

- `apps/web/lib/assess.ts`: where the `courier_importer_is_courier` rule makes its flags on `importer.name` and `importer.address`, set `note` to the R1.1 text.
- In the same file, where `noticeType` is flagged with nothing read, set `note` to the R1.2 text.
- The flag gets an optional `suggestion: string`. It is fixed text chosen by notice kind (R1.3), not model output.
- `apps/web/components/ConfirmForm.tsx`: the field's default value is the read value; when that is empty and a suggestion exists, it is the suggestion. The input stays editable. The note still shows under the field.

## 2. One total (R2)

- `apps/web/lib/inbox.ts`: the row's figure is `totals.computedTotal` when present, else `atStake`. The inbox heading uses the same pick.
- `apps/web/components/InboxRow.tsx`: shows that figure with its provenance.
- `apps/web/lib/calc.ts`: the total's formula text depends on whether its scope holds a line the engine cannot check (R2.3).
- `apps/web/lib/draft-builder.ts`: the total sentence depends on the same test (R2.4). The fee name and amount come from the unchecked line as stated; the total is the computed token.

## 3. The letter (R3)

- `apps/web/lib/draft-builder.ts`: `buildDraft` puts three paragraphs before the greeting.
  - `To:` the courier name for a courier invoice; for a Form 28 or 29, `U.S. Customs and Border Protection, port of {port}` with the stated port.
  - `From:` the confirmed importer name and address.
  - `Re:` the printed references, in this order: invoice number, waybill, entry number. Missing ones are left out.
- These paragraphs add to the paragraph count, so the hash and the count on the approval card change. That is expected.
- The trail's rounding text for a step with formula `fee.mpf_informal` is `none, a fixed amount from the fee table`. Other sums keep `none, a sum of figures already rounded`.
- `apps/web/lib/pdf.ts`: the footer comes from one place, the per-page footer. The extra line at the end of the body is removed, so the last page shows it once.

## Test

`apps/web/lib/judge-ready.test.tsx` [integration], written in a later run. It uses the real recorded specimens: `fileSpecimen` with an id, `noticeView` with `confirmationsFor`, `buildDraft`, and `renderToStaticMarkup` of ConfirmForm.

- R1: the courier flags carry both notes; the `noticeType` flag suggests `Duty and Tax Invoice`; the ConfirmForm markup has that value in the input. The Form 29 and Form 28 suggestions match R1.3 where the flag arises.
- R2: the courier inbox row shows 170.51, the same as the notice. The formula and letter use the R2.3 and R2.4 wording for the courier and today's wording for the Form 29.
- R3: the courier draft starts with `To: Tumbleweed Air Parcel`, `From: Marigold Thimble Studio, ...` and a `Re:` line with TAP-448120, 7731 0492 5586 and ZZ9-0431962-4. The Form 29 draft is addressed to CBP at its port with its entry number. The `fee.mpf_informal` step has the new rounding text. The PDF HTML has the footer text once per page.
