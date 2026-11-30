import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const designMd = readFileSync(new URL('../../../design/DESIGN.md', import.meta.url), 'utf8');
const globalsCss = readFileSync(new URL('./globals.css', import.meta.url), 'utf8');

function declarations(css: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const m of css.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) {
    out.set(m[1]!, m[2]!.replace(/\s+/g, '').toLowerCase());
  }
  return out;
}

const dropIn = designMd.split('### 2.4')[1]?.split('```css')[1]?.split('```')[0] ?? '';
const designTokens = declarations(dropIn);
// The séance (DESIGN.md 3.2) swaps tokens on the haunted canvas; it sits between these two markers.
const SEANCE = /\/\* séance \*\/([\s\S]*?)\/\* \/séance \*\//;
const seanceCss = (SEANCE.exec(globalsCss)?.[1] ?? '').replace(/\/\*[\s\S]*?\*\//g, '');
const appTokens = declarations(globalsCss.replace(SEANCE, ''));

describe('design tokens', () => {
  it('reads the drop-in token block from DESIGN.md', () => {
    expect(designTokens.size).toBeGreaterThan(30);
  });

  it('uses the DESIGN.md canvas colour', () => {
    expect(appTokens.get('--color-canvas')).toBe('#eef0f4');
  });

  it.each(['haunt', 'unverified', 'calm', 'confirm', 'unsupported'])('carries every %s status token', (status) => {
    const names = [...designTokens.keys()].filter((n) => n.startsWith(`--color-${status}-`) || n === `--glow-${status}`);
    expect(names.length).toBeGreaterThanOrEqual(3);
    for (const name of names) expect([name, appTokens.get(name)]).toEqual([name, designTokens.get(name)]);
  });

  it('matches every token in DESIGN.md 2.4', () => {
    for (const [name, value] of designTokens) expect([name, appTokens.get(name)]).toEqual([name, value]);
  });
});

describe('the séance (DESIGN.md 3.2)', () => {
  /** The body of the first rule in the séance block whose selector is exactly `selector`. */
  const ruleBody = (selector: string) => {
    for (const m of seanceCss.matchAll(/([^{}]+)\{([^{}]*)\}/g)) if (m[1]!.replace(/\s+/g, ' ').trim() === selector) return m[2]!;
    return '';
  };
  const SCOPE = ':root:has(.haunt:not([data-exorcised]))';

  it('is switched on by the drawn, unexorcised page mist, in CSS only', () => {
    expect(seanceCss).toContain(SCOPE);
  });

  it.each([
    ['--color-canvas', '--seance-canvas'],
    ['--color-ink', '--seance-ink'],
    ['--color-text-secondary', '--seance-text-secondary'],
    ['--color-text-muted', '--seance-text-muted'],
    ['--color-accent', '--seance-accent'],
    ['--color-accent-700', '--seance-accent-hover'],
    ['--color-surface-muted', '--seance-surface-muted'],
    ['--color-line', '--seance-line'],
    ['--color-disabled-bg', '--seance-disabled-bg'],
    ['--color-disabled-fg', '--seance-disabled-fg'],
    ['--mist-veil', '--seance-mist'],
    ['--aura-haunt', '--seance-aura-haunt'],
    ['--glow-haunt', '--seance-glow-haunt'],
  ])('swaps %s for %s on the canvas', (light, dark) => {
    expect(declarations(ruleBody(SCOPE)).get(light)).toBe(`var(${dark})`);
    expect(designTokens.has(dark)).toBe(true);
  });

  it('keeps every surface and ink fill on the light tokens', () => {
    const body = declarations(ruleBody(`${SCOPE} :is(.bg-surface, .bg-ink, [popover])`));
    for (const t of ['--color-ink', '--color-text-secondary', '--color-text-muted', '--color-accent', '--color-accent-700', '--color-surface-muted', '--color-line', '--color-disabled-bg', '--color-disabled-fg'])
      expect([t, body.get(t)]).toEqual([t, designTokens.get(t)]);
  });

  it('gives a surface ink text in the base layer only, so a text utility (white on the ink pill) still wins', () => {
    // An unlayered `color` here beat `text-white` and blanked the primary pill's label.
    expect(ruleBody(`${SCOPE} :is(.bg-surface, .bg-ink, [popover])`)).not.toMatch(/(^|;)\s*color\s*:/);
    const base = /@layer base\s*\{([\s\S]*?\})\s*\}/.exec(seanceCss)?.[1] ?? '';
    expect(base).toMatch(/:is\(\.bg-surface, \[popover\]\)\s*\{\s*color\s*:\s*var\(--color-ink\)/);
    expect(base).not.toContain('.bg-ink');
  });
});
