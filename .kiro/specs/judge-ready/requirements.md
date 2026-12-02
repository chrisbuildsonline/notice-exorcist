# Requirements: judge-ready (F33)

Our jury uses the hosted app. They should get through the courier specimen without guessing, see one recomputed total everywhere, and get a letter they could send.

## Facts about today's code

- The honesty rule `courier_importer_is_courier` flags `importer.name` and `importer.address` when the reader took the courier for the importer.
- On the courier specimen the reader puts `Tumbleweed Air Parcel` (the courier) as importer. The invoice prints `Marigold Thimble Studio`. `noticeType` is read as nothing.
- A flag carries `label`, `read`, `source` and an optional `note`. ConfirmForm shows the note under the field.
- A notice's printed total is compared with `totals.computedTotal`. That is the engine's sum of the same lines, where a line the engine cannot check (the courier's own 18.00 disbursement fee) counts as printed. `assessment.atStake` sums only the checked parts.
- The courier invoice prints invoice number `TAP-448120` and waybill `7731 0492 5586` (`notice.courier.invoiceNumber`, `notice.courier.waybill`).

## R1 The confirm step needs no guessing

1. WHEN a flag on `importer.name` or `importer.address` comes from the `courier_importer_is_courier` rule, THE flag SHALL carry the note `The reader read the courier here. Type the importer printed on the invoice, not the courier.`
2. WHEN a flag on `noticeType` has nothing read, THE flag SHALL carry the note `The title printed at the top of the paper.`
3. THE same flag SHALL carry a suggestion, the usual title for the notice kind: `Duty and Tax Invoice` for a courier duty invoice, `Notice of Action` for a CBP Form 29, `Request for Information` for a CBP Form 28.
4. WHEN a flag has a suggestion and nothing was read, ConfirmForm SHALL pre-fill the field with the suggestion. The user SHALL still be able to change it.

## R2 One recomputed total everywhere

1. WHEN a notice has `totals.computedTotal`, THE inbox row and the inbox heading SHALL show it. Otherwise they SHALL show `atStake` as today.
2. For the courier specimen the row and the notice SHALL both show 170.51, not 152.51.
3. WHEN the total's scope holds a line the engine cannot check, THE calculation formula SHALL read `total = the recomputed lines, plus lines the engine cannot check taken as printed`. Otherwise it SHALL read `total = the sum of the checked lines` as today.
4. WHEN the total's scope holds a line the engine cannot check, THE letter SHALL read `while the recomputed total, including the {fee name} of {amount} taken as printed, is {total}`. Otherwise it SHALL read `while the checked lines add up to {total}` as today.

## R3 A usable letter

1. THE draft SHALL start with three header paragraphs before the greeting:
   - `To: {addressee}`: the courier's name for a courier invoice, `U.S. Customs and Border Protection, port of {port}` for a Form 28 or 29.
   - `From: {importer name}, {importer address}`.
   - `Re: ` with the references printed on the paper. For the courier: invoice TAP-448120, waybill 7731 0492 5586 and entry ZZ9-0431962-4. For a Form 29: the entry number.
2. In the calculation trail, a fixed fee (formula `fee.mpf_informal`) SHALL have rounding `none, a fixed amount from the fee table`, not `none, a sum of figures already rounded`.
3. THE exported PDF SHALL print its `Not legal advice` footer line once per page, and not twice on the last page.
