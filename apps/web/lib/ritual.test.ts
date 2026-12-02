import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AssessedLine, Assessment, FigureJson } from './assess';
import { confirmationsFor, confirmFields } from './confirm';
import { fileNotice, getNotice } from './intake';
import { noticeView } from './notice-view';
import { buildRitual, GHOST_MS, LINE_MS, PEEL_MS, ROOM_MS, runRitual, STAGGER_MS, timeline } from './ritual';
import { freshDataDir, specimenBytes } from './test-env';

// F22 (.kiro/specs/exorcism-moment): what the ritual card draws, from the assessment. No arithmetic on money.

const fig = (value: string, prov: FigureJson['prov'] = 'computed'): FigureJson => ({ value, prov, source: prov === 'stated' ? 'page 1' : 'duty-engine compare.difference' });
const line = (over: Partial<AssessedLine>): AssessedLine => ({
  label: 'Line 1 · Towels',
  state: 'verified',
  stated: fig('10.00', 'stated'),
  computed: fig('10.00'),
  difference: null,
  direction: null,
  description: null,
  hts: null,
  rateText: null,
  confirm: [],
  calc: null,
  ...over,
});
const assessment = (lines: AssessedLine[], total: Partial<Assessment['totals']> = {}): Assessment => ({
  lines,
  status: { kind: 'haunted', count: lines.filter((l) => l.state === 'disagrees').length },
  atStake: null,
  fog: 0.5,
  flags: [],
  totals: { name: 'Total duty', statedTotal: null, computedTotal: null, difference: null, direction: null, flagged: false, calc: null, ...total },
});

describe('buildRitual', () => {
  const lines = [
    line({ label: 'Line 1 · Towels', state: 'disagrees', stated: fig('385.02', 'stated'), computed: fig('442.98'), difference: fig('57.96'), direction: 'under' }),
    line({ label: 'Line 2 · Wallets' }),
    line({ label: 'Line 3 · Tables', state: 'unsupported', computed: null }),
    line({ label: 'Line 4 · Plates', state: 'disagrees', stated: fig('20.00', 'stated'), computed: fig('12.00'), difference: fig('8.00'), direction: 'over' }),
  ];

  it('seals only disagreeing lines and checks only verified ones, in notice order', () => {
    const r = buildRitual(assessment(lines));
    expect(r.lines.map((l) => [l.index, l.seal, l.check])).toEqual([
      [0, true, false],
      [1, false, true],
      [2, false, false],
      [3, true, false],
    ]);
    expect(r.count).toBe(4);
    expect(r.sealed).toBe(2);
  });

  it('keeps the engine’s direction for each seal: over when the notice states more, under when less', () => {
    expect(buildRitual(assessment(lines)).lines.map((l) => l.direction)).toEqual(['under', null, null, 'over']);
  });

  it('the ghost carries the engine’s difference on the printed total, passed through untouched', () => {
    const r = buildRitual(assessment(lines, { difference: fig('49.96'), direction: 'under' }));
    expect(r.total).toEqual(fig('49.96'));
    expect(r.totalDirection).toBe('under');
  });

  it('with no printed total difference, one sealed line lends its own; several give no total (no sum is made here)', () => {
    expect(buildRitual(assessment([lines[0]!, lines[1]!])).total).toEqual(fig('57.96'));
    expect(buildRitual(assessment(lines)).total).toBeNull();
  });

  it('a line still waiting for confirmation gets neither seal nor check', () => {
    const r = buildRitual(assessment([line({ state: 'confirm', computed: null })]));
    expect(r.lines[0]).toMatchObject({ seal: false, check: false });
    expect(r.sealed).toBe(0);
  });

  it('refuses a sealed line whose difference has no provenance', () => {
    const bad = line({ state: 'disagrees', difference: { value: '1.00', prov: 'computed', source: '' }, direction: 'over' });
    expect(() => buildRitual(assessment([bad]))).toThrow(/provenance/);
  });

  it('does no arithmetic on money', () => {
    const src = readFileSync(new URL('./ritual.ts', import.meta.url), 'utf8');
    expect(src).not.toMatch(/Number\(|parseFloat|\bD\(|new D\b|\.minus\(|\.plus\(/);
  });
});

describe('timeline', () => {
  it('lines start STAGGER_MS apart; the ghost peels after the last line, the room lights as it leaves, settled after the fade', () => {
    const t = timeline(5, 1);
    expect(t.leaving).toBe(4 * STAGGER_MS + LINE_MS + PEEL_MS);
    expect(t.settled).toBe(t.leaving + Math.max(ROOM_MS, GHOST_MS - PEEL_MS));
  });

  it('with nothing sealed there is no ghost: the room lights when the last line ends', () => {
    const t = timeline(3, 0);
    expect(t.leaving).toBe(2 * STAGGER_MS + LINE_MS);
    expect(t.settled).toBe(t.leaving + ROOM_MS);
  });
});

describe('the demo Form 29', () => {
  beforeEach(() => {
    freshDataDir();
    delete process.env.EXTRACT_MODE;
  });

  it('seals line 1, which the notice states $331.20 over the engine, and the ghost carries $331.20', async () => {
    const { id, settled } = fileNotice({ bytes: specimenBytes('specimen-2-form29.pdf'), filename: 'specimen-2-form29.pdf', source: 'upload' });
    await settled;
    expect(confirmFields(id, [{ path: 'statedTotals[2].stated', value: '44.50' }])).toEqual({ ok: true });
    const r = buildRitual(noticeView(getNotice(id)!, confirmationsFor(id)).assessment!);
    expect(r.lines.filter((l) => l.seal).map((l) => [l.label, l.difference?.value, l.direction])).toEqual([['Line 1 · Cotton waffle-weave kitchen towels', '331.2', 'over']]);
    expect(r.total).toMatchObject({ value: '331.2', prov: 'computed' });
    expect(r.sealed).toBe(1);
    expect(r.count).toBe(5);
  });
});

describe('runRitual: the phase timers', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('plays, lets go of the paper at timeline.leaving, and is done at timeline.settled', () => {
    const set = vi.fn();
    runRitual(5, 1, false, set);
    const t = timeline(5, 1);
    expect(set.mock.calls).toEqual([['playing']]);
    vi.advanceTimersByTime(t.leaving - 1);
    expect(set).toHaveBeenLastCalledWith('playing');
    vi.advanceTimersByTime(1);
    expect(set).toHaveBeenLastCalledWith('leaving');
    vi.advanceTimersByTime(t.settled - t.leaving);
    expect(set).toHaveBeenLastCalledWith('done');
    expect(set).toHaveBeenCalledTimes(3);
  });

  it('cancel stops it where it is: no later phase arrives', () => {
    const set = vi.fn();
    const cancel = runRitual(5, 1, false, set);
    vi.advanceTimersByTime(500);
    cancel();
    vi.advanceTimersByTime(10_000);
    expect(set.mock.calls).toEqual([['playing']]);
  });

  it('with reduced motion it is done at once, with no timer', () => {
    const set = vi.fn();
    runRitual(5, 1, true, set);
    expect(set.mock.calls).toEqual([['done']]);
    expect(vi.getTimerCount()).toBe(0);
  });
});
