# Design: origin-dispute

No new dependency. No duty math moves out of `duty-engine`. All new text is fixed text chosen in code from the assessment, never written by a model. Figures in the letter keep their provenance records; only their rendering changes.

## 1. Origin unknown (`apps/web/lib/assess.ts`, `apps/web/lib/explain.ts`)

- Add `'origin_unknown'` to `Section301['state']`.
- After the 301 lines are matched to the lines they cover, walk the product lines (hts not under 9903.88). For a line with `originOf(description) === null`, `listOf(hts) !== null` and no covering 301 line, set `section301` to `{ state: 'origin_unknown', list, heading, rate, note, edition, origin: null, covered: hts }` from the list entry.
- This is a finding only. The line's duty, provenance and state stay as they are.
- `explainLine` maps `origin_unknown` to the `missing` branch.

## 2. Line panel (`apps/web/components/LinePanel.tsx`)

- `checkedSentence(line)` returns `''` when the line has no hts. The panel skips the checked paragraph when the sentence is empty.
- `origin_unknown` gives the R2.3 sentence.
- `not_china`, `not_listed`, `rate` and `ok` on a 9903.88 line give the short R2.4 sentence, since the explanation and the trail already state the finding.
- The exclusions sentence follows once, as today.
- For a 9903.88 line, render the R2.6 paragraph in place of the Candidate HTS codes and CROSS rulings sections, and do not show their lists.

## 3. Reply letter (`apps/web/lib/draft-builder.ts`)

- Append the R3.1 sentences to the paragraph that holds the `not_china` sentence. `{origin}` is `section301.origin`.
- After the closing paragraph, push one paragraph each: `Sincerely,`, `[Your name]`, `[Your title]`, the importer's name when `assessment.parties.importerName` is set, and the build date.
- The date is formatted as day, full month name, year (`3 December 2026`) from the time `buildDraft` runs. Tests pass a fixed clock or read the date the same way.
- Then the enclosures paragraph: `Enclosures: the calculation trail`, plus the R3.4 text for each `not_china` line.
- Placeholders in brackets are for the user to edit. They are plain text, not figure tokens.

## 4. Figures in the letter (`apps/web/components/DraftEditor.tsx`, `apps/web/lib/pdf.ts`)

- In the letter body, a figure token renders `figureAmount(figure)` only.
- In the editor, the token keeps a `title` and an accessible description that name its provenance (`stated` or `computed`) and source.
- In the PDF, the letter body uses `figureAmount`. The calculation trail is unchanged and keeps its tags.
- The draft hash is over the stored draft, not its rendering, so approval is unaffected.

## 5. Duty-free trail (`apps/web/lib/calc.ts`, `apps/web/lib/assess.ts`)

- `calc.ts`: for `line.free`, formula `This line is duty-free: its rate is Free`, substitution `no duty`.
- `assess.ts`: for `line.free` with a printed hts, formula `This line is duty-free under HTS {hts}`.
- `assess.ts`: for a 9903.88 line, `not_china` and `not_listed` get the R5.4 and R5.5 formulas.
- The computed duty stays 0.00 with `computed` provenance. Only the formula text changes.

## 6. Charged on another line (`apps/web/lib/assess.ts`, `apps/web/lib/explain.ts`, `apps/web/components/LinePanel.tsx`)

- Add `'charged'` to `Section301['state']` and an optional `chargedOn` to `Section301`.
- When the 301 lines are matched to the lines they cover, give each covered product line `section301` `{ state: 'charged', list, heading, rate, note, edition, origin, covered: its own hts, chargedOn }`. `list`, `heading`, `rate`, `note` and `edition` come from the covering line's list entry. `origin` is `originOf(description)` of the product line. `chargedOn` is the covering line's printed line number.
- This is a finding only. The product line's duty, provenance and state stay as they are. The covering 9903.88 line keeps its own `section301`.
- `explainLine` maps `charged` to the `missing` branch.
- `checkedSentence` gives `Its Section 301 duty is charged on line {chargedOn} ({heading}).` for `charged`, between the rate-check sentence and the exclusions sentence.
- The `this line has no 301 duty` text is kept only for a line with no `section301`.

## Open cases

- R3.4 `{n}`: the facts say "for line {n}" when a line is `not_china`. This spec takes `{n}` as the number of the `not_china` 301 line (line 2 on `specimen-5-form29-301`). A human should confirm whether it should be the covered goods line (line 1) instead.
- Two or more `not_china` lines: one R3.4 clause each, in line order. Not covered by a specimen.
- An `origin_unknown` line has no effect on the letter. Whether the letter should mention it is left open.

## Testing

One file, `apps/web/lib/origin-dispute.test.tsx` `[integration]`, written in a later run. It files the bundled specimens as `apps/web/lib/dispute-route.test.ts` does:

- `specimen-3-courier`: 7117.19.90.00 and 6307.10.20 are on List 4A with no printed origin, so both are `origin_unknown`. Its MPF line gives `checkedSentence` `''`.
- `specimen-5-form29-301`: line 2 is `not_china` with origin Vietnam. The letter, its signature and enclosures. Line 2's calc formula.
- `specimen-4-form29-rate`: line 3, 9403.60.80 at Free, has formula `This line is duty-free under HTS 9403.60.80`.
- `renderToStaticMarkup` of `DraftEditor` and `pdfHtml` for R4.
- `specimen-5-form29-301` for R6: line 1 is `charged` on line 2 (9903.88.03), line 3 on line 4 (9903.88.15), with their checked sentences.
