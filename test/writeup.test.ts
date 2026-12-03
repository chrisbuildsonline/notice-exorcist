import { existsSync, globSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = join(import.meta.dirname, '..');
const read = (f: string) => readFileSync(join(root, f), 'utf8');
const docs = ['README.md', ...globSync('docs/**/*.md', { cwd: root })];

describe('README and docs/', () => {
  it.each(docs)('%s has no "[fill" placeholder left, and no TBD or TODO', (f) => {
    expect(read(f)).not.toMatch(/\[fill|\bTBD\b|\bTODO\b/i);
  });

  it.each(docs)('%s claims no startup (F24: there is no company behind it, so no Best Startup)', (f) => {
    // the kiro-cli flag in docs/kiro-runs/README.md is a command, not a claim
    expect(read(f).replaceAll('--require-mcp-startup', '')).not.toMatch(/best startup|startup|real business|customer discovery/i);
  });
});

describe('README matches the build (F20 R4)', () => {
  const readme = read('README.md');
  const specs = globSync('.kiro/specs/*/tasks.md', { cwd: root }).map((f) => f.split(/[\\/]/).at(-2)!).sort();
  const tasks = specs.map((s) => read(`.kiro/specs/${s}/tasks.md`));
  const count = (re: RegExp) => tasks.reduce((n, t) => n + (t.match(re)?.length ?? 0), 0);
  const NUMBER = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty', 'twenty-one', 'twenty-two', 'twenty-three'];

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
    expect(run).toContain('Approved and exported');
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
    expect(results).toContain('94.6% (334 of 353 fields)');
    expect(results).toContain('47.4% (9 of 19)');
    expect(devpost).toContain('94.6%');
    expect(devpost).toContain('334 of 353');
    expect(devpost).toContain('9 of the 19');
    expect(devpost).toMatch(/in-sample/i);
  });

  it('names its category, Frankenstein, and every spec Kiro wrote (F24)', () => {
    expect(devpost).toMatch(/Category: Frankenstein/);
    const specs = globSync('.kiro/specs/*/tasks.md', { cwd: root }).map((f) => f.split(/[\\/]/).at(-2)!);
    for (const s of specs) expect(devpost).toContain(`\`${s}\``);
  });

  it('quotes the test counts of the current full run, not an old one (F24)', () => {
    expect(devpost).not.toContain('801 Vitest tests');
    expect(devpost).not.toContain('999 Vitest tests');
    expect(devpost).not.toContain('105 Playwright');
  });

  it('does not repeat the old overclaims', () => {
    // the hooks ask the agent to check; nothing blocks a commit
    expect(devpost).not.toMatch(/block(s|ed)? commits/i);
    // F26: the web app calls tariff-mcp now; the old line that it never does must not come back
    expect(devpost).not.toMatch(/does not call it|reads the same index directly/);
    // the plain-English notes and the drafts are built in code
    expect(devpost).not.toMatch(/model (explains|writes|drafts)/i);
  });
});

describe('README and DEVPOST say what the stitch does (F26, .kiro/specs/mcp-stitch R8)', () => {
  const files = { 'README.md': read('README.md'), 'docs/DEVPOST.md': existsSync(join(root, 'docs/DEVPOST.md')) ? read('docs/DEVPOST.md') : '' };

  it.each(Object.keys(files))('%s: the web app calls tariff-mcp over MCP, falls back in-process, and shows which one ran', (f) => {
    const text = files[f as keyof typeof files];
    for (const phrase of ['calls tariff-mcp over MCP', 'falls back to reading the index in-process', 'shows which one ran', 'five tools', 'line_candidates']) expect(text).toContain(phrase);
    expect(text).toMatch(/Duty and fee figures never go through MCP: they come only from `duty-engine`/);
  });

  it.each(Object.keys(files))('%s: no old claim, no link from the web app to calculate_duty, no speed or need claim', (f) => {
    const text = files[f as keyof typeof files];
    expect(text).not.toMatch(/does not call it|reads the same index directly/);
    for (const sentence of text.split(/(?<=\.)\s/)) if (/web app/.test(sentence)) expect(sentence).not.toContain('calculate_duty');
    expect(text).not.toMatch(/MCP (path )?is (faster|required)|faster over MCP/i);
  });
});
