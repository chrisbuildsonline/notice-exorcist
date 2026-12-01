import { describe, expect, it } from 'vitest';
import { specimenStake } from './inbox';

// item 4: the landing's numbers are the engine's and the notice's, for the specimen it opens
describe('specimenStake', () => {
  it('is the Form 29 specimen: printed total, recomputed total, the disagreeing line and the reply date', async () => {
    const s = (await specimenStake())!;
    expect(s.totals.statedTotal).toMatchObject({ value: '648.36', prov: 'stated' });
    expect(s.totals.computedTotal).toMatchObject({ value: '706.32', prov: 'computed' });
    expect(s.totals.difference).toMatchObject({ value: '57.96', prov: 'computed' });
    expect(s.line).toMatchObject({ rateText: '9.2%', stated: { value: '385.02', prov: 'stated' }, computed: { value: '442.98', prov: 'computed' } });
    expect(s.line.description).toMatch(/kitchen towels/);
    expect(s.respondBy).toBe('2026-11-16');
  });

  it('is read once and cached', async () => {
    expect(await specimenStake()).toBe(await specimenStake());
  });
});
