# Requirements: fee-cap-dispute

App: `apps/web`. Feature F30. The hero specimen, the CBP Form 29, now has a realistic, provable error: every line duty is right, and the Merchandise Processing Fee is charged as 0.3464% of the entered value with no cap. The landing, the reply draft and the inbox row tell that story exactly, with every figure from the engine or the reading.

## Status: planned
A human has changed the Form 29 specimen (`scripts/specimens/data.ts`, `fixtures/specimens/specimen-2-form29.fields.json`) and re-recorded its readings. The notice prints four line duties (10,336.20, 3,187.16, 0.00 and 2,957.50), a Merchandise Processing Fee of 1,038.23, Total duty 16,480.86 and Total amount due 17,519.09, on a total entered value of 299,720.00, entry date 2026-10-08. The FY 2027 row of `packages/duty-engine/data/fees.json` (CBP Dec. 26-14, 91 FR 48398, July 31, 2026, Table 2, from 2026-10-01) gives the MPF rate 0.3464%, minimum 34.58 and maximum 670.86. duty-engine verifies every line duty, recomputes the MPF as 670.86 and sums the same lines to 17,151.72: the notice overcharges by 367.37.

The code of today assumes the disagreeing figure is a line duty:
- `specimenStake()` in `apps/web/lib/inbox.ts` returns the first disagreeing line and the totals, with no sign of whether the line is a fee.
- `StakeHero` in `apps/web/components/StakeHero.tsx` says "The notice says" and "The tariff says", and its why paragraph always reads "On line 1, ... at {rate}, it prints X where the rate gives Y". For the MPF line it has no description and no rate text, so the sentence comes out wrong.
- `buildDraft()` in `apps/web/lib/draft-builder.ts` cites the fee table of a fee line as kind `hts` ("the 0.3464% rate in the tariff"), names no minimum or maximum, and does not say where the reply goes.
- `summary()` in `apps/web/lib/notice-view.ts` says "Rate advance on 4 lines · Entry ending 5187" whatever the engine found.

This spec changes no engine rule, no fee table, no extraction schema, no approval rule and no screen layout. `packages/*` are not changed. No dependency is added.

## Terms
- Fee line: an assessed line whose `calc.formulaId` starts with `fee.` (`fee.mpf`, `fee.hmf`). Any other calculated line is a duty line.
- Fee basis: what the engine took from the fee table for a fee line: the rate text, the table's source text and link, the minimum and maximum figures (MPF only), and the fiscal year and CBP decision named in the source text.
- Source text: `calc.rate.source` of a fee line, which `calcOf` builds as `{sourceName} ({effectiveFrom} to {effectiveTo})` from the fee table row.
- Over, under: the engine's `direction` of a disagreeing figure. Over means the notice charges more than the engine computes.
- Hero: the Form 29 specimen as read from its recording, the notice `specimenStake()` reads.

## Requirements

### R1. The fee basis
1. `feeBasis(calc)` SHALL be exported from `apps/web/lib/draft-builder.ts`. For a `calc` whose `formulaId` is `fee.mpf` or `fee.hmf` and whose `rate` is not null, it SHALL return `{ fee, rateText, source, href, fiscalYear, decision, minimum, maximum }`. For any other `calc`, or `null`, it SHALL return `null`.
2. `fee` SHALL be `'MPF'` for `fee.mpf` and `'HMF'` for `fee.hmf`.
3. `rateText`, `source` and `href` SHALL be `calc.rate.text`, `calc.rate.source` and `calc.rate.href ?? null`, verbatim.
4. `fiscalYear` SHALL be `FY {year}` WHEN the source text contains `Fiscal Year {year}` (four digits), else `null`. `decision` SHALL be the first match of `CBP Dec. {n}-{n}` in the source text, else `null`. Both are quoted from the source text; nothing is worked out from dates.
5. `minimum` and `maximum` SHALL be the calc inputs with keys `minimum` and `maximum`, as `FigureJson` with their own provenance (`tariff`), or `null` WHEN the calc has no such input.
6. `feeBasis` SHALL do no arithmetic and SHALL not read the fee table.

### R2. The landing stake
1. `SpecimenStake.line` SHALL carry `kind: 'duty' | 'fee'` and `fee: FeeBasis | null`. A fee line has `kind: 'fee'` and its fee basis; a duty line has `kind: 'duty'` and `fee: null`.
2. FOR a fee line, `SpecimenStake.line` SHALL carry `limit: 'maximum' | 'minimum' | null`: `'maximum'` WHEN the computed fee equals the fee basis maximum, `'minimum'` WHEN it equals the minimum, else `null`. Equality SHALL be decimal equality (`D` from duty-engine), with no arithmetic.
3. FOR a fee line, `SpecimenStake.line` SHALL carry `noLimit: boolean`. It SHALL be true only WHEN duty-engine, applying the fee basis rate as an ad valorem rate to the line's entered value with no minimum or maximum (`computeLineDuty` with `parseRateText(rateText)`), gives a figure that `compareFigures` finds equal to the stated fee. The rate's provenance SHALL be the fee table row the engine used, as a `tariff` provenance record. For a duty line, `limit` is `null` and `noLimit` is false.
4. `SpecimenStake` SHALL carry `coverage: { duties: boolean; fees: Array<{ fee: 'MPF' | 'HMF'; fiscalYear: string | null }> }`, read from the lines the printed total covers (the labels in `totals.calc.inputs`): `duties` is true WHEN any of them is a duty line, and `fees` lists the fee lines among them, in order.
5. FOR the hero, `specimenStake()` SHALL return: the line `Merchandise Processing Fee` with `kind: 'fee'`, stated 1038.23 (`stated`), computed 670.86 (`computed`), difference 367.37 (`computed`), direction `over`, limit `maximum`, `noLimit` true; a fee basis with rate text `0.3464%`, fiscal year `FY 2027`, decision `CBP Dec. 26-14`, minimum 34.58 and maximum 670.86 (`tariff`); totals with name `Total amount due`, stated 17519.09, computed 17151.72, difference 367.37, direction `over`; and coverage `{ duties: true, fees: [{ fee: 'MPF', fiscalYear: 'FY 2027' }] }`.
6. THE existing behaviour SHALL stay: the stake is read once and cached, only the reply date is worked out per call, and the stake is null WHEN the hero cannot be read or has no disagreeing line.

### R3. The landing text
1. THE first line of the stake SHALL name what was recomputed: `Specimen CBP Form 29 · {totals.name}, recomputed`, then ` · reply due {date}` as today. With no total name it SHALL say `Total, recomputed`.
2. THE two big figures SHALL read `The notice bills {statedTotal}` and `Recomputed: {computedTotal}`, each drawn by `<Figure>` with its provenance tag, as today. They keep the test ids `stake-stated` and `stake-computed`.
3. UNDER them, one sentence with the test id `stake-coverage` SHALL say what the recomputation covers and what it does not: `This recomputes {parts}; Section 301, Chapter 99, AD/CVD and other additional duties are not checked.` The parts are, in order, `the line duties from the values and rates printed on the notice` WHEN `coverage.duties`, then for each fee `the {fee} from the {fiscalYear} fee table` (or `from the fee table` with no fiscal year). Two parts are joined with `, and `; three or more with `, ` and a last `, and `.
4. FOR the hero, the coverage sentence SHALL read: `This recomputes the line duties from the values and rates printed on the notice, and the MPF from the FY 2027 fee table; Section 301, Chapter 99, AD/CVD and other additional duties are not checked.`
5. THE why paragraph (test id `stake-why`) SHALL start, WHEN over, with `The notice overcharges you {difference}.`, and WHEN under with `The notice comes up {difference} short.`, as today.
6. FOR a fee line, the second sentence SHALL be one of these, by the first case that holds:
   - `noLimit` and limit `maximum`: `It charges a {label} of {stated}, {rateText} of the entered value with no cap; the {fiscalYear} fee table caps it at {maximum} ({decision}).`
   - limit `maximum`: `It charges a {label} of {stated}; the {fiscalYear} fee table caps it at {maximum} ({decision}).`
   - limit `minimum`: `It charges a {label} of {stated}; the {fiscalYear} fee table sets a minimum of {minimum} ({decision}).`
   - otherwise: `It charges a {label} of {stated}; the {fiscalYear} fee table gives {computed} for this entry ({decision}).`
   With no fiscal year, `the {fiscalYear} fee table` reads `the fee table`. With no decision, the bracketed part and its space are left out.
7. FOR the hero, the second sentence SHALL read: `It charges a Merchandise Processing Fee of $1,038.23, 0.3464% of the entered value with no cap; the FY 2027 fee table caps it at $670.86 (CBP Dec. 26-14).`
8. FOR a duty line, the second sentence SHALL stay as today: `On line 1{, description} at {rateText}, it prints {stated} where the rate gives {computed}.`
9. THE closing sentence SHALL stay as today: over, `A small importer has until the due date to dispute it ...`; under, `A small importer replying by the due date has to know which number is right. ...`.
10. EVERY amount in the stake SHALL be drawn from a `FigureJson` of the stake (`<Figure>` or `figureAmount`), and every rate, fiscal year and decision from the fee basis. `StakeHero.tsx` SHALL hold no money, percent or year literal.
11. THE stake SHALL still have no button and no popover (the first Tab stop after the header stays Try a specimen).

### R4. Citation kinds
1. `Citation['kind']` in `apps/web/lib/draft.ts` SHALL be `'hts' | 'ruling' | 'notice' | 'fee' | 'regulation'`.
2. Kind `fee` cites a fee table row by its source text. Kind `regulation` cites a regulation by its section and title.

### R5. The fee paragraph of the draft
1. FOR a disagreeing fee line, `buildDraft` SHALL write: `{name}: the notice states a fee of {stated}{notice cite}. Applying the {fiscalYear} fee table{fee cite} to the entered value of {enteredValue} gives {computed}, {gap} {difference}.` With no fiscal year it reads `Applying the fee table`.
2. THE fee cite SHALL be a citation of kind `fee` whose label is the fee basis source text and whose `href` is the fee basis link. The fee table SHALL never be cited as kind `hts`.
3. THE paragraph SHALL then name the limits the engine applied: for an MPF, `The table sets the MPF at {rateText} of the entered value, at least {minimum} and at most {maximum}.`; for an HMF, `The table sets the HMF at {rateText} of the entered value.`
4. `{minimum}` and `{maximum}` SHALL be figure tokens `line{n}.minimum` and `line{n}.maximum` for the calc inputs, with `tariff` provenance and their source. The rate text is quoted from the fee basis, as rate text is quoted for duty lines.
5. A duty line's paragraph SHALL not change.

### R6. Where the reply goes
1. FOR a CBP Form 29, the opening SHALL say, after its notice cite and before the opening slot: `This is our written response to the Notice of Action, sent by the response date it gives, {date}.` The date is `v.header.respondBy` as `December 19, 2026` (en-US, long month, UTC). With no response date it reads `sent by the response date it gives.`
2. FOR a CBP Form 29 that is over, the draft SHALL have, after the total paragraph and before the closing, the paragraph `If the entry is liquidated as proposed, we may protest the liquidation on CBP Form 19 under 19 CFR Part 174 within 180 days of liquidation{regulation cite}.` The regulation cite SHALL have kind `regulation`, label `19 CFR 174.12 · Time for filing protests` and `href` `https://www.ecfr.gov/current/title-19/chapter-I/part-174/subpart-B/section-174.12`.
3. THE section number `174.12` SHALL appear only in the citation label, never in paragraph text. Paragraph text is checked for typed money (`checkParagraph`), and `174.12` reads as an amount.
4. FOR a courier duty invoice, the opening SHALL say, after its notice cite: WHEN over, `This is a billing dispute with the courier that issued it.`; WHEN under, `We are raising it with the courier that issued it.` A courier draft SHALL not name CBP Form 19, 19 CFR Part 174 or a protest.
5. THE closing SHALL stay as today: over, it asks for the notice corrected to the checked figures and any amount paid over them back; under, the default closing. It stays the last paragraph, and the model may still rephrase it.
6. THE opening slot and the closing slot SHALL keep their phrasing rules. The new sentences are written by code and are not slots.

### R7. The draft rules that hold
1. EVERY paragraph with a figure or a digit SHALL cite a source.
2. EVERY figure SHALL be a token for a provenance record; no paragraph text SHALL hold a currency sign, a two-decimal amount or a figure value.
3. EVERY citation SHALL be cited, numbered in order of first use.
4. EVERY paragraph `buildDraft` writes SHALL pass `checkParagraph(p, p)`, so the user can edit its words.

### R8. The inbox row summary
1. `rowSummary(notice, assessment)` SHALL be exported from `apps/web/lib/notice-view.ts` and `noticeView` SHALL use it for `summary`.
2. FOR a CBP Form 29 with n lines of the assessment in state `disagrees` (fee lines included), n at least 1, the summary SHALL be `Rate advance on {k} lines · {n} figure disagrees · Entry ending {last4}` for n = 1 and `... · {n} figures disagree · ...` for more. k is the number of notice lines, as today (`1 line` for one).
3. WITH no line in state `disagrees` (lines waiting for confirmation do not count), the Form 29 summary SHALL stay as today.
4. Form 28 and courier summaries SHALL not change.

### R9. Boundaries
1. THE code SHALL change only `apps/web/lib/inbox.ts`, `apps/web/components/StakeHero.tsx`, `apps/web/lib/draft-builder.ts`, `apps/web/lib/draft.ts` and `apps/web/lib/notice-view.ts`.
2. THE tests SHALL be only `apps/web/lib/fee-cap-stake.test.ts`, `apps/web/lib/dispute-route.test.ts`, `apps/web/lib/row-summary.test.ts` and `e2e/fee-cap.spec.ts`.
3. ALL arithmetic SHALL stay in duty-engine. `apps/web` calls `computeLineDuty`, `parseRateText`, `compareFigures` and decimal equality only.

### R10. Tests and wiring
1. EVERY task writes its named test first and sees it fail.
2. THE repo has no DOM test library. Component output is checked with `renderToStaticMarkup`; in a `.ts` test the component is made with `createElement`.
3. THE e2e test SHALL run with `test.use({ storageState: { cookies: [], origins: [] } })`, so each test is a new visitor with no notices. It SHALL not expect an empty inbox unless it checks first. It SHALL fail on any console error or `pageerror`.
4. EXISTING tests whose expectations F30 or the new specimen change SHALL be updated by a human (task 7). No agent edits an existing test.
5. `bun run test`, `bun run typecheck` and `bun run e2e` SHALL pass once task 7 is done.

## Out of scope
- Checking Section 301, Chapter 99, AD/CVD or other additional duties.
- Any change to the duty engine, the fee table or the recordings.
- Filing or sending the reply, or filling in CBP Form 19.
- Naming the courier in the draft (the view has no courier name field).
- The `On line 1` wording of the duty sentence, which names line 1 whichever line disagrees.

## Open questions
- "The first line names exactly what was recomputed" is read as the label above the figures: `Specimen CBP Form 29 · Total amount due, recomputed · reply due ...`. If it means another line, R3.1 changes.
- The why sentence says "with no cap" only when the engine proves it (R2.3): the fee rate applied to the entered value with no limit equals the stated fee. This assumes `parseRateText('0.3464%')` is supported. If it is not, `noLimit` is false and the hero gets the second case of R3.6, and the task 3 test fails and says so.
- The protest paragraph is added only when the notice is over. An importer that was undercharged has nothing to protest.
- The regulation citation kind is not in the brief. Without it the protest paragraph has digits and no citation, which R7.1 forbids.
- The numbers 19, 174 and 180 in the protest paragraph are part of a legal reference, cited, and are not figures. They carry no provenance record.
- The hero recording reads the MPF row a second time as a printed total, which is flagged. `specimenStake()` reads the unconfirmed recording, as today. R2.5 assumes no flag sits on the MPF line's inputs (the fee amount, its kind, the entered value or the entry date), so the MPF line is computed without confirmation. If one does, task 3 fails and the recording or this assumption changes.
- The coverage sentence does not mention lines the engine could not check, which count as stated. The hero has none.
