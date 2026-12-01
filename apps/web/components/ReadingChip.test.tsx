import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { Reading } from '../lib/reading';
import { ReadingChip } from './ReadingChip';

// F27 (honest-reading) task 6: the chip that says where a reading came from. A label, not a status and not a control.

const READINGS: Reading[] = [
  { kind: 'recorded', label: 'Recorded reading (demo)', detail: 'A saved reply from qwen2.5vl:7b, replayed for this exact file. No model ran just now.' },
  { kind: 'live', label: 'Read live by a local model', detail: 'qwen2.5vl:7b read this file on this machine.' },
  { kind: 'live', label: 'Read live by a cloud model', detail: 'anthropic.claude-test-v1:0 on Amazon Bedrock read this file.' },
  { kind: 'manual', label: 'Typed in by you', detail: 'No model read this notice. Every value is as you typed it.' },
];

const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
/** The chip's outer element: the first tag of the markup. */
const root = (html: string) => /^<([a-z]+)([^>]*)>/.exec(html)!;
const classes = (html: string) => [...html.matchAll(/class="([^"]*)"/g)].flatMap((m) => m[1]!.split(/\s+/)).filter(Boolean);
/** The markup with every sr-only element removed: what a sighted user sees. */
const visible = (html: string) => text(html.replace(/<(\w+)[^>]*class="[^"]*\bsr-only\b[^"]*"[^>]*>[\s\S]*?<\/\1>/g, ''));

describe.each(READINGS)('ReadingChip: $label', (reading) => {
  const html = renderToStaticMarkup(<ReadingChip reading={reading} />);

  it('shows the label, and data-reading is the kind', () => {
    const [, , attrs] = root(html);
    expect(attrs).toContain('data-testid="reading-chip"');
    expect(attrs).toContain(`data-reading="${reading.kind}"`);
    expect(visible(html)).toBe(reading.label);
  });

  it('carries the detail as text a screen reader reads with the label', () => {
    expect(text(html)).toContain(reading.label);
    expect(text(html)).toContain(reading.detail);
    // the label comes first, then the detail
    expect(text(html).indexOf(reading.label)).toBeLessThan(text(html).indexOf(reading.detail));
    // nothing in the chip is hidden from the accessibility tree
    expect(html).not.toMatch(/aria-hidden="true"|\shidden(=|\s|>)/);
  });

  it('is a label, not a control: no focus, no control role, no hover state', () => {
    const [, tag, attrs] = root(html);
    expect(['span', 'p', 'div']).toContain(tag);
    expect(html).not.toMatch(/<(a|button|input|select|textarea|summary)\b/);
    expect(html).not.toMatch(/tabindex/i);
    expect(attrs).not.toMatch(/\brole="(button|link|checkbox|switch|tab|menuitem|option)"/);
    expect(classes(html).filter((c) => /(^|:)hover:|(^|:)focus/.test(c))).toEqual([]);
  });

  it('has no status glyph and no figure sign', () => {
    for (const glyph of ['✓', '!', '⊘', '◐', '?', '$', '%']) expect(text(html), glyph).not.toContain(glyph);
  });

  it('uses the provenance-chip tokens: an opaque muted fill and secondary text, not a status pill', () => {
    const cls = classes(html);
    expect(cls).toContain('bg-surface-muted');
    expect(cls).toContain('text-text-secondary');
    // opaque: no alpha on the fill, so fog and mist cannot lower the contrast
    expect(cls.filter((c) => /^bg-.*\/\d+$/.test(c) || /^(bg-)?opacity-/.test(c))).toEqual([]);
    // no status token, no accent, and not the round status pill shape
    expect(cls.filter((c) => /haunt|unverified|calm|confirm|unsupported|draft|accent/.test(c))).toEqual([]);
    expect(cls).not.toContain('rounded-full');
  });
});
