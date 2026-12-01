import { describe, expect, it } from 'vitest';
import { classify } from './who-built-what';

describe('who-built-what classify', () => {
  it('counts .kiro to Kiro, a kiro: commit to Kiro, Magic UI to its own row and the rest to Claude Code', () => {
    expect(classify('.kiro/specs/honest-reading/tasks.md', false)).toEqual({ row: 'kiro', kind: 'specs and steering' });
    expect(classify('apps/web/lib/reading.ts', true)).toEqual({ row: 'kiro', kind: 'code' });
    expect(classify('e2e/honest-reading.spec.ts', true)).toEqual({ row: 'kiro', kind: 'tests' });
    expect(classify('apps/web/components/ui/number-ticker.tsx', false)).toEqual({ row: 'magic-ui', kind: 'code' });
    expect(classify('apps/web/lib/assess.ts', false)).toEqual({ row: 'claude', kind: 'code' });
    expect(classify('README.md', false)).toEqual({ row: 'claude', kind: 'docs' });
  });

  it('leaves out data, recordings, the lockfile, images and the run transcripts', () => {
    for (const f of ['packages/tariff-data/data/hts/ch61.json', 'fixtures/specimens/specimen-2-form29.fields.json', 'packages/notice-extract/fixtures/abc.json', 'bun.lock', 'packages/duty-engine/data/sources/cbp-user-fee-table.html', 'docs/thumbnail.png', 'docs/kiro-runs/11-honest-reading-code.txt'])
      expect(classify(f, false), f).toBeNull();
  });
});
