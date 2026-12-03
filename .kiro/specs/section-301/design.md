# Design: section-301 (F35)

The snapshot is data, not code. No figure comes from the model. Rates come from the snapshot with `tariff` provenance, and duties come from `duty-engine` with `computed` provenance.

## 1. `apps/web/lib/section301.ts` (new)

- On first use, read `packages/tariff-data/data/section301.json` under `repoRoot()` with `readFileSync`, parse it, and keep it in a module variable.
- `listOf(code)`: strip the dots, take the first 8 digits, write them as `NNNN.NN.NN`, and return the first list whose `codes` hold that string. Else `null`.
- `listByHeading(heading)`: the list whose `heading` equals the input. Else `null`.
- `originOf(description)`: match `/\(origin:\s*([^)]+?)\s*\)/i` and return the trimmed group. Else `null`.
- `section301Edition()`: the snapshot's `edition`.
- Types: `Section301List = { list, heading, rate, note, codes }`.

## 2. `apps/web/lib/assess.ts`

- Before the per-line pass, find the Section 301 lines (`hts` starts with `9903.88.`).
- For each, read `line N` from the description (`/\bline\s+(\d+)\b/i`). The covered line is line N of the notice (1-based). Its origin is `originOf(covered.description)`.
- `list = listByHeading(hts)`. State, in this order:
  - `not_china`: origin known and not `China` (case-insensitive).
  - `not_listed`: `listOf(covered.hts)` is not the heading's list.
  - `rate`: the printed rate text is not the list's rate.
  - `ok`.
- `not_china`, `not_listed`: computed duty 0.00, provenance `computed`, source `Section 301 {list} ({heading}), HTS {edition}`. Compare with the printed duty as other lines do.
- `rate`: pass the list's rate text to the duty engine with the line's value. The rate carries provenance `tariff`, source `Section 301 {list} ({heading}), HTS {edition}`.
- `ok`: compute at the list rate as for `rate`; it matches.
- After that, each product line with origin China, `listOf(hts)` not null, and no Section 301 line naming it gets `section301` with state `missing`. Its duty and state are not changed.
- `AssessedLine` gains an optional `section301` field. Lines without it are as before.

## 3. `apps/web/components/LinePanel.tsx`

- `checkedSentence(line)` drops the old "not in the snapshot" sentence and appends the R3 sentence for `line.section301?.state`, or the R3.7 sentence when there is none.
- Then it appends "Exclusions and the 2024 increases (9903.91) are not checked." once.
- `{covered code}` is the covered line's `hts` as printed.

## 4. `apps/web/lib/draft-builder.ts`

- In the `a.lines.forEach` of `buildDraft`, after the two fee branches and before the `Applying ...` sentence, check `l.section301?.state`.
- For `not_china`, `not_listed` and `rate`, push the R4 sentence after the opening sentence, join the parts, push them to `body` and return. The printed-rate and ruling sentences are not reached.
- The citation is `cite({ kind: 'hts', label: \`Section 301 ${list} · ${heading} · ${note} · HTS ${edition}\`, href: \`https://hts.usitc.gov/search?query=${encodeURIComponent(heading)}\` })`, placed once, before the sentence's final period.
- Figures use the existing ids: `${key}.computed`, `${key}.difference` and, for `rate`, `${key}.enteredValue`.
- `{covered}` is `l.section301.covered` as assess gives it. `{origin}` is `l.section301.origin`.
- `ok` and `missing` lines do not disagree on their own account, so they are not touched here.

## 5. `apps/web/lib/explain.ts`

- In `explainLine`, before the state table, read `l.section301?.state`.
- For `not_china`, `not_listed`, `rate` and `ok`, pick the R5 text for that state. Fill `{list}`, `{heading}` and `{origin}` from `l.section301`, and `{rateText}` from `l.rateText`.
- For `missing`, or no `section301`, use the existing table keyed by `l.state`.
- Pass the text to `guardExplanation` with the sourced strings `[l.rateText, l.hts, 'Section 301', l.section301?.list, l.section301?.heading]`, empty ones removed. `Section 301`, `List 4A` and the heading hold digits, so without them the guard would drop the sentence.
- The text quotes no money. Figures stay in `<Figure>` beside it.

## Open cases

- A Section 301 line with no `line N`, or N out of range: treat as `not_listed` with `covered` null, or leave it unchecked. Decide in task 4.
- A covered line with no origin: `not_china` does not apply, so the list and rate checks run.
- A heading not in the snapshot (`listByHeading` gives `null`): leave the line unchanged.
- The `missing` finding does not change the totals or the draft in this feature.
