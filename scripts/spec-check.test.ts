import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { missingTests, parseTasks } from './spec-check';

const MD = [
  '- [x] 1. [unit] One.',
  '  - Test first: `apps/web/lib/a.test.ts`. Covers R1.',
  '- [ ] 2. [e2e] Two.',
  '  - Test first: `e2e/b.spec.ts` and `e2e/helpers.ts`.',
  '- [x] 3. Three, bare name.',
  '  - Test: `c.test.ts` checks it.',
  '- [x] 4. [manual] By hand.',
  '  - Test: none.',
].join('\n');

describe('spec-check', () => {
  it('reads each task, its tick and the test files it names', () => {
    expect(parseTasks(MD)).toEqual([
      { n: '1', ticked: true, tests: ['apps/web/lib/a.test.ts'] },
      { n: '2', ticked: false, tests: ['e2e/b.spec.ts'] },
      { n: '3', ticked: true, tests: ['c.test.ts'] },
      { n: '4', ticked: true, tests: [] },
    ]);
  });

  it('names a ticked task whose test is missing, never an open task or one with no test file', () => {
    const missing = missingTests(parseTasks(MD), (f) => f === 'c.test.ts');
    expect(missing.map((t) => t.n)).toEqual(['1']);
  });

  it('runs over the repo specs, read-only, and exits 0', () => {
    const out = execFileSync('bun', [join(import.meta.dirname, 'spec-check.ts')], { encoding: 'utf8' });
    expect(out).toMatch(/^duty-calculator: \d+ ticked, \d+ open$/m);
    expect(out).toMatch(/^spec check: /m);
  });

  it('with --hook, appends one line naming the event to the hook log', () => {
    const log = join(mkdtempSync(join(tmpdir(), 'spec-check-')), 'hooks.log');
    const run = () => execFileSync('bun', [join(import.meta.dirname, 'spec-check.ts'), '--hook', 'stop', 'duty-calculator'], { encoding: 'utf8', env: { ...process.env, SPEC_CHECK_LOG: log } });
    run();
    run();
    const lines = readFileSync(log, 'utf8').trim().split('\n');
    expect(lines).toHaveLength(2);
    expect(lines[0]).toMatch(/^\d{4}-\d\d-\d\dT\S+ stop: spec check: .* \(duty-calculator \d+\/\d+\)$/);
  });
});
