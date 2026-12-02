# Design: rate-check (F34)

Three small changes in `apps/web`. The duty engine and the tariff index do not change. All math stays in `duty-engine`.

## 1. `generalRate(code)` in `apps/web/lib/tariff.ts` (R1)

- Open the index with `openTariff()`. If it returns nothing, return `null`.
- Normalise the printed code the way `htsCandidates` does, then select `code, general` from `hts_lines` for that code.
- If the row is missing, return `null`. If `general` is empty and the code has 10 digits, select the 8-digit parent and use its `general`. If that is empty or missing too, return `null`.
- `edition` is the snapshot's edition string, `2026 HTS Revision 23`, read from the same place `htsCandidates` reads it.
- Reuse the parent-rate code from `htsCandidates` rather than copy it, if it can be shared without changing that function's output.
- Uses `node:sqlite`, so it stays synchronous.

## 2. `rateCheck` in `apps/web/lib/assess.ts` (R2)

For each duty line, before the duty is computed:

1. `tariff = generalRate(line.hts)`. If `null`: `state = 'not_in_snapshot'`, `tariff` and `edition` null, compute as today.
2. Parse both texts with `parseRateText`. Compare the parsed rates field by field (kind and each decimal component, with `Decimal.eq`), not the raw strings, so `9.2%` and `9.2 %` match.
3. Same rate: `state = 'matches'`, compute as today.
4. Different rate: `state = 'differs'`. Compute the duty with the snapshot's parsed rate. The rate input carries provenance `tariff` with source `HTS {code} general rate, {edition}`. The existing compare step then marks the line as disagreeing and the totals use the recomputed duty.

`rateCheck.printed` is the printed rate text with `stated` provenance, unchanged. `rateCheck.code` is the code that was looked up.

Open case: the snapshot text parses as `unsupported`. The check cannot compare it, so the line is computed as today. Which state it gets is not set by R2; the agent stops and asks rather than invent a fourth state.

## 3. `checkedSentence(line)` in `apps/web/components/LinePanel.tsx` (R3)

- A pure exported function from a line with `rateCheck` to a string: one of the three sentences in R3.2 to R3.4, then a space and the R3.5 sentence.
- `{rate}`, `{printed}` and `{tariff}` are the verbatim texts from `rateCheck`. No number is formatted or computed here.
- The line panel renders the string as one paragraph under the line's figures, in the existing body text style.

## Test

`apps/web/lib/rate-check.test.ts` [integration], under Vitest against the built index:

- R1: `6302.91.00` gives `9.2%`; `4202.32.10.00` gives `12.1¢/kg + 4.6%` (from its parent); a code not in the snapshot gives `null`.
- R2: take the recorded Form 29 hero reading as `apps/web/lib/repeat-fee-total.test.ts` does. Set line 2's rate text to `20%` and its printed duty to `11574.00`, then `assess`. Line 2 is `differs`, its duty is 3187.16 with rate provenance `tariff`, and it disagrees. The other lines are `matches`.
- R3: `checkedSentence` gives the exact text for each of the three states.
