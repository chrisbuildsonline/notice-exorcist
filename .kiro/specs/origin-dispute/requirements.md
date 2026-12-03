# Requirements: origin-dispute

F36. A juror said three things. When CBP charges Section 301 on goods printed as not of China, the real cause is usually an origin or transshipment finding, so the reply must ask for its basis and enclose origin evidence. A line with no printed origin whose code is on a list must say Section 301 may apply, not that no 301 duty is due. The letter should read like a real letter.

## R1. Origin unknown

- R1.1 `Section301['state']` in `apps/web/lib/assess.ts` shall include `'origin_unknown'`.
- R1.2 When a product line (hts not under 9903.88) prints no `(origin: X)` in its description, its code is on a list (`listOf`), and no 301 line covers it, `assess` shall give it `section301` `{ state: 'origin_unknown', list, heading, rate, note, edition, origin: null, covered: hts }`.
- R1.3 An `origin_unknown` finding shall not change the line's duty or its state.
- R1.4 `explainLine` in `apps/web/lib/explain.ts` shall treat `origin_unknown` like `missing` and give today's text.

## R2. Line panel

- R2.1 `checkedSentence(line)` in `apps/web/components/LinePanel.tsx` shall return `''` for a line with no hts, such as the MPF.
- R2.2 The panel shall render the checked paragraph only when it is not empty.
- R2.3 For `origin_unknown` the 301 sentence shall be: `Origin unknown: Section 301 {list} ({heading}) lists this code at {rate} for products of China, and the notice prints no origin, so Section 301 may apply.` The rate-check sentence (rate-check R3) still comes first, so the checked paragraph is the rate-check sentence, then this sentence, then the exclusions sentence once.
- R2.4 For a 9903.88 line in state `not_china`, `not_listed`, `rate` or `ok`, the 301 sentence shall be only: `Checked against Section 301 {list} ({heading}, HTS {edition} {note}).` The explanation already states the finding.
- R2.5 The exclusions sentence shall still follow once.
- R2.6 On a 9903.88 line, the Candidate HTS codes and CROSS rulings sections shall be replaced by one paragraph: `No HTS candidates or CROSS rulings: {hts} is a chapter 99 heading for an additional duty, not a classification of goods.`

## R3. Reply letter

- R3.1 In `apps/web/lib/draft-builder.ts`, the paragraph with the `not_china` sentence shall go on: `If CBP has found that these goods are of Chinese origin, for example after a review of where they were last substantially transformed or whether they were transshipped, we ask for the basis of that finding. We enclose evidence of their {origin} origin, listed below.`
- R3.2 After the closing paragraph, the letter shall end with the paragraphs `Sincerely,`, `[Your name]`, `[Your title]`, the importer's name (`assessment.parties.importerName`) when known, and the date the draft is built, written like `3 December 2026`.
- R3.3 Then a paragraph `Enclosures: the calculation trail`.
- R3.4 When a line is `not_china`, that paragraph shall go on: `; for line {n}, evidence of origin: the supplier's certificate of origin; production records from the factory (bills of materials, purchase records for the materials, work orders); the commercial invoice and packing list; the bill of lading or air waybill showing the port of loading.`

## R4. Figures in the letter

- R4.1 In the letter body, in `apps/web/components/DraftEditor.tsx` and in `apps/web/lib/pdf.ts`, a figure shall show the amount only (`figureAmount` from `components/Figure.tsx`), with no `(stated)` or `(computed)` tag.
- R4.2 In the editor, a figure token's provenance shall stay in its title and its accessible description.
- R4.3 The PDF's calculation trail shall keep the tags.

## R5. Duty-free trail

- R5.1 A duty-free line's trail shall no longer show `entered value × rate (Free)` or `× 0`.
- R5.2 In `apps/web/lib/calc.ts`, a `line.free` line shall have formula `This line is duty-free: its rate is Free` and substitution `no duty`.
- R5.3 In `apps/web/lib/assess.ts`, a `line.free` line with a printed hts shall have formula `This line is duty-free under HTS {hts}`.
- R5.4 A 9903.88 line in state `not_china` shall have formula `No Section 301 duty is due: heading {heading} applies only to products of China, and these goods are printed as from {origin}`.
- R5.5 A 9903.88 line in state `not_listed` shall have formula `No Section 301 duty is due: HTS {covered} is not on Section 301 {list}`.

## R6. Charged on another line

A product line whose Section 301 duty is charged on a separate 9903.88 line still says it has no 301 duty. On `specimen-5-form29-301`, line 1 (backpacks) has its 301 duty on line 2 (9903.88.03), and line 3 (towels) on line 4 (9903.88.15).

- R6.1 `Section301['state']` in `apps/web/lib/assess.ts` shall include `'charged'`, and `Section301` shall have an optional `chargedOn`: the printed line number of the covering 9903.88 line.
- R6.2 When a 9903.88 line covers a product line, `assess` shall give the product line `section301` `{ state: 'charged', list, heading, rate, note, edition, origin, covered: hts, chargedOn }`, taken from the covering line's list, where `covered` is the product line's own hts.
- R6.3 A `charged` finding shall not change the product line's duty or its state.
- R6.4 `explainLine` in `apps/web/lib/explain.ts` shall treat `charged` like `missing` and give today's text.
- R6.5 For `charged`, the 301 sentence of `checkedSentence(line)` in `apps/web/components/LinePanel.tsx` shall be: `Its Section 301 duty is charged on line {chargedOn} ({heading}).` It comes after the rate-check sentence and before the exclusions sentence, once.
- R6.6 The text `this line has no 301 duty` shall appear only for a line with no `section301`.
