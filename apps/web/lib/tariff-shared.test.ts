import { globSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import * as line from '@notice-exorcist/tariff-data/line';
import { repoRoot } from './db';
import * as tariff from './tariff';

// F26 (.kiro/specs/mcp-stitch R1.4, R1.5, R10.1): one copy of the selection logic, in tariff-data, loaded by the web
// app under Node through its driver-free subpath.

describe('the shared selection module under Node', () => {
  it('loads from @notice-exorcist/tariff-data/line', () => {
    for (const fn of ['htsCandidates', 'rulingsFor', 'goodsWords', 'aboutTheGoods'] as const) expect(typeof line[fn]).toBe('function');
  });

  it('lib/tariff.ts re-exports the same functions and keeps openTariff and tariffIndexPath', () => {
    expect(tariff.htsCandidates).toBe(line.htsCandidates);
    expect(tariff.rulingsFor).toBe(line.rulingsFor);
    expect(tariff.goodsWords).toBe(line.goodsWords);
    expect(tariff.aboutTheGoods).toBe(line.aboutTheGoods);
    expect(typeof tariff.openTariff).toBe('function');
    expect(typeof tariff.tariffIndexPath).toBe('function');
  });

  it('nothing in apps/web imports the tariff-data root, bun:sqlite or tariff-mcp', () => {
    const web = join(repoRoot(), 'apps', 'web');
    const files = globSync('**/*.{ts,tsx}', { cwd: web }).filter((f) => !f.includes('node_modules') && !f.startsWith('.next') && !/\.test\.tsx?$/.test(f));
    expect(files).toContain('lib/tariff.ts');
    const bad = files.filter((f) => /from\s+['"](@notice-exorcist\/tariff-data['"]|bun:sqlite|@notice-exorcist\/tariff-mcp)/.test(readFileSync(join(web, f), 'utf8')));
    expect(bad).toEqual([]);
  });
});
