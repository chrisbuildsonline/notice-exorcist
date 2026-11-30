import { existsSync, globSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = join(import.meta.dirname, '..');
const read = (f: string) => readFileSync(join(root, f), 'utf8');
const docs = ['README.md', ...globSync('docs/**/*.md', { cwd: root })];

describe('README and docs/', () => {
  it.each(docs)('%s has no "[fill in" placeholder left', (f) => {
    expect(read(f)).not.toContain('[fill in');
  });
});

describe('README matches the build (F20 R4)', () => {
  const readme = read('README.md');
  const specs = globSync('.kiro/specs/*/tasks.md', { cwd: root }).map((f) => f.split(/[\\/]/).at(-2)!).sort();
  const tasks = specs.map((s) => read(`.kiro/specs/${s}/tasks.md`));
  const count = (re: RegExp) => tasks.reduce((n, t) => n + (t.match(re)?.length ?? 0), 0);
  const NUMBER = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];

  it('states the real number of ticked and open tasks in .kiro/specs/*/tasks.md', () => {
    const ticked = count(/^\s*- \[x\]/gm);
    const open = count(/^\s*- \[ \]/gm);
    expect(ticked).toBeGreaterThan(0);
    expect(readme).toContain(`${ticked} tasks are ticked and ${open} are open`);
    expect(readme).not.toContain('158 tasks are ticked');
  });

  it('names every spec folder, with the real count of features', () => {
    for (const s of specs) expect(readme).toContain(`\`${s}\``);
    expect(readme).toMatch(new RegExp(`\\b${NUMBER[specs.length]} features, each with`, 'i'));
  });

  it('links only images that exist', () => {
    const images = [...readme.matchAll(/\]\(((?:docs|design)\/[^)\s]+\.(?:png|jpe?g))\)/g)].map((m) => m[1]!);
    expect(images.length).toBeGreaterThanOrEqual(6);
    for (const img of images) expect(existsSync(join(root, img)), img).toBe(true);
  });

  it('walks the demo through confirm, the approval checkbox and the PDF export', () => {
    const run = readme.slice(readme.indexOf('### Run it'), readme.indexOf('### Work on it'));
    expect(run).toMatch(/confirm/i);
    expect(run).toContain('I approve this exact draft');
    expect(run).toContain('Export PDF');
    expect(run).toContain('PDF exported');
  });
});

describe('docs/DEVPOST.md', () => {
  const devpost = existsSync(join(root, 'docs/DEVPOST.md')) ? read('docs/DEVPOST.md') : '';
  const results = read('packages/notice-extract/eval/results/RESULTS.md');

  it('is the write-up with every Devpost section', () => {
    for (const h of ['Inspiration', 'What it does', 'How we built it', 'Challenges', 'Accomplishments', 'What we learned', "What's next", 'How we used Kiro'])
      expect(devpost).toContain(`## ${h}`);
  });

  it('quotes the eval figures that RESULTS.md holds, as in-sample', () => {
    expect(results).toContain('96.3% (234 of 243 fields)');
    expect(results).toContain('100% (9 of 9)');
    expect(devpost).toContain('96.3%');
    expect(devpost).toContain('234 of 243');
    expect(devpost).toContain('9 of 9');
    expect(devpost).toMatch(/in-sample/i);
  });

  it('does not repeat the old overclaims', () => {
    // the hooks ask the agent to check; nothing blocks a commit
    expect(devpost).not.toMatch(/block(s|ed)? commits/i);
    // the web app reads the index directly; tariff-mcp is for Kiro
    expect(devpost).not.toMatch(/(product|app) (also )?calls (it|tariff-mcp|the (MCP )?server)/i);
    // the plain-English notes and the drafts are built in code
    expect(devpost).not.toMatch(/model (explains|writes|drafts)/i);
  });
});
