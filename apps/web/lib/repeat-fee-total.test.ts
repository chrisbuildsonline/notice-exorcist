import { readFileSync } from 'node:fs';
import { extractNotice } from '@notice-exorcist/notice-extract';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Assessment } from './assess';
import { confirmationsFor, confirmFields } from './confirm';
import { SPECIMENS } from './db';
import { totalDisputed } from './inbox';
import { extractConfig, fileSpecimen, fixturesDir, getNotice } from './intake';
import { type NoticeView, noticeView } from './notice-view';
import { freshDataDir } from './test-env';

// F31 R1, R2: the hero Form 29 lists the MPF row twice among its totals. It is counted once and not asked again.
// The inbox heading shows the amount in dispute.

const FORM29 = 'specimen-2-form29';
const RULE = 'form29_total_repeats_fee';
const note = (fee: string) => `The reader listed the ${fee} row a second time among the totals. It is the same row, so it is counted once and not asked again.`;

/** The Form 29's recorded reading, as the store replays it. */
async function heroReading(): Promise<any> {
  const bytes = new Uint8Array(readFileSync(SPECIMENS.find((x) => x.id === FORM29)!.path));
  const r = await extractNotice({ bytes }, { config: extractConfig('specimen'), fixturesDir: fixturesDir() });
  expect(r.ok).toBe(true);
  return r;
}

/** Every honesty record in the reading with a rule and a path. */
function honestyRecords(r: any): { rule: string; path: string }[] {
  const out: { rule: string; path: string }[] = [];
  const walk = (x: unknown) => {
    if (Array.isArray(x)) return x.forEach(walk);
    if (x && typeof x === 'object') {
      const o = x as Record<string, unknown>;
      if (typeof o.rule === 'string' && typeof o.path === 'string') out.push({ rule: o.rule, path: o.path });
      Object.values(o).forEach(walk);
    }
  };
  walk(r.honesty);
  return out;
}

/** The index j of the total the guard marked as the fee row read twice. */
function repeatedTotal(r: any): number {
  const hits = honestyRecords(r)
    .filter((h) => h.rule === RULE)
    .map((h) => h.path.match(/statedTotals\[(\d+)\]\.(name|stated)$/))
    .filter((m): m is RegExpMatchArray => m !== null)
    .map((m) => Number(m[1]));
  expect(hits.length).toBeGreaterThan(0);
  expect(new Set(hits).size).toBe(1);
  return hits[0]!;
}

/** A field read as text, or as `{ value }`. */
const text = (f: unknown): string | null => (typeof f === 'string' ? f : f && typeof f === 'object' && 'value' in f ? String((f as { value: unknown }).value) : null);

const under = (j: number) => new RegExp(`(^|\\.)statedTotals\\[${j}\\](\\.|$)`);
const paths = (a: Assessment) => [...a.flags.map((f) => f.path), ...a.lines.flatMap((l) => l.confirm.map((f) => f.path))];

/** Files the hero in the store and views it with its confirmations, as the notice page does. */
async function heroView(): Promise<NoticeView> {
  const { id, settled } = fileSpecimen(FORM29)!;
  await settled;
  return noticeView(getNotice(id)!, confirmationsFor(id));
}

/** The hero with every flagged value confirmed as read, so R2 does not hang on R1. */
async function confirmedHero(): Promise<NoticeView> {
  const { id, settled } = fileSpecimen(FORM29)!;
  await settled;
  const a = noticeView(getNotice(id)!).assessment!;
  const values = [...a.flags, ...a.lines.flatMap((l) => l.confirm)].map((f) => ({ path: f.path, value: f.read ?? '' }));
  if (values.length) expect(confirmFields(id, values)).toEqual({ ok: true });
  return noticeView(getNotice(id)!, confirmationsFor(id));
}

describe('a fee row read twice among the totals', () => {
  const saved = process.env.CONFIRM_BELOW;

  beforeEach(() => {
    freshDataDir();
    delete process.env.CONFIRM_BELOW;
  });

  afterEach(() => {
    if (saved === undefined) delete process.env.CONFIRM_BELOW;
    else process.env.CONFIRM_BELOW = saved;
  });

  it('the hero reading has the guard record on one total, and its stated values stay in the reading', async () => {
    const r = await heroReading();
    const j = repeatedTotal(r);
    const t = r.notice.statedTotals[j];
    expect(t).toBeDefined();
    expect(t.name).toBeDefined();
    expect(t.stated).toBeDefined();
  });

  it('the hero has no flag and no confirm item, so Exorcise opens with no confirm step', async () => {
    const a = (await heroView()).assessment!;
    expect(a.flags).toEqual([]);
    expect(a.lines.flatMap((l) => l.confirm)).toEqual([]);
  });

  it('no flag or confirm item points into the repeated total', async () => {
    const j = repeatedTotal(await heroReading());
    const a = (await heroView()).assessment!;
    expect(paths(a).filter((p) => under(j).test(p))).toEqual([]);
  });

  it('the printed total is the Total amount due, not the repeated fee row', async () => {
    const r = await heroReading();
    const j = repeatedTotal(r);
    const a = (await heroView()).assessment!;
    expect(a.totals.name).toBe('Total amount due');
    expect(a.totals.name).not.toBe(text(r.notice.statedTotals[j].name));
    expect(a.totals.statedTotal?.value).toBe('17519.09');
    expect(a.totals.computedTotal?.value).toBe('17151.72');
    expect(a.totals.difference?.value).toBe('367.37');
    expect(a.totals.direction).toBe('over');
  });

  it('notes says once, in fixed words, that the fee row was read twice', async () => {
    const r = await heroReading();
    const fee = text(r.notice.statedTotals[repeatedTotal(r)].name);
    expect(fee).toBeTruthy();
    const a = (await heroView()).assessment!;
    expect(a.notes).toEqual([note(fee!)]);
  });

  it('the disagreeing line is still the MPF, 1038.23 against 670.86', async () => {
    const a = (await heroView()).assessment!;
    const l = a.lines.find((x) => x.state === 'disagrees')!;
    expect(l).toBeDefined();
    expect(l.label).toContain('Merchandise Processing Fee');
    expect(l.stated?.value).toBe('1038.23');
    expect(l.computed?.value).toBe('670.86');
  });

  it('with CONFIRM_BELOW set high, other fields still wait for the user, and the repeated total still does not', async () => {
    const j = repeatedTotal(await heroReading());
    process.env.CONFIRM_BELOW = '1';
    const a = (await heroView()).assessment!;
    const others = paths(a).filter((p) => !under(j).test(p));
    // other low-confidence fields keep their flag
    expect(others.length).toBeGreaterThan(0);
    // the repeated total is never asked
    expect(paths(a).filter((p) => under(j).test(p))).toEqual([]);
  });
});

describe('the amount in dispute', () => {
  beforeEach(() => {
    freshDataDir();
  });

  it('for the hero it is one computed figure, notice.disputed, equal to the difference: 367.37', async () => {
    const v = await confirmedHero();
    const t = v.assessment!.totals;
    expect(t.direction).toBe('over');
    const d = totalDisputed([v]);
    expect(d).not.toBeNull();
    expect(d!.prov).toBe('computed');
    expect(d!.value).toBe(t.difference!.value);
    expect(d!.value).toBe('367.37');
    expect(JSON.stringify(d)).toContain('"notice.disputed"');
  });

  it('is null for no views', () => {
    expect(totalDisputed([])).toBeNull();
  });

  it('is null when no view is over', async () => {
    const v = await confirmedHero();
    const a = v.assessment!;
    const notOver = { ...v, assessment: { ...a, totals: { ...a.totals, direction: 'under' } } } as NoticeView;
    const unread = { ...v, assessment: null } as unknown as NoticeView;
    expect(totalDisputed([notOver])).toBeNull();
    expect(totalDisputed([notOver, unread])).toBeNull();
  });
});
