import { readFileSync } from 'node:fs';
import { computeTotal, type FeeResult, makeFig } from '@notice-exorcist/duty-engine';
import { extractNotice } from '@notice-exorcist/notice-extract';
import { type AssessedLine, type Assessment, assess, type FigureJson, figJson, type Totals } from './assess';
import { SPECIMENS } from './db';
import { type FeeBasis, feeBasis } from './draft-builder';
import { extractConfig, fixturesDir } from './intake';
import { type NoticeView, specimenDate } from './notice-view';

/** F33 R2.1: a notice's figure in the inbox: its recomputed total when it has one, else its amount at stake. */
export function rowFigure(v: NoticeView): FigureJson | null {
  return v.assessment?.totals.computedTotal ?? v.assessment?.atStake ?? null;
}

/** Engine total of every notice's inbox figure (`rowFigure`), or null when no notice has one. */
export function totalAtStake(views: NoticeView[]): FigureJson | null {
  const parts: FeeResult[] = views.flatMap((v) => {
    const s = rowFigure(v);
    if (!s) return [];
    const fee = makeFig(s.value, { kind: 'computed', formulaId: 'notice.atStake', inputs: {}, rounding: 'none' });
    return [{ status: 'ok' as const, fee, unrounded: fee.value, formulaId: 'notice.atStake' }];
  });
  if (parts.length === 0) return null;
  const t = computeTotal(parts);
  return t.status === 'ok' ? figJson(t.total) : null;
}

/**
 * Engine sum of `totals.difference` over the notices that overcharge (F31 R2), or null when none does. The figure
 * carries its formula id, `notice.disputed`.
 */
export function totalDisputed(views: NoticeView[]): (FigureJson & { formulaId: 'notice.disputed' }) | null {
  const parts: FeeResult[] = views.flatMap((v) => {
    const t = v.assessment?.totals;
    if (t?.direction !== 'over' || !t.difference) return [];
    const fee = makeFig(t.difference.value, { kind: 'computed', formulaId: 'notice.disputed', inputs: {}, rounding: 'none' });
    return [{ status: 'ok' as const, fee, unrounded: fee.value, formulaId: 'notice.disputed' }];
  });
  if (parts.length === 0) return null;
  const t = computeTotal(parts);
  if (t.status !== 'ok') return null;
  const inputs = t.total.prov.kind === 'computed' ? t.total.prov.inputs : {};
  const fig = makeFig(t.total.value, { kind: 'computed', formulaId: 'notice.disputed', inputs, rounding: 'none' });
  return { ...figJson(fig), formulaId: 'notice.disputed' };
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/**
 * "recomputed across 3 notices: 2 haunted · 1 at peace". The figure above it is the engine's recomputed duty and fees
 * (F23), and a notice that could not be read is counted on its own, never as haunted.
 */
export function inboxCaption(views: NoticeView[], approved: ReadonlySet<string> = new Set()): string {
  if (views.length === 0) return 'No notices yet';
  // A notice whose reply is approved is counted as such, never as haunted or at peace.
  const count = (k: string) => views.filter((v) => !approved.has(v.id) && v.assessment?.status.kind === k).length;
  const replied = views.filter((v) => approved.has(v.id)).length;
  const reading = views.filter((v) => v.status === 'reading').length;
  const failed = views.filter((v) => v.status === 'failed').length;
  const parts = [
    count('haunted') && `${count('haunted')} haunted`,
    count('unverified') && `${count('unverified')} unverified`,
    count('at_peace') && `${count('at_peace')} at peace`,
    replied && `${replied} ${replied === 1 ? 'reply' : 'replies'} approved`,
    reading && `${reading} reading`,
    failed && `${failed} couldn’t read`,
  ].filter(Boolean);
  return `recomputed across ${plural(views.length, 'notice', 'notices')}: ${parts.join(' · ')}`;
}

/** "just now", "5m", "2h", "3d" */
export function ago(iso: string, now = Date.now()): string {
  const s = Math.max(0, (now - Date.parse(iso)) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  return `${Math.floor(s / 86400)}d`;
}

let preview: Promise<Assessment | null> | undefined;

/** The haunted Form 29 specimen, read from its recording and checked by the engine, for the empty-state card. */
export function specimenPreview(): Promise<Assessment | null> {
  preview ??= (async () => {
    const bytes = new Uint8Array(readFileSync(SPECIMENS[0]!.path));
    const r = await extractNotice({ bytes }, { config: extractConfig('specimen'), fixturesDir: fixturesDir() });
    return r.ok ? assess(r) : null;
  })();
  return preview;
}

/**
 * The landing's stake (item 4, first 10 seconds): the specimen Form 29's printed total against the engine's
 * recomputation, the first disagreeing line, and the date the notice asks for a reply by. Every figure is the engine's
 * or the notice's, from the same recorded reading the specimen replays; nothing here is typed. Null when the specimen
 * cannot be read or has no disagreeing line.
 */
export type SpecimenStake = {
  totals: Pick<Totals, 'name' | 'statedTotal' | 'computedTotal' | 'difference' | 'direction'>;
  line: Pick<AssessedLine, 'label' | 'description' | 'hts' | 'rateText' | 'stated' | 'computed' | 'difference' | 'direction' | 'rateCheck' | 'section301'> & {
    /** F30: for a fee line, the rate, fee table and limits the engine applied; null for a duty line. */
    fee: FeeBasis | null;
  };
  respondBy: string | null;
};

let stake: Promise<(SpecimenStake & { noticeDate: string | null }) | null> | undefined;
/** The reply date follows the calendar (`specimenDate`), as on a specimen filed `now`. */
export async function specimenStake(now: number = Date.now()): Promise<SpecimenStake | null> {
  stake ??= (async () => {
    const bytes = new Uint8Array(readFileSync(SPECIMENS[0]!.path));
    const r = await extractNotice({ bytes }, { config: extractConfig('specimen'), fixturesDir: fixturesDir() });
    if (!r.ok) return null;
    const a = assess(r);
    const l = a.lines.find((x) => x.state === 'disagrees');
    const t = a.totals;
    if (!l || !t.statedTotal || !t.computedTotal || !t.difference) return null;
    return {
      totals: { name: t.name, statedTotal: t.statedTotal, computedTotal: t.computedTotal, difference: t.difference, direction: t.direction },
      line: { label: l.label, description: l.description, hts: l.hts, rateText: l.rateText, stated: l.stated, computed: l.computed, difference: l.difference, direction: l.direction, rateCheck: l.rateCheck, section301: l.section301, fee: feeBasis(l.calc) },
      respondBy: r.notice.dates.responseDeadline.value,
      noticeDate: r.notice.dates.notice.value,
    };
  })();
  const s = await stake;
  if (!s) return null;
  const { noticeDate, ...rest } = s;
  return { ...rest, respondBy: specimenDate(s.respondBy, noticeDate, now) };
}

/** The title of the specimen that leads (SPECIMENS[0]), for the card beside the landing's stake. */
export const specimenTitle = () => (SPECIMENS[0]!.id.includes('courier') ? 'Courier duty invoice' : 'CBP Form 29 · Notice of Action');
