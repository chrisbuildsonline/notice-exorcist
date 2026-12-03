import { existsSync, readFileSync } from 'node:fs';
import type { ExtractResult, FailureReason } from '@notice-exorcist/notice-extract';
import { type Assessment, assess } from './assess';
import { applyConfirmations, type Confirmation } from './confirm';
import { SPECIMENS } from './db';
import type { NoticeRow } from './intake';
import { type Reading, readingOf, type StoredMeta } from './reading';

const FAILURES: Record<FailureReason, string> = {
  no_fixture: 'No recorded reading for this file, and this server only replays recordings.',
  model_unreachable: 'No recorded reading for this file, and no local model is running to read it.',
  timeout: 'Reading took too long. Try again, or upload a clearer copy.',
  not_json: 'The reader could not make sense of this file. Try a clearer copy.',
  schema_invalid: 'The reader could not make sense of this file. Try a clearer copy.',
  unrecognized_document: 'This does not look like a CBP Form 28, 29 or courier duty invoice.',
  unsupported_input: 'That file is not a PDF, PNG or JPEG.',
  too_many_pages: 'That PDF has too many pages.',
};

const TITLES: Record<string, string> = {
  cbp_form_28: 'CBP Form 28 · Request for information',
  cbp_form_29: 'CBP Form 29 · Notice of Action',
  courier_duty_invoice: 'Courier duty invoice',
};

export type NoticeView = {
  id: string;
  status: NoticeRow['status'];
  kind: string | null;
  source: NoticeRow['source'];
  createdAt: string;
  title: string;
  summary: string;
  failure?: { reason: FailureReason; message: string };
  /** As printed on the notice (stated fields, not money). */
  header?: { entryNumber: string | null; noticeDate: string | null; respondBy: string | null; datesMoved?: boolean };
  assessment?: Assessment;
  /** Where the reading came from (F27). Only on a read notice; never on one that is reading or failed. */
  reading?: Reading;
};

/**
 * R5.6: said once on the notice when the engine could not check some lines, which then count as stated.
 * The count is a plain integer, not money. Null when every line was checkable.
 */
export function uncheckedCaption(a: Pick<Assessment, 'lines'>): string | null {
  const n = a.lines.filter((l) => l.state === 'unsupported').length;
  if (n === 0) return null;
  return n === 1 ? '1 line is not checked and counts as stated.' : `${n} lines are not checked and count as stated.`;
}

// "ending 5187", not "…5187": CSS truncation adds its own ellipsis.
const last4 = (s: string | null) => (s ? `ending ${s.replace(/\D/g, '').slice(-4)}` : 'unknown');

function summary(r: Extract<ExtractResult, { ok: true }>, a: Assessment): string {
  const n = r.notice;
  const lines = `${n.lines.length} ${n.lines.length === 1 ? 'line' : 'lines'}`;
  if (n.kind === 'cbp_form_28') return `Asks for ${n.informationRequested.length} items · Entry ${last4(n.entryNumber.value)}`;
  if (n.kind === 'cbp_form_29') {
    // F30: how many figures disagree, fees included, so 'on 4 lines' never reads as 4 wrong lines
    // name what disagrees, not the notice's action, so a wrong MPF never reads as a wrong rate on every line
    const off = a.lines.filter((l) => l.state === 'disagrees').map((l) => l.label.split(' · ')[0]!);
    const what = off.length === 0 ? `${lines}, all checked` : `${off.join(', ')} ${off.length === 1 ? 'disagrees' : 'disagree'}`;
    return `${what} · Entry ${last4(n.entryNumber.value)}`;
  }
  return `${n.courier.name.value ?? 'Courier'} · duty and fees, ${lines}`;
}

const DAY = 86_400_000;

/**
 * Specimens are synthetic, so their dates follow the calendar, not the scan: the notice is dated three days before
 * `filedAt` and every other date moves by the same whole number of days, so the reply date is always ahead. A date
 * that is not an ISO day is returned as it is.
 */
export function specimenDate(iso: string | null, noticeIso: string | null, filedAt: string | number): string | null {
  const t = Date.parse(`${iso}T00:00:00Z`);
  const notice = Date.parse(`${noticeIso}T00:00:00Z`);
  const filed = new Date(filedAt).getTime();
  if (!iso || Number.isNaN(t) || Number.isNaN(notice) || Number.isNaN(filed)) return iso;
  const shift = Math.floor(filed / DAY) - 3 - Math.round(notice / DAY);
  return new Date(t + shift * DAY).toISOString().slice(0, 10);
}

/**
 * A specimen's paper is ours, so its printed importer is known (fixtures/specimens/<id>.fields.json). Where the reader
 * took the courier for the importer, the confirm field is filled with the printed importer, so the courier example
 * confirms in one click. An uploaded notice gets no such fill.
 */
function withSpecimenImporter(a: Assessment, filename: string | null): Assessment {
  const s = filename ? SPECIMENS.find((x) => x.filename === filename) : undefined;
  const fields = s?.path.replace(/\.pdf$/, '.fields.json');
  if (!fields || !existsSync(fields)) return a;
  const printed = (JSON.parse(readFileSync(fields, 'utf8')) as { importer?: Record<string, string> }).importer ?? {};
  const fill = (f: Assessment['flags'][number]) => {
    const v = f.note?.startsWith('The reader read the courier here.') && f.path.startsWith('importer.') ? printed[f.path.slice('importer.'.length)] : undefined;
    return v && f.read !== v ? { ...f, suggestion: v, note: 'The reader read the courier here. Filled in with the importer this specimen prints; check it on the scan.' } : f;
  };
  return { ...a, flags: a.flags.map(fill), lines: a.lines.map((l) => ({ ...l, confirm: l.confirm.map(fill) })) };
}

/**
 * What the API and the inbox show for a stored notice. A failed reading carries a reason and no figures.
 * Values the user confirmed are applied before the engine checks anything.
 */
export function noticeView(row: NoticeRow, confirmations: Confirmation[] = []): NoticeView {
  const base = { id: row.id, status: row.status, kind: row.kind, source: row.source, createdAt: row.created_at };
  if (row.status === 'reading' || !row.extracted_json) return { ...base, title: row.filename, summary: 'Reading the notice…' };
  const read = JSON.parse(row.extracted_json) as ExtractResult;
  if (!read.ok) return { ...base, title: row.filename, summary: FAILURES[read.reason], failure: { reason: read.reason, message: FAILURES[read.reason] } };
  const r = { ...read, notice: applyConfirmations(read.notice, confirmations) };
  const n = r.notice;
  const specimen = row.source === 'specimen';
  const moved = (iso: string | null) => (specimen ? specimenDate(iso, n.dates.notice.value, row.created_at) : iso);
  const header = { entryNumber: n.entryNumber.value, noticeDate: moved(n.dates.notice.value), respondBy: moved(n.dates.responseDeadline.value), datesMoved: specimen };
  // From the stored meta only. The meta is read as StoredMeta, since a manual notice stores provider `manual`.
  const reading = readingOf(read.meta as StoredMeta);
  const assessment = withSpecimenImporter(assess(r), specimen ? row.filename : null);
  return { ...base, title: TITLES[n.kind] ?? n.kind, summary: summary(r, assessment), header, assessment, ...(reading ? { reading } : {}) };
}
