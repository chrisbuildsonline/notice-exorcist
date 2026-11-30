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

  // F18: the surfaces go dark with the canvas, and their status tints, chips, fog and dropzone edge with them.
  it.each([
    ['--color-surface', '--seance-surface'],
    ['--color-accent-50', '--seance-accent-50'],
    ['--color-dropzone-edge', '--seance-dropzone-edge'],
    ...['haunt', 'unverified', 'calm', 'confirm', 'unsupported'].flatMap((s) => [
      [`--color-${s}-fg`, `--seance-${s}-fg`],
      [`--color-${s}-bg`, `--seance-${s}-bg`],
    ]),
  ])('swaps %s for %s inside the surfaces too (F18)', (light, dark) => {
    expect(declarations(ruleBody(SCOPE)).get(light)).toBe(`var(${dark})`);
    expect(designTokens.has(dark)).toBe(true);
  });

  it('no longer keeps the surfaces on the light tokens (F18)', () => {
    expect(seanceCss).not.toMatch(/\.bg-surface/);
    expect(seanceCss).not.toMatch(/\[popover\]/);
  });

  it.each([
    ['.shadow-float', '--seance-shadow-float'],
    ['.shadow-raised', '--seance-shadow-raised'],
    ['.shadow-overlay', '--seance-shadow-overlay'],
  ])('gives every %s surface a violet glow edge (%s)', (cls, token) => {
    const rule = [...seanceCss.matchAll(/([^{}]+)\{([^{}]*)\}/g)].find((m) => m[1]!.includes(SCOPE) && m[1]!.includes(cls));
    expect(rule, cls).toBeDefined();
    // Tailwind's shadow utilities inline their colours, so the séance swaps the utility's own --tw-shadow.
    expect(declarations(rule![2]!).get('--tw-shadow')).toBe(`var(${token})`);
    expect(designTokens.get(token)).toContain('var(--seance-surface-edge)');
  });
});

describe('one focus ring in the séance (DESIGN.md 3.2, F18)', () => {
  it('is the accent, swapped for seance-accent, with no lit exception inside a surface', () => {
    expect(globalsCss).toMatch(/:focus-visible\s*\{\s*outline\s*:\s*2px solid var\(--color-accent\)/);
    expect(globalsCss).not.toMatch(/--ring\b/);
  });
});

describe('ink fills stay ink (DESIGN.md 3.2, F18)', () => {
  it('pins ink on the primary pill, the toast and a ticked box, outside the séance block too', () => {
    const rule = [...globalsCss.replace(SEANCE, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)].find((m) => /\.bg-ink\b/.test(m[1]!) && /input\[type=checkbox\]:checked/.test(m[1]!));
    expect(rule).toBeDefined();
    expect(declarations(rule![2]!).get('--color-ink')).toBe(designTokens.get('--color-ink'));
  });
});

describe('the room lights up on approval (DESIGN.md 3.2, F18)', () => {
  const css = globalsCss.replace(/\/\*[\s\S]*?\*\//g, '');
  const SWAPPED = [...declarations(seanceCss.split('}')[0]!.split('{')[1] ?? '').keys()].filter((n) => n.startsWith('--color-') || n === '--mist-veil' || n === '--canvas-glow');
  const registered = new Map([...css.matchAll(/@property\s+(--[\w-]+)\s*\{([^}]*)\}/g)].map((m) => [m[1]!, m[2]!.replace(/\s+/g, '')]));
  const rootRule = [...css.matchAll(/(?:^|\})\s*:root\s*\{([^{}]*)\}/g)].map((m) => m[1]!).find((b) => /transition/.test(b)) ?? '';

  it('swaps the canvas glow as a colour, so it can fade', () => {
    expect(SWAPPED).toContain('--canvas-glow');
    expect(SWAPPED).toContain('--color-surface');
    expect(SWAPPED.length).toBeGreaterThan(20);
  });

  it('registers every swapped colour, so a transition on the root carries every element', () => {
    for (const name of SWAPPED) {
      expect([name, registered.get(name)?.includes('syntax:"<color>"')]).toEqual([name, true]);
      expect([name, registered.get(name)?.includes('inherits:true')]).toEqual([name, true]);
    }
  });

  it('fades them over calm 900ms ease-out on the root', () => {
    const property = /transition-property\s*:\s*([^;]+)/.exec(rootRule)?.[1]?.split(',').map((s) => s.trim()) ?? [];
    expect([...property].sort()).toEqual([...SWAPPED].sort());
    expect(rootRule).toMatch(/transition-duration\s*:\s*900ms/);
    expect(rootRule).toMatch(/transition-timing-function\s*:\s*var\(--ease-out\)/);
  });

  it('is instant with reduced motion: every transition, the root included, is 0ms there', () => {
    const block = /@media \(prefers-reduced-motion: reduce\)\s*\{([\s\S]*?)\n\}/.exec(css)?.[1] ?? '';
    expect(block).toMatch(/\*, \*::before, \*::after\s*\{[^}]*transition-duration\s*:\s*0ms\s*!important/);
  });
});
