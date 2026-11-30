import { globSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// F26 (.kiro/specs/mcp-stitch): the design entry for the source chip, and the boundaries of the stitch.

const root = join(import.meta.dirname, '..');
const read = (f: string) => readFileSync(join(root, f), 'utf8');
const design = read('design/DESIGN.md');
const section = (from: string, to: string) => design.slice(design.indexOf(from), design.indexOf(to, design.indexOf(from)));

const css = read('apps/web/app/globals.css');
const hex = (name: string) => new RegExp(`--${name}:(#[0-9a-f]{3,6})`, 'i').exec(css)![1]!;
const lum = (h: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(h.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
};
const ratio = (a: string, b: string) => {
  const [hi, lo] = [lum(hex(a)), lum(hex(b))].sort((x, y) => y - x);
  return ((hi! + 0.05) / (lo! + 0.05)).toFixed(1);
};

describe('DESIGN.md: the source chip', () => {
  const components = section('## 4. Components', '## 5. Screens');
  const chip = components.slice(components.indexOf('**Source chip**'));

  it('section 4 describes it with its tokens, in both themes', () => {
    expect(components).toContain('**Source chip**');
    for (const t of ['`accent-50`', '`accent`', '`surface-muted`', '`text-secondary`', '`seance-accent-50`', '`seance-accent`']) expect(chip).toContain(t);
    expect(chip).toMatch(/never shown when the index is not built/i);
    expect(chip).toMatch(/`tariff-mcp` only when the server answered/);
    expect(chip).toMatch(/citation chips/);
  });

  it('quotes the contrast the tokens give', () => {
    expect(chip).toContain(`(${ratio('color-accent', 'color-accent-50')}:1)`);
    expect(chip).toContain(`(${ratio('color-text-secondary', 'color-surface-muted')}:1)`);
    expect(chip).toContain(`(${ratio('seance-accent', 'seance-accent-50')}:1)`);
  });

  it('section 6 lists a chip that says tariff-mcp after a fallback as not done', () => {
    expect(section('## 6. Not done if', '**Refs that influenced')).toMatch(/source chip says `tariff-mcp` after a fallback/);
  });
});

describe('boundaries of the stitch', () => {
  const web = globSync('apps/web/**/*.{ts,tsx}', { cwd: root }).filter((f) => !/node_modules|\.next\/|\.test\.tsx?$/.test(f));

  it('the web app calls no tariff-mcp tool but line_candidates, and never loads bun:sqlite', () => {
    expect(web).toContain('apps/web/lib/tariff-mcp.ts');
    // code only: comments may say why bun:sqlite is out of reach
    const code = (f: string) => read(f).replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
    expect(web.filter((f) => /calculate_duty|lookup_tariff|search_rulings|explain_rate|bun:sqlite/.test(code(f)))).toEqual([]);
  });

  it('the tool holds no SQL and no web import; the shared module does no money math', () => {
    const tool = read('packages/tariff-mcp/src/tools/line-candidates.ts');
    expect(tool).not.toMatch(/\bSELECT\b|apps\/web/);
    expect(read('packages/tariff-data/src/query/line.ts')).not.toMatch(/decimal\.js|\bNumber\(|parseFloat/);
  });
});
