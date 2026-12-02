import { describe, expect, it } from 'vitest';
import { specimenStake } from './inbox';

// item 4: the landing's numbers are the engine's and the notice's, for the specimen it opens
describe('specimenStake', () => {
  it('is the Form 29 specimen: printed total, recomputed total, the disagreeing line and the reply date', async () => {
    const s = (await specimenStake(Date.parse('2026-12-02T10:00:00Z')))!;
    expect(s.totals.statedTotal).toMatchObject({ value: '1037.52', prov: 'stated' });
    expect(s.totals.computedTotal).toMatchObject({ value: '706.32', prov: 'computed' });
    expect(s.totals.difference).toMatchObject({ value: '331.2', prov: 'computed' });
    expect(s.totals.direction).toBe('over');
    expect(s.line).toMatchObject({ rateText: '9.2%', stated: { value: '774.18', prov: 'stated' }, computed: { value: '442.98', prov: 'computed' }, direction: 'over' });
    expect(s.line.description).toMatch(/kitchen towels/);
    // printed: notice 2026-10-27, reply by 2026-11-16; moved so the notice is three days old
    expect(s.respondBy).toBe('2026-12-19');
  });

  it('keeps the reply date ahead of today on any day', async () => {
    for (const now of ['2026-12-31T23:59:00Z', '2027-06-01T00:00:00Z']) {
      const s = (await specimenStake(Date.parse(now)))!;
      expect(Date.parse(`${s.respondBy}T00:00:00Z`)).toBeGreaterThan(Date.parse(now));
    }
  });

  it('is read once and cached: only the reply date is worked out per call', async () => {
    expect(await specimenStake(0)).toEqual(await specimenStake(0));
  });
});
