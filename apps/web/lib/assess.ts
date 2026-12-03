import {
  compareFigures,
  computeHmf,
  computeInformalMpf,
  computeLineDuty,
  computeMpf,
  computeTotal,
  type Direction,
  type DutyResult,
  FEE_TABLE,
  type FeeResult,
  type Fig,
  makeFig,
  type ParsedRate,
  parseRateText,
  type StatedProv,
  type TariffProv,
} from '@notice-exorcist/duty-engine';
import type { ExtractOk } from '@notice-exorcist/notice-extract';
import { type Calc, calcOf } from './calc';
import { fogOpacity, lineState, type LineState, noticeStatus, type NoticeStatus } from './states';
import { edition as s301Edition, listByHeading, listOf, originOf } from './section301';
import { generalRate } from './tariff';

/**
 * A figure as the API sends it: decimal string, provenance kind and a human source. `rate` is set on a duty computed
 * at the snapshot's general rate instead of the printed one (F34): that rate text with `tariff` provenance.
 */
export type FigureJson = { value: string; prov: 'stated' | 'computed' | 'tariff'; source: string; rate?: FigureJson };

/** F34: the printed rate checked against the general rate of the printed HTS code in the bundled snapshot. */
export type RateCheck = {
  state: 'matches' | 'differs' | 'not_in_snapshot';
  printed: string;
  tariff: string | null;
  code: string;
  edition: string | null;
};

/** F35 R2.3: the Section 301 check of a 9903.88 line, or the missing finding on a product line (R2.10). */
export type Section301 = {
  state: 'not_china' | 'not_listed' | 'rate' | 'ok' | 'missing' | 'origin_unknown' | 'charged';
  list: string;
  heading: string;
  rate: string;
  note: string;
  edition: string;
  origin: string | null;
  covered: string | null;
  /** F36 R6.1: on a charged product line, the printed line number of the 9903.88 line that covers it. */
  chargedOn?: string;
};

/** A field the reader was unsure of (low confidence or an honesty rule). The user confirms or corrects it. */
export type Flag = { path: string; label: string; read: string | null; source: string; note?: string; suggestion?: string };

/** F33 R1: fixed notes and suggestions for flags a user could otherwise not answer without guessing. */
const COURIER_NOTE = 'The reader read the courier here. Type the importer printed on the invoice, not the courier.';
const TITLE_NOTE = 'The title printed at the top of the paper.';
const TITLES: Record<string, string> = {
  courier_duty_invoice: 'Duty and Tax Invoice',
  cbp_form_29: 'Notice of Action',
  cbp_form_28: 'Request for Information',
};

export type AssessedLine = {
  label: string;
  state: LineState;
  stated: FigureJson | null;
  computed: FigureJson | null;
  difference: FigureJson | null;
  /** Which way the notice is off on a disagreeing line (the engine's comparison), else null. */
  direction: Direction | null;
  description: string | null;
  hts: string | null;
  rateText: string | null;
  /** Flagged inputs of this line. While any is left, the line is not calculated. */
  confirm: Flag[];
  /** How the engine computed this line (the calculation drawer), or null when it did not. */
  calc: Calc | null;
  /** F34: duty lines with a printed code and rate only. Optional so fixtures built by hand still typecheck. */
  rateCheck?: RateCheck;
  /** F34 R2.6: the printed rate text, as stated. Set on duty lines with a printed rate. */
  printedRate?: FigureJson;
  /** F35: set on Section 301 lines and on China lines on a list that no 301 line covers. */
  section301?: Section301;
};

/** Two parsed rates are the same rate: same kind and equal decimal parts. Unsupported never equals anything. */
function sameRate(a: ParsedRate, b: ParsedRate): boolean {
  if (a.kind === 'free' && b.kind === 'free') return true;
  if (a.kind === 'ad_valorem' && b.kind === 'ad_valorem') return a.percent.eq(b.percent);
  if (a.kind === 'specific' && b.kind === 'specific') return a.currencyUnit === b.currencyUnit && a.per === b.per && a.amount.eq(b.amount);
  if (a.kind === 'compound' && b.kind === 'compound') return sameRate(a.parts[0], b.parts[0]) && sameRate(a.parts[1], b.parts[1]);
  return false;
}

/**
 * F34 R2: the check of one printed rate, and the snapshot rate to compute at when they differ. Returns null when a rate
 * cannot be parsed (design 2, open case: no state is set for it yet), and the line is computed as today.
 */
function checkRate(hts: string | null, printed: string | null): { check: RateCheck; use: { rate: ParsedRate; prov: TariffProv; source: string } | null } | null {
  if (!hts || printed === null) return null;
  const g = generalRate(hts);
  if (!g) return { check: { state: 'not_in_snapshot', printed, tariff: null, code: hts, edition: null }, use: null };
  const p = parseRateText(printed);
  const t = parseRateText(g.text);
  if (p.kind === 'unsupported' || t.kind === 'unsupported') return null;
  const check: RateCheck = { state: sameRate(p, t) ? 'matches' : 'differs', printed, tariff: g.text, code: hts, edition: g.edition };
  if (check.state === 'matches') return { check, use: null };
  const prov: TariffProv = { kind: 'tariff', source: 'https://hts.usitc.gov/', hts: g.code, edition: g.edition };
  return { check, use: { rate: t, prov, source: `HTS ${hts} general rate, ${g.edition}` } };
}

/** F35 R2.1: a Section 301 charge line. */
const is301 = (hts: string | null): boolean => !!hts && hts.startsWith('9903.88.');

/** The first 8 digits of a code, written with dots (4202.32.10), as the Section 301 lists hold them. */
function code8(hts: string): string {
  const d = hts.replace(/\D/g, '').slice(0, 8);
  return `${d.slice(0, 4)}.${d.slice(4, 6)}.${d.slice(6, 8)}`;
}

const isChina = (origin: string | null): boolean => origin !== null && /^china$/i.test(origin.trim());

/**
 * F35 R2.4 to R2.9: the state of one Section 301 line and the rate to compute it at: Free for not_china and
 * not_listed, the list rate otherwise. Returns null when the heading is on no list; the line is then computed as today.
 */
function check301(
  heading: string,
  printed: string | null,
  covered: { hts: string | null; description: string | null } | null,
): { info: Section301; use: { rate: ParsedRate; prov: TariffProv; source: string } } | null {
  const entry = listByHeading(heading);
  if (!entry) return null;
  const origin = covered ? originOf(covered.description ?? '') : null;
  const code = covered?.hts ?? null;
  const listRate = parseRateText(entry.rate);
  const p = printed === null ? null : parseRateText(printed);
  const state: Section301['state'] =
    origin !== null && !isChina(origin)
      ? 'not_china'
      : !code || !entry.codes.includes(code8(code))
        ? 'not_listed'
        : !p || !sameRate(p, listRate)
          ? 'rate'
          : 'ok';
  const info: Section301 = { state, list: entry.list, heading: entry.heading, rate: entry.rate, note: entry.note, edition: s301Edition, origin, covered: code };
  const source = `Section 301 ${entry.list} (${entry.heading}), HTS ${s301Edition} ${entry.note}`;
  const prov: TariffProv = { kind: 'tariff', source, hts: entry.heading, edition: s301Edition };
  const rate = state === 'not_china' || state === 'not_listed' ? parseRateText('Free') : listRate;
  return { info, use: { rate, prov, source } };
}

/**
 * The notice's printed total next to the engine's recomputation of the same total.
 * A flagged printed total is never shown as the total (statedTotal null, flagged true).
 */
export type Totals = {
  name: string | null;
  statedTotal: FigureJson | null;
  computedTotal: FigureJson | null;
  difference: FigureJson | null;
  /** Which way the printed total is off (the engine's comparison), else null. */
  direction: Direction | null;
  flagged: boolean;
  /** The engine's sum behind computedTotal, each part labelled with its line. */
  calc: Calc | null;
};

export type Assessment = {
  lines: AssessedLine[];
  status: NoticeStatus;
  atStake: FigureJson | null;
  fog: number;
  totals: Totals;
  /** Flagged fields that belong to no line (header, totals). */
  flags: Flag[];
  /**
   * Fixed sentences about what the reader read that needs no answer, such as a fee row listed twice (F31). `assess`
   * always sets it; it is optional only so older test fixtures that build an Assessment by hand still typecheck.
   */
  notes?: string[];
  /**
   * F33 R3.1: who the reply goes to and from, and the references printed on the paper, as stated (not money). Used
   * for the letter's To, From and Re lines. Optional so older fixtures that build an Assessment by hand still typecheck.
   */
  parties?: Parties;
};

export type Parties = {
  importerName: string | null;
  importerAddress: string | null;
  port: string | null;
  courierName: string | null;
  invoiceNumber: string | null;
  waybill: string | null;
  entryNumber: string | null;
};

/** The honesty rule that marks a totals row as a fee row read a second time. */
const REPEATS_FEE = 'form29_total_repeats_fee';

/** The indexes j of the totals the honesty guard marked as a fee row read twice. */
function repeatedTotals(r: ExtractOk): number[] {
  const js = (r.honesty ?? [])
    .filter((h) => h.rule === REPEATS_FEE)
    .map((h) => /^statedTotals\[(\d+)\]\.(name|stated)$/.exec(h.path)?.[1])
    .filter((j): j is string => j !== undefined)
    .map(Number);
  return [...new Set(js)].sort((a, b) => a - b);
}

const repeatNote = (fee: string) => `The reader listed the ${fee} row a second time among the totals. It is the same row, so it is counted once and not asked again.`;

type Leaf<T> = { value: T | null; prov: StatedProv; needs_confirmation?: boolean };
type AnyLeaf = Leaf<unknown>;

export function figJson(f: Fig): FigureJson {
  const p = f.prov;
  const source =
    p.kind === 'computed' ? `duty-engine ${p.formulaId}${p.rateText ? ` at ${p.rateText}` : ''}` : p.source;
  return { value: f.value.toString(), prov: p.kind, source };
}

const stated = (leaf: Leaf<string>): Fig | null => (leaf.value === null ? null : makeFig(leaf.value, leaf.prov));
const asPart = (fee: Fig): FeeResult => ({ status: 'ok', fee, unrounded: fee.value, formulaId: 'notice.total' });

/**
 * The engine's informal-entry MPF. The engine returns the fee table's amount with tariff provenance; here it becomes
 * the result of formula `fee.mpf_informal` with that amount as its one input, so the line shows a recomputed figure
 * and a calculation trail. The value is the engine's, unchanged.
 */
function informalMpf(entryDate: string): FeeResult {
  const r = computeInformalMpf({ entryDate, table: FEE_TABLE });
  if (r.status !== 'ok') return r;
  const fee: Fig = { value: r.fee.value, prov: { kind: 'computed', formulaId: r.formulaId, inputs: { amount: r.fee }, rounding: 'none' } };
  return { ...r, fee };
}

const isLeaf = (v: unknown): v is AnyLeaf => !!v && typeof v === 'object' && !Array.isArray(v) && 'value' in v && 'prov' in v;

/** Every stated field with its path (`lines[0].rateText`), as notice-extract names them. */
function leaves(v: unknown, path = '', out: Array<[string, AnyLeaf]> = []): Array<[string, AnyLeaf]> {
  if (isLeaf(v)) out.push([path, v]);
  else if (Array.isArray(v)) v.forEach((x, i) => leaves(x, `${path}[${i}]`, out));
  else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) leaves(x, path ? `${path}.${k}` : k, out);
  return out;
}

/** What each field is on the paper, in plain words (DESIGN.md 4, Confirm form). */
const LABELS: Record<string, string> = {
  value: 'Value of the goods', quantity: 'Quantity', unit: 'Unit of quantity', rateText: 'Duty rate', dutyStated: 'Duty amount',
  hts: 'Tariff code (HTS)', description: 'Description of the goods', n: 'Line number', kind: 'Fee type', noticeType: 'Notice type',
  entryNumber: 'Entry number', port: 'Port of entry', entry: 'Entry date', notice: 'Notice date', responseDeadline: 'Reply due by',
  invoiceNumber: 'Invoice number', waybill: 'Waybill number', actionType: 'Action taken', address: 'Address', name: 'Name',
  informationRequested: 'Information requested',
};

/** The short form a notice prints for a fee, kept beside the plain word "amount". */
const SHORT_FEE: Array<[RegExp, string]> = [
  [/merchandise processing|^mpf$/i, 'MPF'],
  [/harbou?r maintenance|^hmf$/i, 'HMF'],
];

/** "Total Duty" or "TOTAL DUTY" -> "Total duty". A short all-caps word in mixed case (USD) stays. */
function sentenceCase(s: string): string {
  const shouting = s === s.toUpperCase();
  return s
    .trim()
    .split(/\s+/)
    .map((w, i) => {
      const word = shouting || !/^[A-Z]{2,5}$/.test(w) ? w.toLowerCase() : w;
      return i === 0 ? word.charAt(0).toUpperCase() + word.slice(1) : word;
    })
    .join(' ');
}

/** The figure printed beside a name: "MPF amount", "Total duty amount"; a name that says "value" or "amount" stands alone. */
function amountLabel(name: string | null, kind: string | null = null): string {
  const n = name?.trim() ?? '';
  const short = kind === 'mpf' ? 'MPF' : kind === 'hmf' ? 'HMF' : SHORT_FEE.find(([re]) => re.test(n))?.[1];
  if (short) return `${short} amount`;
  if (!n) return 'Printed amount';
  return /\b(value|amount)$/i.test(n) ? sentenceCase(n) : `${sentenceCase(n)} amount`;
}

/** The plain-words label of a flagged field at `path` (as notice-extract names it), for the confirm form. */
export function labelOf(path: string, r: ExtractOk): string {
  const n = r.notice;
  const total = /^statedTotals\[(\d+)\]\.(stated|name)$/.exec(path);
  if (total) {
    if (total[2] === 'name') return 'Total line name';
    return amountLabel(n.kind === 'cbp_form_28' ? null : (n.statedTotals[Number(total[1])]?.name.value ?? null));
  }
  const fee = /^fees\[(\d+)\]\.(stated|name|kind)$/.exec(path);
  if (fee) {
    if (fee[2] === 'kind') return 'Fee type';
    if (fee[2] === 'name') return 'Fee name';
    const f = n.kind === 'cbp_form_28' ? undefined : n.fees[Number(fee[1])];
    return amountLabel(f?.name.value ?? null, f?.kind.value ?? null);
  }
  const party = /^(importer|courier)\.(\w+)$/.exec(path);
  if (party) return `${party[1] === 'importer' ? 'Importer' : 'Courier'} ${(LABELS[party[2]!] ?? party[2]!).toLowerCase()}`;
  const last = /([A-Za-z]\w*)(?:\[\d+\])?$/.exec(path)?.[1] ?? path;
  return LABELS[last] ?? sentenceCase(last.replace(/([a-z])([A-Z])/g, '$1 $2'));
}

type Internal = { line: AssessedLine; scope: 'duty' | 'fee'; stated: Fig | null; computed: Fig | null };

/**
 * Checks every figure the notice states (line duties and fees) with duty-engine.
 * Rates are the rate text printed on the notice; amount at stake is the engine total of the checked parts.
 * A line with a flagged input is not calculated until the user confirms it (R4.9).
 */
export function assess(r: ExtractOk): Assessment {
  const n = r.notice;
  // A fee row read twice among the totals is the same row: never a flag, never the printed total (F31 R1).
  const repeats = n.kind === 'cbp_form_28' ? [] : repeatedTotals(r);
  const inRepeat = (p: string) => repeats.some((j) => p === `statedTotals[${j}]` || p.startsWith(`statedTotals[${j}].`));
  // A courier invoice prints no port of entry: a port read as nothing there is not asked, since no value on the paper
  // could answer it. Every other flag stays.
  const unanswerable = (p: string, l: AnyLeaf) => n.kind === 'courier_duty_invoice' && p === 'port' && l.value === null;
  const flagged = new Map(leaves(n).filter(([p, l]) => l.needs_confirmation === true && !inRepeat(p) && !unanswerable(p, l)).map(([p, l]) => [p, l]));
  const notes = n.kind === 'cbp_form_28' ? [] : repeats.map((j) => repeatNote(n.statedTotals[j]?.name.value ?? 'fee'));
  const courierPaths = new Set((r.honesty ?? []).filter((h) => h.rule === 'courier_importer_is_courier').map((h) => h.path));
  // F33 R1: a note for the importer the reader took from the courier, and a note and a suggested title for a notice
  // type read as nothing. The suggestion is fixed text chosen by notice kind.
  const extra = (p: string, read: string | null): Pick<Flag, 'note' | 'suggestion'> => {
    if (courierPaths.has(p)) return { note: COURIER_NOTE };
    if (p === 'noticeType' && !read) return { note: TITLE_NOTE, ...(TITLES[n.kind] ? { suggestion: TITLES[n.kind] } : {}) };
    return {};
  };
  const flagsAt = (paths: string[]): Flag[] =>
    paths.flatMap((p) => {
      const l = flagged.get(p);
      if (!l) return [];
      const read = l.value === null ? null : String(l.value);
      return [{ path: p, label: labelOf(p, r), read, source: l.prov.source, ...extra(p, read) }];
    });

  const items: Internal[] = [];
  const parts: Array<DutyResult | FeeResult> = [];
  const add = (scope: Internal['scope'], label: string, statedFig: Fig | null, confirm: Flag[], compute: () => DutyResult | FeeResult | null, extra: Pick<AssessedLine, 'description' | 'hts' | 'rateText'>) => {
    const result = confirm.length ? null : compute();
    const c = statedFig && result ? compareFigures(statedFig, result) : null;
    const computed = c && c.state !== 'unsupported' ? c.computed : null;
    items.push({
      scope,
      stated: statedFig,
      computed,
      line: {
        label,
        state: lineState({ comparison: c?.state ?? null, needsConfirmation: confirm.length > 0 }),
        stated: statedFig ? figJson(statedFig) : null,
        computed: computed ? figJson(computed) : null,
        difference: c?.state === 'disagrees' ? figJson(c.difference) : null,
        direction: c?.state === 'disagrees' ? c.direction : null,
        ...extra,
        confirm,
        calc: computed ? calcOf(computed) : null,
      },
    });
  };

  let totals: Totals = { name: null, statedTotal: null, computedTotal: null, difference: null, direction: null, flagged: false, calc: null };

  if (n.kind !== 'cbp_form_28') {
    // F35 R2.2: the index of the line a Section 301 line names as `line N`, by printed line number, else by position.
    const coveredIndex = (desc: string | null): number => {
      const m = /\bline (\d+)\b/i.exec(desc ?? '');
      if (!m) return -1;
      const at = n.lines.findIndex((x) => !is301(x.hts.value) && String(x.n.value) === m[1]);
      return at >= 0 ? at : Number(m[1]) - 1 < n.lines.length ? Number(m[1]) - 1 : -1;
    };
    const coveredBy301 = new Set<number>();
    // F36 R6.2: the covering 9903.88 line's finding and printed line number, by covered line index.
    const chargedBy = new Map<number, { info: Section301; n: string }>();
    n.lines.forEach((l, i) => {
      const value = stated(l.value);
      const confirm = flagsAt(['value', 'quantity', 'unit', 'rateText', 'dutyStated'].map((k) => `lines[${i}].${k}`));
      const ci = is301(l.hts.value) ? coveredIndex(l.description.value) : -1;
      if (ci >= 0) coveredBy301.add(ci);
      const cov = ci >= 0 ? n.lines[ci] : undefined;
      const s301 = is301(l.hts.value) ? check301(l.hts.value!, l.rateText.value, cov ? { hts: cov.hts.value, description: cov.description.value } : null) : null;
      const checked = is301(l.hts.value) ? null : checkRate(l.hts.value, l.rateText.value);
      const use = s301?.use ?? checked?.use ?? null;
      add('duty', `Line ${l.n.value ?? '?'} · ${l.description.value ?? 'duty'}`, stated(l.dutyStated), confirm, () => {
        if (!value || l.rateText.value === null) return null;
        const result = computeLineDuty({
          rate: use?.rate ?? parseRateText(l.rateText.value),
          rateProv: use?.prov ?? l.rateText.prov,
          enteredValue: value,
          quantity: l.quantity.value !== null && l.unit.value !== null ? { value: makeFig(l.quantity.value, l.quantity.prov), unit: l.unit.value } : undefined,
        });
        // A rate the engine cannot check is not a checked part: it counts as stated, not as unknown at stake.
        if (result.status === 'ok') parts.push(result);
        return result;
      }, { description: l.description.value, hts: l.hts.value, rateText: l.rateText.value });
      // F34: the check, the printed rate as stated, and the snapshot rate on a duty recomputed at it.
      const line = items[items.length - 1]!.line;
      if (l.rateText.value !== null) line.printedRate = { value: l.rateText.value, prov: 'stated', source: l.rateText.prov.source };
      if (checked) line.rateCheck = checked.check;
      if (s301) line.section301 = s301.info;
      if (s301 && ci >= 0 && !chargedBy.has(ci)) chargedBy.set(ci, { info: s301.info, n: String(l.n.value ?? i + 1) });
      if (use && line.computed) line.computed = { ...line.computed, rate: { value: use.rate.raw, prov: 'tariff', source: use.source } };
      // F36 R5.3 to R5.5: a duty-free line's trail says why no duty is due.
      if (line.calc && line.calc.formulaId === 'line.free') {
        const s = line.section301;
        const why =
          s?.state === 'not_china'
            ? `No Section 301 duty is due: heading ${s.heading} applies only to products of China, and these goods are printed as from ${s.origin}`
            : s?.state === 'not_listed'
              ? `No Section 301 duty is due: HTS ${s.covered} is not on Section 301 ${s.list}`
              : !s && l.hts.value
                ? `This line is duty-free under HTS ${l.hts.value}`
                : null;
        if (why) line.calc = { ...line.calc, formula: why };
      }
    });

    // F35 R2.10: a China line on a list that no Section 301 line covers. A finding only: its duty is unchanged.
    n.lines.forEach((l, i) => {
      const line = items[i]?.line;
      const hts = l.hts.value;
      if (!line || !hts || is301(hts)) return;
      // F36 R6.2: a line whose 301 duty is on a 9903.88 line says where. A finding only: duty and state are unchanged.
      const by = chargedBy.get(i);
      if (by) {
        const s = by.info;
        line.section301 = { state: 'charged', list: s.list, heading: s.heading, rate: s.rate, note: s.note, edition: s.edition, origin: originOf(l.description.value ?? ''), covered: hts, chargedOn: by.n };
        return;
      }
      if (coveredBy301.has(i)) return;
      const origin = originOf(l.description.value ?? '');
      // F36 R1.2: a listed line that prints no origin is origin unknown. Its duty and state are unchanged.
      const entry = isChina(origin) || origin === null ? listOf(hts) : null;
      if (!entry) return;
      line.section301 = { state: origin === null ? 'origin_unknown' : 'missing', list: entry.list, heading: entry.heading, rate: entry.rate, note: entry.note, edition: s301Edition, origin, covered: hts };
    });

    // The engine takes the unit with the quantity but its trail keeps only numbers: name the printed unit on each
    // quantity and per-unit rate, so a trail never reads '4340' without 'kg'.
    n.lines.forEach((l, i) => {
      const calc = items[i]?.line.calc;
      const unit = l.unit.value;
      if (!calc || !unit) return;
      for (const input of calc.inputs) {
        if (input.kind === 'quantity' && input.text && !input.text.endsWith(unit)) input.text = `${input.text} ${unit}`;
        if (input.kind === 'rate' && (input.key === 'centsPerUnit' || input.key === 'dollarsPerUnit') && input.text && !input.text.includes('/')) input.text = `${input.text}/${unit}`;
      }
    });
    const tvIndex = n.statedTotals.findIndex((t) => t.name.value === 'Total entered value');
    const totalValue = n.statedTotals[tvIndex];
    const entered = totalValue ? stated(totalValue.stated) : null;
    const entryDate = n.dates.entry.value;
    n.fees.forEach((f, i) => {
      const confirm = flagsAt([`fees[${i}].stated`, `fees[${i}].kind`, ...(tvIndex >= 0 ? [`statedTotals[${tvIndex}].stated`] : []), 'dates.entry']);
      add('fee', f.name.value ?? 'Fee', stated(f.stated), confirm, () => {
        if (f.kind.value === 'courier_fee') return { status: 'unsupported', reason: 'no_fee_table_for_date' };
        // F32 R2: an MPF row printed as informal is the fixed informal-entry fee, not the ad valorem one.
        if (f.kind.value === 'mpf' && /informal/i.test(f.name.value ?? '')) {
          if (!entryDate) return null;
          const result = informalMpf(entryDate);
          parts.push(result);
          return result;
        }
        if (!entered || !entryDate) return null;
        const input = { enteredValue: entered, entryDate, table: FEE_TABLE, applies: true };
        const result = f.kind.value === 'mpf' ? computeMpf(input) : computeHmf({ ...input, ocean: true });
        parts.push(result);
        return result;
      }, { description: null, hts: null, rateText: null });
    });

    // The printed total, and the engine's sum of the same lines: duty lines for a duty total, every line otherwise.
    // Lines the engine cannot check count as stated; a line not yet calculated leaves no recomputation.
    const pj = n.statedTotals.findLastIndex((t, i) => !repeats.includes(i) && /total/i.test(t.name.value ?? '') && !/entered value/i.test(t.name.value ?? ''));
    const printed = n.statedTotals[pj];
    if (printed) {
      const name = printed.name.value;
      const isFlagged = flagged.has(`statedTotals[${pj}].stated`) || flagged.has(`statedTotals[${pj}].name`);
      const statedTotal = isFlagged ? null : stated(printed.stated);
      const scope = items.filter((it) => !/duty/i.test(name ?? '') || it.scope === 'duty');
      const figs = scope.map((it) => (it.line.state === 'unsupported' ? it.stated : it.computed));
      const sum = scope.length && figs.every((f): f is Fig => f !== null) ? computeTotal(figs.map(asPart)) : null;
      const computedTotal = sum?.status === 'ok' ? sum.total : null;
      const cmp = statedTotal && computedTotal ? compareFigures(statedTotal, { status: 'ok', total: computedTotal }) : null;
      totals = {
        name,
        statedTotal: statedTotal ? figJson(statedTotal) : null,
        computedTotal: computedTotal ? figJson(computedTotal) : null,
        difference: cmp?.state === 'disagrees' ? figJson(cmp.difference) : null,
        direction: cmp?.state === 'disagrees' ? cmp.direction : null,
        flagged: isFlagged,
        calc: computedTotal ? calcOf(computedTotal, scope.map((it) => it.line.label)) : null,
      };
    }
  }

  const lines = items.map((it) => it.line);
  const onLines = new Set(lines.flatMap((l) => l.confirm.map((f) => f.path)));
  const states = lines.map((l) => l.state);
  const total = parts.length > 0 ? computeTotal(parts) : null;
  return {
    lines,
    status: noticeStatus(states),
    atStake: total?.status === 'ok' ? figJson(total.total) : null,
    fog: fogOpacity(states),
    totals,
    flags: mergeTotalNames(flagsAt([...flagged.keys()].filter((p) => !onLines.has(p)))),
    notes,
    parties: {
      importerName: n.importer.name.value,
      importerAddress: n.importer.address.value,
      port: n.port.value,
      courierName: n.kind === 'courier_duty_invoice' ? n.courier.name.value : null,
      invoiceNumber: n.kind === 'courier_duty_invoice' ? n.courier.invoiceNumber.value : null,
      waybill: n.kind === 'courier_duty_invoice' ? n.courier.waybill.value : null,
      entryNumber: n.entryNumber.value,
    },
  };
}

/**
 * A printed total whose name and amount are both flagged (a totals row that repeats a fee) is asked once, as the
 * number: "Printed total" 44.50, with the printed name in the note. Confirming the amount confirms the name as read
 * (lib/confirm). A flagged name with nothing read stays its own text field.
 */
function mergeTotalNames(flags: Flag[]): Flag[] {
  const byPath = new Map(flags.map((f) => [f.path, f]));
  return flags.flatMap((f) => {
    const name = /^(statedTotals\[\d+\])\.name$/.exec(f.path);
    if (name && f.read !== null && byPath.has(`${name[1]}.stated`)) return [];
    const amount = /^(statedTotals\[\d+\])\.stated$/.exec(f.path);
    const named = amount ? byPath.get(`${amount[1]}.name`) : undefined;
    return named?.read ? [{ ...f, label: 'Printed total', note: `Printed as “${named.read}”` }] : [f];
  });
}
