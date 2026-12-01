import { checkConfirmValue } from './confirm-value';

// F27: a notice typed in by the user. The check here is shared by the form (in the browser) and the server route, so
// this file imports no node: module. It computes no figure: amounts are only checked and put in two-decimal form by
// checkConfirmValue, and duty-engine recomputes every duty and fee later from these stated values.

export type ManualKind = 'cbp_form_29' | 'courier_duty_invoice';
export type ManualLineInput = { description: string; hts: string; value: string; rateText: string; duty: string };
/** What the form posts: every value as typed. */
export type ManualInput = { kind: string | null; entryNumber: string; lines: ManualLineInput[]; mpf: string | null; hmf: string | null };
/** A checked entry: text trimmed, amounts in two-decimal form, fees null when not typed. */
export type ManualEntry = { kind: ManualKind; entryNumber: string; lines: ManualLineInput[]; mpf: string | null; hmf: string | null };
export type FieldError = { field: string; error: string };

export const MAX_LINES = 10;
/** The same pattern as HtsCode in notice-extract (schema/common.ts), which the package does not export. */
export const HTS_PATTERN = /^\d{4}\.\d{2}\.\d{2}(\.\d{2})?$/;

const KINDS: readonly string[] = ['cbp_form_29', 'courier_duty_invoice'];
const INPUT_KEYS: readonly string[] = ['kind', 'entryNumber', 'lines', 'mpf', 'hmf'];
const LINE_KEYS: readonly (keyof ManualLineInput)[] = ['description', 'hts', 'value', 'rateText', 'duty'];

const KIND_ERROR = 'Choose the kind of notice.';
const LINES_ERROR = `Add from 1 to ${MAX_LINES} lines.`;
const HTS_ERROR = 'Enter the HTS code as printed, like 6109.10.00 or 6109.10.00.12.';
const UNKNOWN_ERROR = 'This is not a field of the form.';
const SHAPE_ERROR = 'Send the form values as one object.';

type Check = { ok: true; value: string } | { ok: false; error: string };

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const text = (v: unknown): Check => checkConfirmValue('text', typeof v === 'string' ? v : '');
const money = (v: unknown): Check => checkConfirmValue('money', typeof v === 'string' ? v : '');
const hts = (v: unknown): Check => {
  const s = typeof v === 'string' ? v.trim() : '';
  return HTS_PATTERN.test(s) ? { ok: true, value: s } : { ok: false, error: HTS_ERROR };
};
/** An optional fee: null or empty is "not typed"; anything else must be an amount. */
const fee = (v: unknown): { ok: true; value: string | null } | { ok: false; error: string } =>
  v === null || v === undefined || (typeof v === 'string' && !v.trim()) ? { ok: true, value: null } : money(v);

const LINE_CHECKS: Record<keyof ManualLineInput, (v: unknown) => Check> = { description: text, hts, value: money, rateText: text, duty: money };

/** Checks everything and returns the entry when no field is bad. Errors are in page order. */
function run(input: unknown): { errors: FieldError[]; entry: ManualEntry | null } {
  if (!isObject(input)) return { errors: [{ field: 'body', error: SHAPE_ERROR }], entry: null };
  const errors: FieldError[] = [];
  const bad = (field: string, error: string) => errors.push({ field, error });

  // Unknown keys first: they are a shape fault, not a typed value.
  for (const k of Object.keys(input)) if (!INPUT_KEYS.includes(k)) bad(k, UNKNOWN_ERROR);

  const kind = typeof input.kind === 'string' && KINDS.includes(input.kind) ? (input.kind as ManualKind) : null;
  if (!kind) bad('kind', KIND_ERROR);

  const entryNumber = text(input.entryNumber);
  if (!entryNumber.ok) bad('entryNumber', entryNumber.error);

  const lines: ManualLineInput[] = [];
  const raw = input.lines;
  if (!Array.isArray(raw) || raw.length < 1 || raw.length > MAX_LINES) bad('lines', LINES_ERROR);
  else {
    raw.forEach((l, i) => {
      if (!isObject(l)) return bad(`lines[${i}]`, SHAPE_ERROR);
      for (const k of Object.keys(l)) if (!(LINE_KEYS as readonly string[]).includes(k)) bad(`lines[${i}].${k}`, UNKNOWN_ERROR);
      const out: Partial<ManualLineInput> = {};
      for (const k of LINE_KEYS) {
        const c = LINE_CHECKS[k](l[k]);
        if (c.ok) out[k] = c.value;
        else bad(`lines[${i}].${k}`, c.error);
      }
      lines.push(out as ManualLineInput);
    });
  }

  const mpf = fee(input.mpf);
  if (!mpf.ok) bad('mpf', mpf.error);
  const hmf = fee(input.hmf);
  if (!hmf.ok) bad('hmf', hmf.error);

  if (errors.length || !kind || !entryNumber.ok || !mpf.ok || !hmf.ok) return { errors, entry: null };
  return { errors, entry: { kind, entryNumber: entryNumber.value, lines, mpf: mpf.value, hmf: hmf.value } };
}

/** Every bad field, in page order, each with a message to show under it. Empty when the input is valid. */
export function manualErrors(input: unknown): FieldError[] {
  return run(input).errors;
}

/** The checked entry, or the first bad field in page order. The form and the server both use this. */
export function checkManualEntry(input: unknown): { ok: true; entry: ManualEntry } | ({ ok: false } & FieldError) {
  const r = run(input);
  if (r.entry) return { ok: true, entry: r.entry };
  return { ok: false, ...(r.errors[0] ?? { field: 'body', error: SHAPE_ERROR }) };
}

const PROV = { kind: 'stated', source: 'typed in by you' } as const;
const typed = <T>(value: T) => ({ value, confidence: 1, page: 1, prov: PROV });
const blank = () => ({ value: null, confidence: 0, page: 1, prov: PROV });

/**
 * The notice built from a checked entry, in the shape of Notice from notice-extract (the caller validates it). Every
 * typed value is stated at confidence 1; every field the form does not ask for is null at confidence 0. No field needs
 * confirmation: the user typed every value.
 */
export function buildManualNotice(e: ManualEntry): unknown {
  const fees = [
    ...(e.mpf !== null ? [{ name: typed('Merchandise Processing Fee'), kind: typed('mpf'), stated: typed(e.mpf) }] : []),
    ...(e.hmf !== null ? [{ name: typed('Harbor Maintenance Fee'), kind: typed('hmf'), stated: typed(e.hmf) }] : []),
  ];
  const courier = e.kind === 'courier_duty_invoice';
  return {
    kind: e.kind,
    noticeType: typed(courier ? 'Courier duty invoice' : 'CBP Form 29'),
    entryNumber: typed(e.entryNumber),
    importer: { name: blank(), address: blank() },
    port: blank(),
    actionType: blank(),
    dates: { entry: blank(), notice: blank(), responseDeadline: blank() },
    courier: courier ? { name: blank(), invoiceNumber: blank(), waybill: blank() } : null,
    informationRequested: [],
    // n is the line number in the order typed, not a figure.
    lines: e.lines.map((l, i) => ({
      n: typed(i + 1),
      description: typed(l.description),
      hts: typed(l.hts),
      value: typed(l.value),
      quantity: blank(),
      unit: blank(),
      rateText: typed(l.rateText),
      dutyStated: typed(l.duty),
    })),
    fees,
    statedTotals: [],
  };
}
