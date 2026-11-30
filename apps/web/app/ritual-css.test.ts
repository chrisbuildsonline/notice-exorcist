import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { GHOST_MS, LINE_MS, PEEL_MS, STAGGER_MS } from '../lib/ritual';

// F22 (.kiro/specs/exorcism-moment): the ritual is CSS, timed from --i and --n, with tokens from DESIGN.md.
const css = readFileSync(new URL('./globals.css', import.meta.url), 'utf8');
const design = readFileSync(new URL('../../../design/DESIGN.md', import.meta.url), 'utf8');
const block = /\/\* ritual \*\/([\s\S]*?)\/\* \/ritual \*\//.exec(css)?.[1] ?? '';

const prop = (name: string) => new RegExp(`--${name}\\s*:\\s*([^;]+);`).exec(block)?.[1]?.trim();
const keyframes = (name: string) => new RegExp(`@keyframes ${name}\\s*\\{([\\s\\S]*?)\\}\\s*\\}`).exec(block)?.[1] ?? '';

describe('the ritual block in globals.css', () => {
  it('exists, marked /* ritual */ … /* /ritual */', () => expect(block.length).toBeGreaterThan(500));

  it('its timings equal the constants the phase timers use', () => {
    expect(prop('stagger')).toBe(`${STAGGER_MS}ms`);
    expect(prop('line')).toBe(`${LINE_MS}ms`);
    expect(prop('peel')).toBe(`${PEEL_MS}ms`);
    expect(prop('ghost')).toBe(`${GHOST_MS}ms`);
  });

  it.each(['ritual-fog-clear', 'ritual-settle', 'ritual-check-draw', 'ritual-stamp', 'ritual-ghost'])('has @keyframes %s', (name) => {
    expect(keyframes(name)).not.toBe('');
  });

  it('only cheap properties move: opacity, transform, filter, stroke-dashoffset, and the burn’s glow', () => {
    for (const name of ['ritual-fog-clear', 'ritual-settle', 'ritual-check-draw', 'ritual-stamp', 'ritual-ghost']) {
      const props = [...keyframes(name).matchAll(/([a-z-]+)\s*:/g)].map((m) => m[1]);
      for (const p of props) expect(['opacity', 'transform', 'filter', 'stroke-dashoffset'], `${name}: ${p}`).toContain(p);
    }
  });

  it('each line waits its turn: delays come from --i and the stagger, the ghost from --n', () => {
    expect(block).toMatch(/calc\(var\(--i\) \* var\(--stagger\)/);
    expect(block).toMatch(/calc\(\(var\(--n\) - 1\) \* var\(--stagger\) \+ var\(--line\)\)/);
  });

  it('plays only in the playing phase; leaving and settled draw the end state without fog', () => {
    expect(block).toMatch(/\.ritual\[data-ritual=playing\] \.ritual-fog\s*\{[^}]*animation:ritual-fog-clear/);
    expect(block).toMatch(/\.ritual\[data-ritual=leaving\] \.ritual-fog,\s*\.ritual\[data-ritual=settled\] \.ritual-fog\s*\{\s*display:none/);
  });

  it('with reduced motion nothing in it moves: the global rule stops every animation and transition', () => {
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\)\s*\{[\s\S]*?\*, \*::before, \*::after \{ animation:none !important; transition-duration:0ms !important; \}/);
  });

  it.each(['seal-wax-hi', 'seal-wax', 'seal-wax-rim', 'seal-ink', 'ghost-paper', 'ghost-fold', 'ghost-ink', 'ritual-fog'])('token --%s matches DESIGN.md', (name) => {
    const value = prop(name);
    expect(value).toBeTruthy();
    const row = design.split('\n').find((l) => l.startsWith(`| \`${name}\``));
    expect(row, `no ${name} row in DESIGN.md`).toBeTruthy();
    expect(row).toContain(`\`${value}\``);
  });
});
