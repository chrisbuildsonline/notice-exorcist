import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// F28 (ritual-sound-polish) task 8: the skip link's text and fill are tokens the séance swaps together, so the focused
// link reads lit and in the séance. Today its text is a literal #fff, which sits on #f3f0ff in the séance.

const css = readFileSync(new URL('./globals.css', import.meta.url), 'utf8');

/** The body of the first rule whose selector is exactly `selector`. */
const rule = (selector: string) => new RegExp(`(?:^|\\n|\\})\\s*${selector.replace(/[.:()[\]]/g, '\\$&')}\\s*\\{([^}]*)\\}`).exec(css)?.[1] ?? '';
const decl = (body: string, prop: string) => new RegExp(`(?:^|[;{\\s])${prop}\\s*:\\s*([^;]+);`).exec(body)?.[1]?.trim();

const theme = /@theme static\s*\{([\s\S]*?)\n\}/.exec(css)?.[1] ?? '';
const seanceBlock = rule(':root:has(.haunt:not([data-exorcised]))');
const seanceTokens = new Map([...css.matchAll(/--seance-([\w-]+)\s*:\s*(#[0-9a-f]{3,6})\s*;/gi)].map((m) => [m[1]!, m[2]!.toLowerCase()]));

const hex6 = (v: string) => (v.length === 4 ? `#${[...v.slice(1)].map((c) => c + c).join('')}` : v.toLowerCase());
const lum = (h: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex6(h).slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
};
const contrast = (a: string, b: string) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
};

/** `var(--color-ink)` -> `ink`, or null for anything else. */
const token = (value: string | undefined) => /^var\(--color-([\w-]+)\)$/.exec(value ?? '')?.[1] ?? null;
const lit = (name: string) => {
  const v = new RegExp(`--color-${name}\\s*:\\s*(#[0-9a-f]{3,6})\\s*;`, 'i').exec(theme)?.[1];
  if (!v) throw new Error(`no --color-${name} in @theme static`);
  return hex6(v);
};
const seance = (name: string) => {
  const swap = new RegExp(`--color-${name}\\s*:\\s*var\\(--seance-([\\w-]+)\\)`).exec(seanceBlock)?.[1];
  if (!swap) throw new Error(`the séance block does not swap --color-${name}`);
  const v = seanceTokens.get(swap);
  if (!v) throw new Error(`no --seance-${swap} value in :root`);
  return hex6(v);
};

const skip = rule('.skip-link');
const bg = token(decl(skip, 'background') ?? decl(skip, 'background-color'));
const fg = token(decl(skip, 'color'));

describe('skip link contrast (R8.1 to R8.3)', () => {
  it('the contrast formula gives 21 for black on white', () => {
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 6);
  });

  it('finds the rule, the theme and the séance block', () => {
    expect(skip).not.toBe('');
    expect(theme).not.toBe('');
    expect(seanceBlock).toMatch(/--color-ink\s*:\s*var\(--seance-ink\)/);
  });

  it('its fill and its text are both color tokens, not literals: background ink, text surface', () => {
    expect(bg).toBe('ink');
    expect(fg).toBe('surface');
  });

  it('the séance swaps both, so they change together', () => {
    expect(() => seance(bg ?? 'none')).not.toThrow();
    expect(() => seance(fg ?? 'none')).not.toThrow();
  });

  it('lit: its text is at least 4.5:1 on its fill', () => {
    expect(contrast(lit(fg ?? 'none'), lit(bg ?? 'none'))).toBeGreaterThanOrEqual(4.5);
  });

  it('in the séance: its text is at least 4.5:1 on its fill', () => {
    expect(contrast(seance(fg ?? 'none'), seance(bg ?? 'none'))).toBeGreaterThanOrEqual(4.5);
  });

  it('the rest of the rule is unchanged: fixed, 44px tall, above everything, hidden until focused', () => {
    expect(decl(skip, 'position')).toBe('fixed');
    expect(decl(skip, 'height')).toBe('44px');
    expect(decl(skip, 'z-index')).toBe('50');
    expect(decl(skip, 'transform')).toBe('translateY(-200%)');
    expect(decl(rule('.skip-link:focus'), 'transform')).toBe('none');
  });

  it('the link is not pinned to ink by .bg-ink, so the séance swap reaches it', () => {
    // `.bg-ink` keeps --color-ink dark for the one pill; the skip link must not take that class or rule.
    expect(css).not.toMatch(/\.skip-link[^{]*\{[^}]*--color-ink\s*:/);
  });
});
