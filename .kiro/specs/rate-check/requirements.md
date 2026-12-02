# Requirements: rate-check (F34)

Today a duty line is verified when its printed duty equals the printed rate applied to the printed value. The app never checks that the printed rate is right for the printed HTS code. This feature checks it against the bundled USITC snapshot (2026 HTS Revision 23, chapters 39, 42, 61 to 64, 71, 85, 94, 95). The snapshot has no Chapter 99, so Section 301 and other additional duties stay unchecked.

## R1 General rate lookup

- R1.1 `generalRate(code)` in `apps/web/lib/tariff.ts` SHALL return `{ code, text, edition }` for the printed code, with `text` the `general` column of `hts_lines`, verbatim.
- R1.2 WHEN a 10-digit code has an empty `general`, THE function SHALL return the general rate of its 8-digit parent, as `htsCandidates` does.
- R1.3 WHEN the index is missing or the code is not in it, THE function SHALL return `null`.
- R1.4 THE function SHALL be synchronous.

## R2 Rate check on each duty line

- R2.1 `assess` in `apps/web/lib/assess.ts` SHALL give each duty line `rateCheck: { state, printed, tariff, code, edition }`, with `state` one of `matches`, `differs`, `not_in_snapshot`.
- R2.2 WHEN the printed rate text and the snapshot's general rate parse to the same rate, THE state SHALL be `matches`.
- R2.3 WHEN `generalRate` returns `null`, THE state SHALL be `not_in_snapshot`.
- R2.4 WHEN the two rates differ, THE state SHALL be `differs`, and THE line's duty SHALL be recomputed at the snapshot rate, with rate provenance `tariff` and source `HTS {code} general rate, {edition}`.
- R2.5 WHEN the state is `differs`, THE line SHALL disagree with its printed duty if the figures differ, and the totals SHALL follow the recomputed duty.
- R2.6 THE printed rate SHALL stay as printed, with `stated` provenance. A mismatch is a flag, never an overwrite of the stated value.
- R2.7 WHEN the state is `matches` or `not_in_snapshot`, THE computation SHALL be as today: printed rate, provenance `stated`.

## R3 What the line panel says

- R3.1 `LinePanel.tsx` SHALL export `checkedSentence(line)` and render its result in the line panel.
- R3.2 For `matches`: `Checked: the duty is the printed rate applied to the printed value, and {rate} is the general rate of HTS {code} in the {edition}.`
- R3.3 For `differs`: `The notice applies {printed}, but HTS {code} has a general rate of {tariff} in the {edition}; the duty is recomputed at {tariff}.`
- R3.4 For `not_in_snapshot`: `Checked: the arithmetic at the printed rate. HTS {code} is not in the bundled snapshot, so its rate is not checked.`
- R3.5 Every sentence SHALL be followed by: `Section 301 and other Chapter 99 duties are not in the snapshot and are not checked.`
- R3.6 Rate text in the sentences SHALL be quoted verbatim from the notice or the snapshot. No figure is written by a model.
