# Design: fee-cap-dispute

## Layout
```
apps/web/
  lib/draft.ts                     Citation kind gains 'fee' and 'regulation'
  lib/draft-builder.ts             feeBasis(calc); fee paragraph; where the reply goes; protest paragraph
  lib/inbox.ts                     SpecimenStake: line.kind, line.fee, line.limit, line.noLimit, coverage
  components/StakeHero.tsx         "The notice bills", "Recomputed:", the coverage sentence, the fee why sentence
  lib/notice-view.ts               rowSummary(notice, assessment), used by noticeView
  lib/dispute-route.test.ts        new [unit]
  lib/fee-cap-stake.test.ts        new [integration]
  lib/row-summary.test.ts          new [unit]
e2e/
  fee-cap.spec.ts                  new [e2e]
```
The code agent writes only the five non-test files above. The test agent writes only the four test files. Everything else is a human step (section 7 and task 7).

## Why this shape
The facts a fee line needs (rate, limits, source) are already in its `calc`, which `calcOf` reads from duty-engine's provenance record. One function, `feeBasis`, reads them out, and both the draft and the landing use it, so the two cannot name the fee table differently. The landing's "with no cap" is a claim about arithmetic, so the engine checks it: it applies the fee rate to the entered value with no limit and compares the result with the stated fee. The row summary needs the assessment, which `noticeView` already builds, so it is passed in rather than built twice.

## 1. `lib/draft.ts`
```ts
export type Citation = { id: string; kind: 'hts' | 'ruling' | 'notice' | 'fee' | 'regulation'; label: string; href?: string };
```
No other change. `checkParagraph`, `segments` and the tokens stay as they are.

## 2. `lib/draft-builder.ts`

### 2.1 `feeBasis`
```ts
export type FeeBasis = {
  fee: 'MPF' | 'HMF';
  rateText: string;            // calc.rate.text, '0.3464%'
  source: string;              // calc.rate.source: '{sourceName} ({from} to {to})'
  href: string | null;
  fiscalYear: string | null;   // 'FY 2027' from /Fiscal Year (\d{4})/
  decision: string | null;     // 'CBP Dec. 26-14' from /CBP Dec\. \d+-\d+/
  minimum: FigureJson | null;  // calc input 'minimum', tariff
  maximum: FigureJson | null;  // calc input 'maximum', tariff
};
const FEES: Record<string, FeeBasis['fee']> = { 'fee.mpf': 'MPF', 'fee.hmf': 'HMF' };
export function feeBasis(calc: Calc | null): FeeBasis | null;
```
- An input is turned into a `FigureJson` as `{ value, prov, source }`, dropping `key`, `label`, `kind` and `text`.
- For the hero, `source` is `Federal Register 91 FR 48398 (July 31, 2026), CBP Dec. 26-14, Customs User Fees To Be Adjusted for Inflation in Fiscal Year 2027, Table 2 (2026-10-01 to 2027-09-30)` and `href` is `https://www.govinfo.gov/content/pkg/FR-2026-07-31/html/2026-15530.htm`.
- The HMF row (`eCFR 19 CFR 24.24(a) ...`) has neither a fiscal year nor a CBP decision in its source text, so both are `null`.

### 2.2 The fee paragraph
In the line loop, a line with `feeBasis(l.calc)` not null takes this branch; every other line keeps today's code.
```ts
const f = feeBasis(l.calc);
if (f) {
  const table = `the ${f.fiscalYear ? `${f.fiscalYear} ` : ''}fee table${cite({ kind: 'fee', label: f.source, ...(f.href ? { href: f.href } : {}) })}`;
  parts.push(`Applying ${table} to the entered value of ${fig(`${key}.enteredValue`, entered)} gives ${fig(`${key}.computed`, l.computed)}, ${gap(l.direction)} ${fig(`${key}.difference`, l.difference)}.`);
  parts.push(f.minimum && f.maximum
    ? `The table sets the ${f.fee} at ${f.rateText} of the entered value, at least ${fig(`${key}.minimum`, f.minimum)} and at most ${fig(`${key}.maximum`, f.maximum)}.`
    : `The table sets the ${f.fee} at ${f.rateText} of the entered value.`);
}
```
- The first sentence (`{name}: the notice states a fee of ...`) is today's.
- WHEN a fee line has no `enteredValue` input, the first sentence of today's fallback (`Duty-engine recomputes it from ...`) is used with `table` as the basis.
- No fee line goes through today's `rate.prov === 'stated' ? ... : cite({ kind: 'hts', ... })` branch any more, so a fee table is never cited as `hts` (R5.2).
- `0.3464%` passes `checkParagraph`: `TYPED_MONEY`'s two-decimal pattern needs no digit after the second decimal, and `0.34` is followed by `6`.

### 2.3 Where the reply goes
```ts
const PROTEST_CITE = { kind: 'regulation', label: '19 CFR 174.12 · Time for filing protests', href: 'https://www.ecfr.gov/current/title-19/chapter-I/part-174/subpart-B/section-174.12' } as const;
const longDate = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });

function route(v: NoticeView, over: boolean): string | null {
  if (v.kind === 'cbp_form_29') {
    const by = v.header?.respondBy;
    return `This is our written response to the Notice of Action, sent by the response date it gives${by ? `, ${longDate(by)}` : ''}.`;
  }
  if (v.kind === 'courier_duty_invoice') return over ? 'This is a billing dispute with the courier that issued it.' : 'We are raising it with the courier that issued it.';
  return null;
}
```
- The opening becomes `We are writing about the {name}{ for entry X}{notice cite}. {route} {p.opening}`, with `{route} ` left out WHEN `route` is null.
- The date is a date, not money. `December 19, 2026` passes `checkParagraph`: the comma-grouped pattern needs a digit straight after the comma. The opening already cites the notice, so the digits of the date are in a cited paragraph (R7.1).
- The protest paragraph is pushed after the total paragraph, before the closing, WHEN `v.kind === 'cbp_form_29' && over`:
  ```ts
  `If the entry is liquidated as proposed, we may protest the liquidation on CBP Form 19 under 19 CFR Part 174 within 180 days of liquidation${cite(PROTEST_CITE)}.`
  ```
- `174.12` is only in the label. In paragraph text it would match `TYPED_MONEY` and the `no two-decimal amount` check, and the user could not edit that paragraph (R6.3).
- The closing stays `p.closing`, the last paragraph (R6.5).
- `over` is today's: the total's direction, else the first disagreeing line's.

### 2.4 What does not change
`canDraft`, `checkPhrasing`, `skippedLines`, `DEFAULTS`, `DISPUTE`, `NAMES`, citation numbering and the figure list. The greeting stays `Dear Officer,` or `Hello,`.

## 3. `lib/inbox.ts`
```ts
export type SpecimenStake = {
  totals: Pick<Totals, 'name' | 'statedTotal' | 'computedTotal' | 'difference' | 'direction'>;
  line: Pick<AssessedLine, 'label' | 'description' | 'hts' | 'rateText' | 'stated' | 'computed' | 'difference' | 'direction'> & {
    kind: 'duty' | 'fee';
    fee: FeeBasis | null;
    limit: 'maximum' | 'minimum' | null;
    noLimit: boolean;
  };
  coverage: { duties: boolean; fees: Array<{ fee: FeeBasis['fee']; fiscalYear: string | null }> };
  respondBy: string | null;
};
```
- `kind` is `'fee'` WHEN `l.calc?.formulaId.startsWith('fee.')`.
- `limit`: `new D(l.computed.value).equals(f.maximum.value)` gives `'maximum'`, else the same with the minimum gives `'minimum'`, else `null`. `D` is exported by duty-engine. Equality is a comparison, not arithmetic.
- `noLimit` (R2.3), only for a fee line with an `enteredValue` input:
  ```ts
  const row = FEE_TABLE.entries.find((e) => e.sourceUrl === f.href && e.fee === (f.fee === 'MPF' ? 'mpf' : 'hmf'));
  const rateProv: TariffProv = { kind: 'tariff', source: row.sourceUrl, feeTable: { fee: row.fee, sourceName: row.sourceName, effectiveFrom: row.effectiveFrom, effectiveTo: row.effectiveTo, retrievedOn: row.retrievedOn } };
  const plain = computeLineDuty({ rate: parseRateText(f.rateText), rateProv, enteredValue: makeFig(entered.value, { kind: 'stated', source: entered.source }) });
  noLimit = plain.status === 'ok' && compareFigures(makeFig(l.stated.value, { kind: 'stated', source: l.stated.source }), plain).state === 'verified';
  ```
  The `rateProv` is built the way duty-engine's `tableProv` builds it. No row, or an unsupported rate, gives `false`. The engine does the multiplication and the rounding; this file only compares.
- `coverage`: the labels of `t.calc.inputs` (each part of the engine's sum is labelled with its line), matched to `a.lines` by label. `duties` is true WHEN any matched line has a calc whose `formulaId` starts with `line.`. `fees` is `feeBasis` of each matched fee line, as `{ fee, fiscalYear }`.
- The cache, the `specimenDate` shift of the reply date and the null cases stay (R2.6).

## 4. `components/StakeHero.tsx`
```tsx
<p className="text-label uppercase text-text-muted">
  {`Specimen CBP Form 29 · ${t.name ?? 'Total'}, recomputed`}{stake.respondBy ? ` · reply due ${day(stake.respondBy)}` : ''}
</p>
...
<p data-testid="stake-stated"><span>The notice bills</span> <Figure {...t.statedTotal!} size="lg" plain tick /></p>
<p data-testid="stake-computed"><span>Recomputed:</span> <Figure {...t.computedTotal!} size="lg" plain tick /></p>
<p data-testid="stake-coverage" className="mt-3 max-w-xl text-body text-text-secondary">{coverageSentence(stake.coverage)}</p>
<p data-testid="stake-why">{lead} {middle} {closing}</p>
```
- `coverageSentence` builds R3.3 from `stake.coverage`. It is a module function in the component file.
- `lead` and `closing` are today's two sentences, chosen by `less`.
- `middle` is `feeSentence(l)` WHEN `l.kind === 'fee' && l.fee`, else today's duty sentence, unchanged (R3.8). `feeSentence` picks the case of R3.6. Amounts go through `figureAmount`; rate text, fiscal year and decision come from `l.fee`.
- Classes, sizes and the layout stay as today. `stake-coverage` takes the classes of `stake-why` (`text-body text-text-secondary`, `max-w-xl`) with a smaller top margin. A rule for it in DESIGN.md 5.1 is a human step (section 7).
- The component stays a server component with no button and no popover (R3.11).

## 5. `lib/notice-view.ts`
```ts
export function rowSummary(n: Notice, a: Pick<Assessment, 'lines'>): string;
```
- The body is today's `summary`, with the Form 29 case becoming:
  ```ts
  const off = a.lines.filter((l) => l.state === 'disagrees').length;
  const figures = off === 0 ? '' : ` · ${off} ${off === 1 ? 'figure disagrees' : 'figures disagree'}`;
  return `Rate advance on ${lines}${figures} · Entry ${last4(n.entryNumber.value)}`;
  ```
- `noticeView` builds `const assessment = assess(r)` once and passes it to `rowSummary(r.notice, assessment)` and to the view.
- `Notice` is the notice-extract type that `r.notice` already has.

## 6. Tests
- `lib/dispute-route.test.ts` [unit] builds its views by hand, with real engine figures and no store: `computeMpf({ enteredValue: makeFig('299720.00', { kind: 'stated', source: 'page 1, Total entered value' }), entryDate: '2026-10-08', table: FEE_TABLE, applies: true })`, then `calcOf(r.fee)` and `figJson`. The difference figure comes from `compareFigures(makeFig('1038.23', stated), r)`. A fee `AssessedLine` with state `disagrees`, one verified duty line, totals from `computeTotal` and `compareFigures`, `flags: []`, wrapped in a `NoticeView` with kind `cbp_form_29`, title `CBP Form 29 · Notice of Action` and `header.respondBy` `2026-12-19`. The courier view is the same with kind `courier_duty_invoice` and no response date. An under view uses a stated fee of `20.00` on an entered value of `2180.00`, so the engine clamps to the 34.58 minimum.
- `lib/fee-cap-stake.test.ts` [integration] calls `specimenStake(Date.parse('2026-12-02T10:00:00Z'))`, which reads the recorded hero from `fixtures/specimens/`, and renders `createElement(StakeHero, { stake })` with `renderToStaticMarkup`. Values are compared as decimals (`new D(x).equals(y)`), so a trailing zero does not matter. Its synthetic stakes (a duty line, an under fee line) are built by hand from `FigureJson` literals; they test wording only.
- `lib/row-summary.test.ts` [unit] casts small objects to `Notice` and `Assessment`, as `draft-builder.test.ts` does for `uncheckedCaption`.
- `e2e/fee-cap.spec.ts` runs on the main server (3210), in the `chromium` project, at 1440x900 and 390x844, with reduced motion. Each test is a new visitor (`test.use({ storageState: { cookies: [], origins: [] } })`). The landing shows only while the visitor's inbox lists nothing, and owner notices (forwarded email, `visitor` NULL) are listed in every inbox. So the test first loads `/` and, WHEN the inbox lists any row, calls `emptyStore()` from `e2e/helpers.ts`, as `demo.spec.ts` does, and loads `/` again. After Try a specimen it confirms with `confirmAsRead(page.request, path)` from `e2e/helpers.ts`, the step `fileConfirmedNotice` takes.

## 7. Changes outside the allowlists (human, task 7)
- The specimen, its PDF, PNG, photo, fields JSON and the recordings: done by a human before this spec.
- `README.md`: add `fee-cap-dispute` to the spec list, change "Sixteen features" to "Seventeen features", update the ticked and open task counts (`test/writeup.test.ts` recounts them), and check that the first paragraphs match the built landing and draft.
- `docs/DEVPOST.md`, `docs/gallery/CAPTIONS.md`, `design/DESIGN.md` 5.1 (the landing's two lines and the coverage sentence) and the thumbnails (`bun run thumbnails`).
- The existing tests listed in task 7.

## 8. Decisions
1. The fee basis is read from the calc, not from `fees.json`. The calc is the engine's record of what it applied, so the text cannot name a different row.
2. The fiscal year and decision are quoted from the source text by pattern. Working the fiscal year out from `effectiveTo` would be date arithmetic outside the engine, and a row with no such text says `the fee table`.
3. "With no cap" is proven by the engine before it is said. The fallback sentences make no claim about how the notice reached its figure.
4. The regulation citation gets its own kind, so a reader can tell a law from a tariff line, and the section number stays out of editable text.
5. The protest paragraph is its own paragraph, not part of the closing, so the closing slot keeps its rules and stays last.
6. The summary counts figures, not lines, because fee lines are figures too. It reads the same assessment the notice page shows.
