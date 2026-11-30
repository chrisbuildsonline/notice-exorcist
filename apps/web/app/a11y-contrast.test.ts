import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// WCAG 2.x contrast of the design/DESIGN.md 2.1 pairs, from the token values in globals.css.
// The documented ratios are read from DESIGN.md, so a wrong ratio is fixed in the doc, not here.
const designMd = readFileSync(new URL('../../../design/DESIGN.md', import.meta.url), 'utf8');
const globalsCss = readFileSync(new URL('./globals.css', import.meta.url), 'utf8');

const tokens = new Map<string, string>();
for (const m of globalsCss.matchAll(/--color-([\w-]+)\s*:\s*(#[0-9a-f]{3,6})\s*;/gi)) tokens.set(m[1]!, m[2]!.toLowerCase());

function hex(name: string): string {
  const v = tokens.get(name);
  if (!v) throw new Error(`no --color-${name} in globals.css`);
  return v.length === 4 ? `#${[...v.slice(1)].map((c) => c + c).join('')}` : v;
}

function luminance(colour: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(colour.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

function contrast(fg: string, bg: string): number {
  const [hi, lo] = [luminance(hex(fg)), luminance(hex(bg))].sort((a, b) => b - a);
  return (hi! + 0.05) / (lo! + 0.05);
}

// Rows of the 2.1 tables, keyed by the token name in backticks in the first column.
function row(token: string): string[] {
  const line = designMd.split('\n').find((l) => l.startsWith(`| \`${token}\``) || l.startsWith(`| **\`${token}\`**`));
  if (!line) throw new Error(`no ${token} row in DESIGN.md 2.1`);
  return line.split('|').map((c) => c.trim());
}

function documented(cell: string, pattern: RegExp): number {
  const m = cell.match(pattern);
  if (!m) throw new Error(`no ratio matching ${pattern} in "${cell}"`);
  return Number(m[1]);
}

const contrastCol = (token: string) => row(token)[4]!;
const statusCol = (status: string, col: 'edge' | 'fgOnBg') => row(status)[col === 'edge' ? 5 : 7]!;

type Pair = { name: string; fg: string; bg: string; doc: number; min: number };

const text: Pair[] = [
  { name: 'ink on surface', fg: 'ink', bg: 'surface', doc: documented(contrastCol('ink'), /([\d.]+) on white/), min: 4.5 },
  { name: 'text-secondary on surface', fg: 'text-secondary', bg: 'surface', doc: documented(contrastCol('text-secondary'), /([\d.]+) white/), min: 4.5 },
  { name: 'text-secondary on canvas', fg: 'text-secondary', bg: 'canvas', doc: documented(contrastCol('text-secondary'), /([\d.]+) canvas/), min: 4.5 },
  { name: 'text-muted on surface', fg: 'text-muted', bg: 'surface', doc: documented(contrastCol('text-muted'), /([\d.]+) white/), min: 4.5 },
  { name: 'text-muted on canvas', fg: 'text-muted', bg: 'canvas', doc: documented(contrastCol('text-muted'), /([\d.]+) canvas/), min: 4.5 },
  { name: 'accent on surface', fg: 'accent', bg: 'surface', doc: documented(contrastCol('accent'), /([\d.]+) white/), min: 4.5 },
  { name: 'accent on canvas', fg: 'accent', bg: 'canvas', doc: documented(contrastCol('accent'), /([\d.]+) canvas/), min: 4.5 },
  { name: 'surface on accent', fg: 'surface', bg: 'accent', doc: documented(contrastCol('accent'), /white on accent ([\d.]+)/), min: 4.5 },
];

const statuses = ['haunt', 'unverified', 'calm', 'confirm', 'unsupported'] as const;
const statusFg: Pair[] = statuses.map((s) => ({ name: `${s}-fg on ${s}-bg`, fg: `${s}-fg`, bg: `${s}-bg`, doc: documented(statusCol(s, 'fgOnBg'), /^([\d.]+)$/), min: 4.5 }));
const edges: Pair[] = statuses.map((s) => ({ name: `${s}-edge on surface`, fg: `${s}-edge`, bg: 'surface', doc: documented(statusCol(s, 'edge'), /\(([\d.]+)\)/), min: 3 }));
// The focus ring is the accent outline (DESIGN.md 2.4), a non-text contrast of at least 3:1.
const focusRing: Pair[] = [
  { name: 'focus ring on canvas', fg: 'accent', bg: 'canvas', doc: documented(contrastCol('accent'), /([\d.]+) canvas/), min: 3 },
  { name: 'focus ring on surface', fg: 'accent', bg: 'surface', doc: documented(contrastCol('accent'), /([\d.]+) white/), min: 3 },
];

// The séance (DESIGN.md 3.2): text on the dark canvas, and on the fogged canvas (the violet glow and both mist layers
// at full strength over it), which is the worst case behind canvas text.
type Rgb = [number, number, number];
const seance = new Map<string, string>();
for (const m of globalsCss.matchAll(/--seance-([\w-]+)\s*:\s*(#[0-9a-f]{6}|rgba\([^)]*\))\s*;/gi)) seance.set(m[1]!, m[2]!.toLowerCase());
const seanceValue = (name: string) => {
  const v = seance.get(name);
  if (!v) throw new Error(`no --seance-${name} in globals.css`);
  return v;
};
const rgbOf = (hexValue: string): Rgb => [1, 3, 5].map((i) => parseInt(hexValue.slice(i, i + 2), 16)) as Rgb;
const rgba = (name: string): [Rgb, number] => {
  const [r, g, b, a] = seanceValue(name).replace(/rgba\(|\)/g, '').split(',').map(Number);
  return [[r!, g!, b!], a!];
};
const over = ([fg, a]: [Rgb, number], bg: Rgb): Rgb => fg.map((c, i) => a * c + (1 - a) * bg[i]!) as Rgb;
const lumRgb = (rgb: Rgb) => {
  const [r, g, b] = rgb.map((v) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
};
const ratio = (a: Rgb, b: Rgb) => {
  const [hi, lo] = [lumRgb(a), lumRgb(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
};
const seanceCanvas = () => rgbOf(seanceValue('canvas'));
const fogged = () => over(rgba('mist'), over(rgba('mist'), over(rgba('glow'), seanceCanvas())));
const seanceCol = (token: string) => row(`seance-${token}`)[4]!;

describe('contrast of the séance pairs (DESIGN.md 2.1, 3.2)', () => {
  it('the séance canvas is dark, cool and not black', () => {
    const [r, g, b] = seanceCanvas();
    expect(seanceValue('canvas')).not.toBe('#000000');
    expect(lumRgb(seanceCanvas())).toBeLessThan(0.01);
    expect(b).toBeGreaterThan(r);
    expect(b).toBeGreaterThan(g);
  });

  it('the fogged canvas is lighter than the canvas, so it is the worst case for light text', () => {
    expect(lumRgb(fogged())).toBeGreaterThan(lumRgb(seanceCanvas()));
  });

  it.each(['ink', 'text-secondary', 'text-muted', 'accent'])('seance-%s is as documented and at least 4.5 on the canvas and the fogged canvas', (t) => {
    const fg = rgbOf(seanceValue(t));
    const onCanvas = ratio(fg, seanceCanvas());
    const onFog = ratio(fg, fogged());
    expect(Math.round(onCanvas * 10) / 10).toBe(documented(seanceCol(t), /([\d.]+) canvas/));
    expect(Math.round(onFog * 10) / 10).toBe(documented(seanceCol(t), /([\d.]+) fogged/));
    expect(onFog).toBeGreaterThanOrEqual(4.5);
  });

  it('a provenance chip on the canvas keeps its text-secondary at the documented ratio', () => {
    const r = ratio(rgbOf(seanceValue('text-secondary')), rgbOf(seanceValue('surface-muted')));
    expect(Math.round(r * 10) / 10).toBe(documented(seanceCol('surface-muted'), /text-secondary ([\d.]+) on it/));
    expect(r).toBeGreaterThanOrEqual(4.5);
  });

  it('the séance focus ring is at least 3:1 on the canvas and the fogged canvas', () => {
    expect(ratio(rgbOf(seanceValue('accent')), seanceCanvas())).toBeGreaterThanOrEqual(3);
    expect(ratio(rgbOf(seanceValue('accent')), fogged())).toBeGreaterThanOrEqual(3);
  });

  it('the ink pill keeps white text on its own fill in the séance', () => {
    expect(contrast('surface', 'ink')).toBeGreaterThanOrEqual(4.5);
  });
});

// F18: the surfaces go dark in the séance. The worst case behind text on the paper is the fogged surface: both fog
// gradients (seance-fog) where they meet, over seance-surface.
describe('contrast on séance ink surfaces (DESIGN.md 2.1, 3.2, F18)', () => {
  const surface = () => rgbOf(seanceValue('surface'));
  const foggedSurface = () => over(rgba('fog'), over(rgba('fog'), surface()));
  const statusRow = (s: string) => row(`seance-${s}`);

  it('a surface is lifted off the canvas, still dark, and violet rather than grey', () => {
    const [r, g, b] = surface();
    expect(lumRgb(surface())).toBeGreaterThan(lumRgb(seanceCanvas()));
    expect(lumRgb(surface())).toBeLessThan(0.02);
    expect(b).toBeGreaterThan(r);
    expect(b).toBeGreaterThan(g);
  });

  it.each(['ink', 'text-secondary', 'text-muted', 'accent'])('seance-%s is as documented and at least 4.5 on a surface and the fogged surface', (t) => {
    const fg = rgbOf(seanceValue(t));
    const onSurface = ratio(fg, surface());
    const onFog = ratio(fg, foggedSurface());
    expect(Math.round(onSurface * 10) / 10).toBe(documented(seanceCol(t), /([\d.]+) surface/));
    expect(Math.round(onFog * 10) / 10).toBe(documented(seanceCol(t), /([\d.]+) fogged surface/));
    expect(onFog).toBeGreaterThanOrEqual(4.5);
  });

  it('a citation chip keeps seance-accent at the documented ratio on seance-accent-50', () => {
    const r = ratio(rgbOf(seanceValue('accent')), rgbOf(seanceValue('accent-50')));
    expect(Math.round(r * 10) / 10).toBe(documented(seanceCol('accent-50'), /seance-accent ([\d.]+) on it/));
    expect(r).toBeGreaterThanOrEqual(4.5);
  });

  it('the séance focus ring is at least 3:1 on a surface and the fogged surface', () => {
    expect(ratio(rgbOf(seanceValue('accent')), surface())).toBeGreaterThanOrEqual(3);
    expect(ratio(rgbOf(seanceValue('accent')), foggedSurface())).toBeGreaterThanOrEqual(3);
  });

  it.each(statuses)('seance-%s: its word on its tint, seance-ink on the tint and its edge on a surface are as documented', (s) => {
    const fg = rgbOf(seanceValue(`${s}-fg`));
    const bg = rgbOf(seanceValue(`${s}-bg`));
    const edge = rgbOf(hex(`${s}-edge`));
    const cells = statusRow(s);
    const pairs: [number, string, number][] = [
      [ratio(fg, bg), cells[4]!, 4.5],
      [ratio(rgbOf(seanceValue('ink')), bg), cells[5]!, 4.5],
      [ratio(edge, surface()), cells[6]!, 3],
    ];
    for (const [r, cell, min] of pairs) {
      expect(Math.round(r * 10) / 10).toBe(documented(cell, /^([\d.]+)$/));
      expect(r).toBeGreaterThanOrEqual(min);
    }
    // the edge still reads on its own tint, where the 3px bar is drawn
    expect(ratio(edge, bg)).toBeGreaterThanOrEqual(3);
    // the muted meta line (HTS code, rate) stays readable inside a tinted row
    expect(ratio(rgbOf(seanceValue('text-muted')), bg)).toBeGreaterThanOrEqual(4.5);
  });
});

describe('contrast of the DESIGN.md pairs', () => {
  it('computes the WCAG ratio of black on white as 21', () => {
    tokens.set('test-black', '#000000');
    tokens.set('test-white', '#ffffff');
    expect(contrast('test-black', 'test-white')).toBeCloseTo(21, 5);
  });

  it.each([...text, ...statusFg, ...edges, ...focusRing])('$name is $doc as documented and at least $min', ({ fg, bg, doc, min }) => {
    const ratio = contrast(fg, bg);
    expect(Math.round(ratio * 10) / 10).toBe(doc);
    expect(ratio).toBeGreaterThanOrEqual(min);
  });

  it.each(statuses)('ink on %s-bg is at least 15 as documented', (s) => {
    const floor = documented(designMd, /every tinted row keeps `ink` text \(≥(\d+):1 on any status bg\)/);
    expect(floor).toBe(15);
    expect(contrast('ink', `${s}-bg`)).toBeGreaterThanOrEqual(floor);
  });
});

// F22, DESIGN.md 3.3: the wax seal and the paper ghost are the same in the séance and lit, so they are checked once.
describe('the exorcism moment (DESIGN.md 3.3)', () => {
  const ritualValue = (name: string) => {
    const v = new RegExp(`--${name}:\\s*(#[0-9a-f]{6})\\s*;`, 'i').exec(globalsCss)?.[1];
    if (!v) throw new Error(`no --${name} in globals.css`);
    return v.toLowerCase();
  };
  const cell = (token: string) => row(token)[4]!;
  const rgba = (name: string) => {
    const m = new RegExp(`--${name}:\\s*rgba\\((\\d+),(\\d+),(\\d+),([\\d.]+)\\)`).exec(globalsCss);
    if (!m) throw new Error(`no --${name} rgba in globals.css`);
    return { rgb: [Number(m[1]), Number(m[2]), Number(m[3])] as Rgb, a: Number(m[4]) };
  };
  const over = (top: { rgb: Rgb; a: number }, base: Rgb): Rgb => base.map((c, i) => Math.round(top.a * top.rgb[i]! + (1 - top.a) * c)) as Rgb;

  it.each([
    ['seal-wax-hi', /seal-ink ([\d.]+)/],
    ['seal-wax', /seal-ink ([\d.]+)/],
    ['seal-wax-rim', /seal-ink ([\d.]+)/],
  ] as const)('seal-ink on %s is as documented and at least 4.5', (stop, re) => {
    const r = ratio(rgbOf(ritualValue('seal-ink')), rgbOf(ritualValue(stop)));
    expect(Math.round(r * 10) / 10).toBe(documented(cell(stop), re));
    expect(r).toBeGreaterThanOrEqual(4.5);
  });

  it('ghost-ink on the ghost paper and its fold is as documented', () => {
    const ink = rgbOf(ritualValue('ghost-ink'));
    expect(Math.round(ratio(ink, rgbOf(ritualValue('ghost-paper'))) * 10) / 10).toBe(documented(cell('ghost-paper'), /ghost-ink ([\d.]+)/));
    expect(Math.round(ratio(ink, rgbOf(ritualValue('ghost-fold'))) * 10) / 10).toBe(documented(cell('ghost-fold'), /ghost-ink ([\d.]+)/));
  });

  it('line text stays readable on the fog wisps at full strength, on a séance surface and on a burning row', () => {
    const fog = rgba('ritual-fog');
    const doc = cell('ritual-fog');
    const onSurface = over(fog, rgbOf(seanceValue('surface')));
    const onHaunt = over(fog, rgbOf(seanceValue('haunt-bg')));
    const [inkS, secS, inkH, secH] = [...doc.matchAll(/(\d+(?:\.\d+)?)/g)].map((m) => Number(m[1])).filter((n) => n > 1 && n < 30).slice(-4);
    expect(Math.round(ratio(rgbOf(seanceValue('ink')), onSurface) * 10) / 10).toBe(inkS);
    expect(Math.round(ratio(rgbOf(seanceValue('text-secondary')), onSurface) * 10) / 10).toBe(secS);
    expect(Math.round(ratio(rgbOf(seanceValue('ink')), onHaunt) * 10) / 10).toBe(inkH);
    expect(Math.round(ratio(rgbOf(seanceValue('text-secondary')), onHaunt) * 10) / 10).toBe(secH);
    for (const r of [inkS, secS, inkH, secH]) expect(r).toBeGreaterThanOrEqual(4.5);
  });
});

describe('the source chip (F26, DESIGN.md 4 Source chip)', () => {
  it('via tariff-mcp: accent on accent-50 is at least 4.5:1, lit and in the séance', () => {
    expect(contrast('accent', 'accent-50')).toBeGreaterThanOrEqual(4.5);
    expect(ratio(rgbOf(seanceValue('accent')), rgbOf(seanceValue('accent-50')))).toBeGreaterThanOrEqual(4.5);
  });

  it('in-process: text-secondary on surface-muted is at least 4.5:1, lit and in the séance', () => {
    expect(contrast('text-secondary', 'surface-muted')).toBeGreaterThanOrEqual(4.5);
    expect(ratio(rgbOf(seanceValue('text-secondary')), rgbOf(seanceValue('surface-muted')))).toBeGreaterThanOrEqual(4.5);
  });
});
