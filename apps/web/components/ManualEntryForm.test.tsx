import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { ManualEntryForm } from './ManualEntryForm';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {} }) }));

// F27 (honest-reading) task 7: the first render of the manual entry form. The repo has no DOM test environment (no
// jsdom, no Testing Library), so this file checks the markup the way the other component tests do. Typing, focus,
// adding and removing lines, posting and the server answers run in a real browser in e2e/honest-reading.spec.ts.

const html = renderToStaticMarkup(<ManualEntryForm noticeId="n1" />);

const text = (s: string) => s.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const attr = (tag: string, name: string) => new RegExp(`\\s${name}="([^"]*)"`, 'i').exec(tag)?.[1];
const classesOf = (tag: string) => (attr(tag, 'class') ?? '').split(/\s+/).filter(Boolean);

const inputs = [...html.matchAll(/<input\b[^>]*>/g)].map((m) => m[0]);
const radios = inputs.filter((t) => attr(t, 'type') === 'radio');
const fields = inputs.filter((t) => !['radio', 'hidden', 'checkbox'].includes(attr(t, 'type') ?? 'text'));
const labels = [...html.matchAll(/<label\b([^>]*)>([\s\S]*?)<\/label>/g)].map((m) => ({ attrs: m[1]!, inner: m[2]!, text: text(m[2]!) }));
/** The label of a control: a label for its id, or a label that wraps it. */
const labelOf = (tag: string) => labels.find((l) => (attr(tag, 'id') && attr(l.attrs, 'for') === attr(tag, 'id')) || l.inner.includes(tag));
const legends = [...html.matchAll(/<legend\b[^>]*>([\s\S]*?)<\/legend>/g)].map((m) => text(m[1]!));
const buttons = [...html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)].map((m) => ({ tag: `<button${m[1]}>`, text: text(m[2]!) }));
const button = (name: string) => buttons.find((b) => b.text === name);
/** The fieldset whose legend is `legend`, as markup. */
const fieldset = (legend: string) =>
  [...html.matchAll(/<fieldset\b[\s\S]*?<\/fieldset>/g)].map((m) => m[0]).find((f) => new RegExp(`<legend\\b[^>]*>\\s*${legend}\\s*<`).test(f));

/** Tall enough for a 44px target: h-11 (44px) or more, by class. */
const tall = (tag: string) => classesOf(tag).some((c) => /^(min-)?h-(1[1-9]|[2-9]\d)$/.test(c) || /^(min-)?h-\[(4[4-9]|[5-9]\d|\d{3,})px\]$/.test(c));

describe('ManualEntryForm: the notice kind (R6.4, R6.10)', () => {
  it('asks for the kind with two radios in a fieldset with a legend, none chosen', () => {
    const kind = fieldset('Notice kind');
    expect(kind).toBeDefined();
    const inKind = [...kind!.matchAll(/<input\b[^>]*>/g)].map((m) => m[0]);
    expect(inKind).toHaveLength(2);
    expect(inKind.every((t) => attr(t, 'type') === 'radio')).toBe(true);
    expect(radios).toHaveLength(2);
    expect(new Set(radios.map((r) => attr(r, 'name'))).size).toBe(1);
    expect(radios.map((r) => labelOf(r)?.text)).toEqual(['CBP Form 29, Notice of Action', 'Courier duty invoice']);
    for (const r of radios) expect(r).not.toMatch(/\schecked(=|\s|>|\/)/);
  });
});

describe('ManualEntryForm: the fields (R6.4, R6.10)', () => {
  it('every field has a visible label tied to it', () => {
    expect(fields.length).toBeGreaterThanOrEqual(8);
    for (const f of fields) {
      const l = labelOf(f);
      expect(l, f).toBeDefined();
      expect(l!.text.length, f).toBeGreaterThan(0);
      expect(classesOf(`<label${l!.attrs}>`), l!.text).not.toContain('sr-only');
    }
  });

  it('has the entry number, the five line fields and the two fees, each named once', () => {
    const names = fields.map((f) => labelOf(f)!.text);
    for (const re of [/entry number/i, /description/i, /hts/i, /value/i, /rate/i, /duty amount/i, /mpf/i, /hmf/i]) {
      expect(names.filter((n) => re.test(n)), String(re)).toHaveLength(1);
    }
  });

  it('starts with one line, a fieldset with legend Line 1, and no Remove line button', () => {
    expect(legends.filter((l) => /^Line \d+$/.test(l))).toEqual(['Line 1']);
    const line1 = fieldset('Line 1')!;
    expect([...line1.matchAll(/<input\b[^>]*>/g)]).toHaveLength(5);
    expect(buttons.filter((b) => /^Remove line/.test(b.text))).toEqual([]);
  });

  it('amount fields ask for a number on phones and are not autocompleted', () => {
    const money = fields.filter((f) => /value|duty amount|mpf|hmf/i.test(labelOf(f)!.text));
    expect(money).toHaveLength(4);
    for (const f of money) {
      expect(f).toMatch(/inputMode="decimal"/i);
      expect(f).toMatch(/autoComplete="off"/i);
    }
  });

  it('nothing is prefilled: no value, no figure', () => {
    for (const f of fields) expect(attr(f, 'value') ?? '', f).toBe('');
    expect(text(html)).not.toMatch(/\$\s?\d/);
  });

  it('no error is shown before a submit', () => {
    expect(html).not.toContain('aria-invalid');
    expect(html).not.toContain('role="alert"');
  });
});

describe('ManualEntryForm: the actions (R6.5, R6.11, R6.12, R5.3)', () => {
  it('Add a line is a plain button, enabled at one line', () => {
    const add = button('Add a line');
    expect(add).toBeDefined();
    expect(attr(add!.tag, 'type')).toBe('button');
    expect(add!.tag).not.toMatch(/\sdisabled(=|\s|>)/);
  });

  it('Check these figures submits the form and is enabled at first', () => {
    const submit = button('Check these figures');
    expect(submit).toBeDefined();
    expect(attr(submit!.tag, 'type')).toBe('submit');
    expect(submit!.tag).not.toMatch(/\sdisabled(=|\s|>)/);
  });

  it('the submit is the one near-black pill', () => {
    const ink = [...html.matchAll(/<(\w+)\b[^>]*class="([^"]*)"[^>]*>/g)].filter((m) => m[2]!.split(/\s+/).includes('bg-ink'));
    expect(ink).toHaveLength(1);
    expect(ink[0]![0]).toBe(button('Check these figures')!.tag);
  });

  it('every field and button is at least 44px tall', () => {
    for (const f of fields) expect(tall(f), f).toBe(true);
    for (const b of buttons) expect(tall(b.tag), b.text).toBe(true);
  });
});
