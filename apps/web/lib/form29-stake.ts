import { readFileSync } from 'node:fs';
import { extractNotice } from '@notice-exorcist/notice-extract';
import { assess } from './assess';
import { SPECIMENS } from './db';
import { feeBasis } from './draft-builder';
import type { SpecimenStake } from './inbox';
import { extractConfig, fixturesDir } from './intake';
import { specimenDate } from './notice-view';

/**
 * Test helper: the landing stake built from the Form 29 specimen, as `specimenStake` builds it from the default
 * specimen. The default is now the courier invoice, so tests of the Form 29's stake build it here.
 */
export async function form29Stake(now: number): Promise<SpecimenStake> {
  const bytes = new Uint8Array(readFileSync(SPECIMENS.find((s) => s.id === 'specimen-2-form29')!.path));
  const r = await extractNotice({ bytes }, { config: extractConfig('specimen'), fixturesDir: fixturesDir() });
  if (!r.ok) throw new Error('the Form 29 specimen could not be read');
  const a = assess(r);
  const l = a.lines.find((x) => x.state === 'disagrees')!;
  const t = a.totals;
  return {
    totals: { name: t.name, statedTotal: t.statedTotal, computedTotal: t.computedTotal, difference: t.difference, direction: t.direction },
    line: { label: l.label, description: l.description, hts: l.hts, rateText: l.rateText, stated: l.stated, computed: l.computed, difference: l.difference, direction: l.direction, fee: feeBasis(l.calc) },
    respondBy: specimenDate(r.notice.dates.responseDeadline.value, r.notice.dates.notice.value, now),
  };
}
