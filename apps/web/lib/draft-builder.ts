import type { AssessedLine, FigureJson } from './assess';
import type { Calc, CalcInput } from './calc';
import { type Citation, citeToken, type DraftContent, figToken, type ProvRef, segments } from './draft';
import type { NoticeView } from './notice-view';
import type { HtsCandidate, RulingRef } from './tariff';

/**
 * Builds the reply draft from provenance records. Structure, figures and citations come from code:
 * a figure is a `{{fig:id}}` token for a record the assessment already holds, never digits. Rate text and HTS
 * codes are quoted verbatim from their records. A model may only rephrase the connective slots (`opening`,
 * `closing`), and a slot with any digit outside a known token is rejected.
 */

export type LineTariff = { candidates: HtsCandidate[]; rulings: RulingRef[] } | null;

export type Phrasing = { opening?: string; closing?: string };

export class PhrasingRejected extends Error {
  constructor(readonly slot: string, reason: string) {
    super(`phrasing rejected (${slot}): ${reason}`);
    this.name = 'PhrasingRejected';
  }
}

const DEFAULTS: Required<Phrasing> = {
  opening: 'We checked each figure on the notice against the values and rates it prints.',
  closing: 'We ask that you review the lines above and either issue a corrected notice or explain how the notice figures were reached. The calculation trail for each line is attached.',
};

/** When the notice charges more than its own values and rates give, the reply disputes it and asks for the difference back. */
const DISPUTE: Required<Phrasing> = {
  opening: 'We dispute the amount on this notice. We checked each figure against the values and rates it prints, and the notice charges more than they give.',
  closing: 'We ask that you correct the notice to the checked figures and refund any amount paid over them. The calculation trail for each line is attached.',
};

const NAMES: Record<string, string> = {
  cbp_form_28: 'Request for Information (CBP Form 28)',
  cbp_form_29: 'Notice of Action (CBP Form 29)',
  courier_duty_invoice: 'duty invoice',
};

export type FeeBasis = {
  fee: string;
  /** The rate the engine applied, verbatim; null for a fixed fee (F32, `fee.mpf_informal`). */
  rateText: string | null;
  source: string;
  href?: string;
  fiscalYear: string | null;
  decision: string | null;
  minimum: CalcInput | null;
  maximum: CalcInput | null;
  /** F32: the fixed amount from the fee table for an informal-entry MPF, else null. */
  amount: CalcInput | null;
};

const fiscalYearOf = (source: string) => source.match(/Fiscal Year (\d{4})/)?.[1]?.replace(/^/, 'FY ') ?? null;
const decisionOf = (source: string) => /CBP Dec\. \d+-\d+/.exec(source)?.[0] ?? null;

/** F30: what a fee line's calculation applied: its rate, fee table, fiscal year, CBP decision and limits. Null for a duty line. */
export function feeBasis(calc: Calc | null): FeeBasis | null {
  // F32: the informal-entry MPF is a fixed amount from the fee table, with no rate
  const fixed = calc?.formulaId === 'fee.mpf_informal' ? calc.inputs.find((x) => x.key === 'amount' && x.kind === 'money') : undefined;
  if (fixed) {
    return { fee: 'MPF', rateText: null, source: fixed.source, fiscalYear: fiscalYearOf(fixed.source), decision: decisionOf(fixed.source), minimum: null, maximum: null, amount: fixed };
  }
  if (!calc?.formulaId.startsWith('fee.') || !calc.rate) return null;
  const money = (key: string) => calc.inputs.find((x) => x.key === key && x.kind === 'money') ?? null;
  return {
    fee: calc.formulaId === 'fee.hmf' ? 'HMF' : 'MPF',
    rateText: calc.rate.text,
    source: calc.rate.source,
    ...(calc.rate.href ? { href: calc.rate.href } : {}),
    fiscalYear: fiscalYearOf(calc.rate.source),
    decision: decisionOf(calc.rate.source),
    minimum: money('minimum'),
    maximum: money('maximum'),
    amount: null,
  };
}

/** 19 CFR 174.12: a protest is filed within 180 days of liquidation. */
const PROTEST = { kind: 'regulation', label: '19 CFR 174.12 · Time for filing protests', href: 'https://www.ecfr.gov/current/title-19/chapter-I/part-174/subpart-B/section-174.12' } as const;

/** A reply makes sense once a line disagrees with duty-engine and no flagged value is waiting for the user. */
export function canDraft(v: NoticeView): boolean {
  const a = v.assessment;
  return !!a && a.flags.length === 0 && !a.lines.some((l) => l.state === 'confirm') && a.lines.some((l) => l.state === 'disagrees');
}

/** Validates model phrasing: known slots only, strings, one line, no digit and no token except a known figure. */
function checkPhrasing(raw: unknown, figureIds: Set<string>): Phrasing {
  if (raw === undefined) return {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new PhrasingRejected('*', 'not an object');
  const out: Phrasing = {};
  for (const [slot, value] of Object.entries(raw)) {
    if (slot !== 'opening' && slot !== 'closing') throw new PhrasingRejected(slot, 'unknown slot');
    if (typeof value !== 'string' || !value.trim() || value.length > 600 || /[\r\n]/.test(value)) throw new PhrasingRejected(slot, 'not one line of text');
    for (const s of segments(value)) {
      if (s.t === 'cite' || (s.t === 'fig' && !figureIds.has(s.id))) throw new PhrasingRejected(slot, 'unknown token');
      if (s.t === 'text' && (/\d/.test(s.s) || /\{\{|\}\}/.test(s.s))) throw new PhrasingRejected(slot, 'bare number outside a token');
    }
    out[slot] = value.trim();
  }
  return out;
}

export type Skipped = { label: string; reason: string };

/**
 * R5.10: the lines the draft makes no claim about because the engine could not check them, with why. Kept apart
 * from the draft content, so it is not hashed and cannot affect approval.
 */
export function skippedLines(v: NoticeView): Skipped[] {
  return (v.assessment?.lines ?? [])
    .filter((l) => l.state === 'unsupported')
    .map((l) => ({ label: l.label, reason: l.rateText ? 'duty-engine cannot check its rate' : 'duty-engine has no fee table for it' }));
}

/** "Line 1 · Cotton towels" -> "Line 1 (Cotton towels)". */
const lineName = (l: AssessedLine) => {
  const [head, ...rest] = l.label.split(' · ');
  return rest.length ? `${head} (${rest.join(' · ')})` : l.label;
};

/**
 * F33 R3.1: the To, From and Re lines before the greeting, from the stated fields of the notice. A reference not
 * printed is left out.
 */
function letterHead(v: NoticeView): string[] {
  const s = v.assessment?.parties;
  const to =
    v.kind === 'courier_duty_invoice'
      ? (s?.courierName ?? 'the courier')
      : `U.S. Customs and Border Protection${s?.port ? `, port of ${s.port}` : ''}`;
  const from = [s?.importerName, s?.importerAddress].filter(Boolean).join(', ');
  const entry = s?.entryNumber ?? v.header?.entryNumber ?? null;
  const refs = [
    s?.invoiceNumber ? `invoice ${s.invoiceNumber}` : null,
    s?.waybill ? `waybill ${s.waybill}` : null,
    entry ? `entry ${entry}` : null,
  ].filter(Boolean);
  return [`To: ${to}`, `From: ${from || 'the importer'}`, `Re: ${refs.length ? refs.join(', ') : 'the notice'}`];
}

/**
 * The draft for a notice. `tariff[i]` is the HTS candidates and CROSS rulings found for line i, or null when
 * the tariff index is not built. Throws when there is nothing to dispute, or when `phrasing` is rejected.
 */
// F36 R3.2 to R3.4: the sign-off, the build date and the enclosures. Bracketed placeholders are plain text for the user to edit.
function signOff(importer: string | null | undefined, notChina: number[]): string[] {
  const date = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  const evidence = notChina.map(
    (n) =>
      `; for line ${n}, evidence of origin: the supplier's certificate of origin; production records from the factory (bills of materials, purchase records for the materials, work orders); the commercial invoice and packing list; the bill of lading or air waybill showing the port of loading`,
  );
  return ['Sincerely,', '[Your name]', '[Your title]', ...(importer ? [importer] : []), date, `Enclosures: the calculation trail${notChina.length ? `${evidence.join('')}.` : ''}`];
}

export function buildDraft(v: NoticeView, tariff: LineTariff[], phrasing?: unknown): DraftContent {
  const a = v.assessment;
  if (!a || !canDraft(v)) throw new Error('nothing to dispute: no line disagrees with duty-engine, or a value still needs confirming');

  const figures: ProvRef[] = [];
  const fig = (id: string, f: FigureJson) => {
    if (!figures.some((x) => x.id === id)) figures.push({ id, value: f.value, prov: f.prov, source: f.source });
    return figToken(id);
  };
  const citations: Citation[] = [];
  const cite = (c: Omit<Citation, 'id'>) => {
    const have = citations.find((x) => x.kind === c.kind && x.label === c.label);
    if (have) return citeToken(have.id);
    const id = `c${citations.length + 1}`;
    citations.push({ id, ...c });
    return citeToken(id);
  };
  const box = (source: string) => cite({ kind: 'notice', label: `Notice, ${source}` });

  // 'over': the notice states more than duty-engine computes, so the importer was overcharged.
  const over = (a.totals.direction ?? a.lines.find((l) => l.state === 'disagrees')?.direction) === 'over';
  const gap = (d: AssessedLine['direction']) => (d === 'over' ? 'an overcharge of' : 'a difference of');

  // The figure ids a slot may quote are the ones the code places below, so collect the paragraphs first.
  const body: string[] = [];
  const notChina: number[] = [];
  a.lines.forEach((l, i) => {
    if (l.state !== 'disagrees' || !l.stated || !l.computed || !l.difference || !l.calc) return;
    const key = `line${i + 1}`;
    const parts = [`${lineName(l)}: the notice states ${l.calc.formulaId.startsWith('fee.') ? 'a fee' : 'duty'} of ${fig(`${key}.stated`, l.stated)}${box(l.stated.source)}.`];
    const entered = l.calc.inputs.find((x) => x.key === 'enteredValue' && x.kind === 'money');
    const s = l.section301;
    if (s && (s.state === 'not_china' || s.state === 'not_listed' || s.state === 'rate')) {
      // F35 R4: a Section 301 line is stated against its chapter 99 list, with no HTS rate or ruling sentence
      const src = `HTS ${s.edition} chapter 99 ${s.note}`;
      const c = cite({ kind: 'hts', label: `Section 301 ${s.list} · ${s.heading} · ${s.note} · HTS ${s.edition}`, href: `https://hts.usitc.gov/search?query=${encodeURIComponent(s.heading)}` });
      const computed = fig(`${key}.computed`, l.computed);
      const diff = `${gap(l.direction)} ${fig(`${key}.difference`, l.difference)}`;
      parts.push(
        s.state === 'not_china'
          ? `Heading ${s.heading} (Section 301 ${s.list}, ${src}) applies only to products of China, and the notice prints the origin of the goods it covers as ${s.origin}, so no Section 301 duty is due: ${computed}, an overcharge of ${fig(`${key}.difference`, l.difference)}${c}. If CBP has found that these goods are of Chinese origin, for example after a review of where they were last substantially transformed or whether they were transshipped, we ask for the basis of that finding. We enclose evidence of their ${s.origin} origin, listed below.`
          : s.state === 'not_listed'
            ? `HTS ${s.covered} is not among the subheadings of Section 301 ${s.list} (heading ${s.heading}, ${src}), so no Section 301 duty is due: ${computed}, ${diff}${c}.`
            : `Heading ${s.heading} (Section 301 ${s.list}, ${src}) is ${s.rate}; applying it${entered ? ` to the entered value of ${fig(`${key}.enteredValue`, entered)}` : ''} gives ${computed}, ${diff}${c}.`,
      );
      body.push(parts.join(' '));
      // F36 R3.4: the line number of a not_china 301 line, for the enclosures paragraph
      if (s.state === 'not_china') notChina.push(i + 1);
      return;
    }
    const fee = feeBasis(l.calc);
    if (fee?.amount) {
      // F32: a fixed fee is stated from the fee table, cited as such, with no rate
      const table = `the ${fee.fiscalYear ? `${fee.fiscalYear} ` : ''}fee table${fee.decision ? ` (${fee.decision})` : ''}${cite({ kind: 'fee', label: fee.source })}`;
      parts.push(
        `Under ${table}, the ${fee.fee} for an informal entry, automated and not prepared by CBP personnel, is a fixed ${fig(`${key}.amount`, fee.amount)}, ${gap(l.direction)} ${fig(`${key}.difference`, l.difference)}.`,
      );
      body.push(parts.join(' '));
      return;
    }
    if (fee && entered) {
      // F30: a fee is checked against its fee table, cited as such, with the limit the engine applied
      const table = `the ${fee.fiscalYear ? `${fee.fiscalYear} ` : ''}fee table${fee.decision ? ` (${fee.decision})` : ''}${cite({ kind: 'fee', label: fee.source, ...(fee.href ? { href: fee.href } : {}) })}`;
      const limits =
        fee.minimum && fee.maximum
          ? `, at least ${fig(`${key}.minimum`, fee.minimum)} and at most ${fig(`${key}.maximum`, fee.maximum)}`
          : '';
      parts.push(
        `Under ${table}, the ${fee.fee} is ${fee.rateText} of the entered value of ${fig(`${key}.enteredValue`, entered)}${limits}, which gives ${fig(`${key}.computed`, l.computed)}, ${gap(l.direction)} ${fig(`${key}.difference`, l.difference)}.`,
      );
      body.push(parts.join(' '));
      return;
    }
    const rate = l.calc.rate;
    const basis = rate
      ? `the ${rate.text} rate ${rate.prov === 'stated' ? `printed on the notice${box(rate.source)}` : `in the tariff${cite({ kind: 'hts', label: rate.source, ...(rate.href ? { href: rate.href } : {}) })}`}`
      : 'the published fee table';
    // A specific or compound rate also uses the quantity: state every part, e.g. 12.1¢/kg × 4,340 kg + 4.6% × $57,870.00.
    const input = (k: string) => l.calc!.inputs.find((x) => x.key === k)?.text;
    const qty = input('quantity')?.replace(/^\d+/, (d) => Number(d).toLocaleString('en-US'));
    const perUnit = input('centsPerUnit') ?? input('dollarsPerUnit');
    const percent = input('percent');
    const parts2 =
      qty && perUnit
        ? `${perUnit} × ${qty}${percent && entered ? ` + ${percent} × ${fig(`${key}.enteredValue`, entered)}` : ''}`
        : null;
    parts.push(
      parts2
        ? `Applying ${basis}: ${parts2} gives ${fig(`${key}.computed`, l.computed)}, ${gap(l.direction)} ${fig(`${key}.difference`, l.difference)}.`
        : entered
        ? `Applying ${basis} to the entered value of ${fig(`${key}.enteredValue`, entered)} gives ${fig(`${key}.computed`, l.computed)}, ${gap(l.direction)} ${fig(`${key}.difference`, l.difference)}.`
        : `Duty-engine recomputes it from ${basis} as ${fig(`${key}.computed`, l.computed)}, ${gap(l.direction)} ${fig(`${key}.difference`, l.difference)}.`,
    );
    const t = tariff[i];
    const printed = t?.candidates.find((c) => c.printed);
    if (printed) {
      const href = `https://hts.usitc.gov/search?query=${encodeURIComponent(printed.code)}`;
      parts.push(`The ${printed.edition} lists a general rate of ${printed.rate} for HTS ${printed.code}${cite({ kind: 'hts', label: `HTS ${printed.code} · ${printed.rate} · ${printed.edition}`, href })}.`);
    }
    const ruling = t?.rulings[0];
    if (ruling) parts.push(`CROSS ruling ${ruling.number} may be relevant to these goods${cite({ kind: 'ruling', label: `CROSS ${ruling.number} · ${ruling.title}`, href: ruling.url })}.`);
    body.push(parts.join(' '));
  });

  const t = a.totals;
  if (t.statedTotal && t.computedTotal && t.difference) {
    const name = t.name ? ` as the ${t.name.toLowerCase()}` : '';
    // F33 R2.4: lines the engine cannot check are in the total as printed, so the sentence names them.
    const unchecked = (t.calc?.inputs ?? []).filter((x) => x.prov === 'stated');
    const recomputed = unchecked.length
      ? `the recomputed total, including ${unchecked.map((x, n) => `the ${x.label} of ${fig(`total.unchecked${n + 1}`, x)}`).join(' and ')} taken as printed, is`
      : 'the checked lines add up to';
    body.push(
      `In total, the notice states ${fig('total.stated', t.statedTotal)}${name}${box(t.statedTotal.source)}, while ${recomputed} ${fig('total.computed', t.computedTotal)}, ${gap(t.direction)} ${fig('total.difference', t.difference)}.`,
    );
  }

  const p = { ...(over ? DISPUTE : DEFAULTS), ...checkPhrasing(phrasing, new Set(figures.map((f) => f.id))) };
  const name = NAMES[v.kind ?? ''] ?? 'notice';
  const entry = v.header?.entryNumber;
  // F30: where the reply goes. A Form 29 is answered in writing by its response date; a courier invoice is disputed
  // with the courier.
  const route =
    v.kind === 'cbp_form_29'
      ? ' This is our written response to the Notice of Action, sent by the response date it gives.'
      : v.kind === 'courier_duty_invoice'
        ? ' This is a billing dispute with the courier that issued it.'
        : '';
  const opening = `We are writing about the ${name}${entry ? ` for entry ${entry}` : ''}${cite({ kind: 'notice', label: `${v.title}${entry ? `, entry ${entry}` : ''}` })}.${route} ${p.opening}`;
  if (v.kind === 'cbp_form_29' && over)
    body.push(`If the entry is liquidated as proposed, we will protest the liquidation on CBP Form 19 under 19 CFR Part 174, within 180 days of liquidation${cite(PROTEST)}.`);

  // The opening cites the notice first, so number the citations in order of first use.
  const paragraphs = [...letterHead(v), v.kind === 'courier_duty_invoice' ? 'Hello,' : 'Dear Officer,', opening, ...body, p.closing, ...signOff(a.parties?.importerName, notChina)];
  const order = [...new Set(paragraphs.flatMap((x) => segments(x).flatMap((s) => (s.t === 'cite' ? [s.id] : []))))];
  const rename = new Map(order.map((id, n) => [id, `c${n + 1}`]));
  return {
    paragraphs: paragraphs.map((x) => x.replace(/\{\{cite:(c\d+)\}\}/g, (_m, id: string) => citeToken(rename.get(id)!))),
    figures,
    citations: order.map((id) => ({ ...citations.find((c) => c.id === id)!, id: rename.get(id)! })),
  };
}
