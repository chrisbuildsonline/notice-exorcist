import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { repoRoot } from './db';

// F26 (.kiro/specs/mcp-stitch R6.2, R6.3): the notice page and the draft get their lists from lineTariffs, and `via`
// is shown, never stored.

const web = join(repoRoot(), 'apps', 'web');
const read = (f: string) => readFileSync(join(web, f), 'utf8');

describe('callers of the line lookup', () => {
  it.each(['lib/drafts.ts', 'app/notices/[id]/page.tsx'])('%s uses lineTariffs, never the in-process functions', (f) => {
    const src = read(f);
    expect(src).toContain('lineTariffs(');
    expect(src).not.toMatch(/\b(openTariff|htsCandidates|rulingsFor)\b/);
  });

  it('no draft body, approval or export stores where the lists came from', () => {
    for (const f of ['lib/drafts.ts', 'lib/draft-builder.ts', 'lib/draft.ts', 'lib/approval.ts', 'lib/db.ts']) expect(read(f), f).not.toMatch(/\bvia\b/);
  });
});
