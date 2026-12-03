# Requirements: section-301 (F35)

Today the app says that Section 301 and other Chapter 99 duties are not checked. This feature checks Section 301 Lists 1, 2, 3 and 4A from a snapshot copied from HTS chapter 99 (2026 Revision 23). Exclusions and the 2024 increases (9903.91) stay unchecked, and the app says so.

The snapshot is `packages/tariff-data/data/section301.json`: `{ edition, retrievedOn, sources, lists: [{ list, heading, rate, note, codes }] }`. `list` is `List 1`, `List 2`, `List 3` or `List 4A`. `heading` is `9903.88.01`, `9903.88.02`, `9903.88.03` or `9903.88.15`. `rate` is `25%` or `7.5%`. `note` is the U.S. note, such as `U.S. note 20(b)`. `codes` are 8-digit subheadings with dots, such as `4202.32.10`.

On a notice, a Section 301 charge is its own line. Its `hts` is the 9903.88 heading and its description names the line it covers, such as `Section 301 duty on line 2`. A line's country of origin is printed in its description as `(origin: Vietnam)`.

## R1 Section 301 lookups (`apps/web/lib/section301.ts`, new)

- R1.1 `listOf(code)` returns the list entry whose `codes` hold the first 8 digits of the code, written with dots (`4202.32.10`). Otherwise it returns `null`.
- R1.2 `listByHeading(heading)` returns the list entry for a 9903.88 heading. Otherwise it returns `null`.
- R1.3 `originOf(description)` returns the country X in `(origin: X)`. Otherwise it returns `null`.
- R1.4 The module exports the snapshot's edition.
- R1.5 The module reads the JSON once, synchronously, from the repo root given by `repoRoot()` in `apps/web/lib/db.ts`.

## R2 Assessment (`apps/web/lib/assess.ts`)

- R2.1 A line whose `hts` starts with `9903.88.` is a Section 301 line.
- R2.2 Its covered line is the line named `line N` in its description. Its origin is the covered line's origin.
- R2.3 A Section 301 line gets `section301: { state, list, heading, rate, note, edition, origin, covered }`.
- R2.4 The state is `not_china` when the origin is known and is not China.
- R2.5 Otherwise the state is `not_listed` when the covered line's code is not on the heading's list.
- R2.6 Otherwise the state is `rate` when the printed rate is not the list's rate.
- R2.7 Otherwise the state is `ok`.
- R2.8 For `not_china` and `not_listed` the line's computed duty is 0.00 with provenance `computed`, its source naming the list and heading. The line disagrees with its printed duty.
- R2.9 For `rate` the duty engine recomputes the line at the list rate, and the line disagrees.
- R2.10 A product line whose origin is China, whose code is on a list, and that no Section 301 line covers gets `section301: { state: 'missing', ... }`. This is a finding only: its duty is unchanged.
- R2.11 Every other line is unchanged.

## R3 Line panel (`apps/web/components/LinePanel.tsx`)

- R3.1 `checkedSentence(line)` ends with a Section 301 sentence. It no longer ends with "Section 301 and other Chapter 99 duties are not in the snapshot and are not checked."
- R3.2 For `not_china`: "Section 301 {list} ({heading}) applies only to products of China; this line's origin is {origin}, so no 301 duty is due."
- R3.3 For `not_listed`: "{covered code} is not on Section 301 {list} ({heading}, HTS {edition} {note}), so no 301 duty is due."
- R3.4 For `rate`: "Section 301 {list} ({heading}) is {rate}, not the printed rate."
- R3.5 For `ok`: "Section 301 {list} ({heading}) is {rate}, and the line is on it."
- R3.6 For `missing`: "Section 301 {list} ({heading}) lists this code at {rate} for products of China, but the notice charges none."
- R3.7 For any other line: "Section 301 is checked against Lists 1, 2, 3 and 4A of HTS {edition}; this line has no 301 duty."
- R3.8 Each of these sentences is followed once by "Exclusions and the 2024 increases (9903.91) are not checked."

## R4 Reply letter (`apps/web/lib/draft-builder.ts`)

- R4.1 In `buildDraft`, a disagreeing line whose `section301` state is `not_china`, `not_listed` or `rate` gets one R4 sentence in place of the "Applying ..." sentence.
- R4.2 Such a line gets no HTS printed-rate sentence and no CROSS ruling sentence.
- R4.3 For `not_china`: "Heading {heading} (Section 301 {list}, HTS {edition} chapter 99 {note}) applies only to products of China, and the notice prints the origin of the goods it covers as {origin}, so no Section 301 duty is due: {computed}, an overcharge of {difference}."
- R4.4 For `not_listed`: "HTS {covered} is not among the subheadings of Section 301 {list} (heading {heading}, HTS {edition} chapter 99 {note}), so no Section 301 duty is due: {computed}, {gap} {difference}."
- R4.5 For `rate`: "Heading {heading} (Section 301 {list}, HTS {edition} chapter 99 {note}) is {rate}; applying it to the entered value of {entered} gives {computed}, {gap} {difference}."
- R4.6 `{computed}`, `{difference}` and `{entered}` are placed with `fig(...)` as in the other sentences. `{gap}` is the existing `gap(l.direction)` wording.
- R4.7 Each R4 sentence cites, once, a citation of kind `hts` labelled `Section 301 {list} · {heading} · {note} · HTS {edition}` with href `https://hts.usitc.gov/search?query={heading}`.
- R4.8 Every other line keeps its sentences as before. The line's opening sentence ("{line}: the notice states duty of {stated}.") is unchanged.

## R5 What this means (`apps/web/lib/explain.ts`)

Today `explainLine(line)` says of a `not_china` line that its figure does not match the printed rate. The figure does match the rate. The duty is not due.

- R5.1 `explainLine(line)` for a line with `section301` gives the text for its state. `{list}`, `{heading}` and `{origin}` come from `line.section301`. `{rateText}` is the line's printed rate text.
- R5.2 For `not_china`: "Section 301 {list} (heading {heading}) applies only to products of China, and the goods this line covers are printed as from {origin}. Duty-engine recomputed it as nothing due. The notice figure stays as printed, with the recomputed one beside it."
- R5.3 For `not_listed`: "The goods this line covers are under a code that is not on Section 301 {list} (heading {heading}). Duty-engine recomputed it as nothing due. The notice figure stays as printed, with the recomputed one beside it."
- R5.4 For `rate`: "The {rateText} rate printed on the notice is not the rate of Section 301 {list} (heading {heading}). Duty-engine recomputed it at the list rate. The notice figure stays as printed, with the recomputed one beside it."
- R5.5 For `ok`: "The notice's figure for this line matches the {rateText} rate of Section 301 {list} (heading {heading}). Nothing to dispute here."
- R5.6 For `missing`, and for any line without `section301`, the text is as before.
- R5.7 The text still passes `guardExplanation`. The sourced strings are the line's rate text and HTS code as before, plus `Section 301`, the list and the heading. No sentence is dropped.
