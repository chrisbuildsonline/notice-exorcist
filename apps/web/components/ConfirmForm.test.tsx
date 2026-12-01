import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { Flag } from '../lib/assess';
import { ConfirmForm, invalidFields, sendConfirmation } from './ConfirmForm';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: () => {} }) }));

describe('ConfirmForm fields (F20 R1.5, F21)', () => {
  const demo: Flag[] = [
    { path: 'statedTotals[2].stated', label: 'Printed total', read: '44.50', source: 'page 1', note: 'Printed as “Merchandise Processing Fee”' },
    { path: 'lines[0].rateText', label: 'Duty rate', read: '9.2%', source: 'page 1' },
  ];
  const html = renderToStaticMarkup(<ConfirmForm noticeId="n1" flags={demo} title="Confirm fields" />);

  it('names each input by its plain label alone, in sentence case, not the uppercase micro label', () => {
    const labels = [...html.matchAll(/<label([^>]*)>(.*?)<\/label>/g)];
    expect(labels.map((m) => m[2])).toEqual(['Printed total', 'Duty rate']);
    for (const [, attrs] of labels) {
      expect(attrs).toMatch(/\bfor="[^"]+"/);
      expect(attrs).not.toMatch(/uppercase|text-label/);
    }
  });

  it('gives "Read from <source>" (after the note, if any) as the input description, outside the label', () => {
    const inputs = html.match(/<input[^>]*>/g) ?? [];
    const hints = inputs.map((input) => /aria-describedby="([^"]+)"/.exec(input)?.[1]);
    const text = (hint: string) => new RegExp(`id="${hint.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"[^>]*>([^<]*)<`).exec(html)?.[1];
    expect(text(hints[0]!)).toBe('Printed as “Merchandise Processing Fee” · read from page 1');
    expect(text(hints[1]!)).toBe('Read from page 1');
  });

  it('an amount field asks for a number on phones and is not prefilled with words', () => {
    const [amount, rate] = html.match(/<input[^>]*>/g) ?? [];
    expect(amount).toMatch(/inputMode="decimal"/);
    expect(amount).toMatch(/value="44.50"/);
    expect(rate).not.toMatch(/inputMode/);
  });
});

describe('invalidFields (F21): checked in the browser before anything is sent', () => {
  const demo: Flag[] = [
    { path: 'statedTotals[2].stated', label: 'Printed total', read: '44.50', source: 'page 1' },
    { path: 'lines[0].quantity', label: 'Quantity', read: '320', source: 'page 1' },
    { path: 'lines[0].rateText', label: 'Duty rate', read: '9.2%', source: 'page 1' },
  ];
  it('passes good values', () => {
    expect(invalidFields(demo, { 'statedTotals[2].stated': '44.5', 'lines[0].quantity': '320', 'lines[0].rateText': '9.2%' })).toEqual({});
  });
  it('names every bad value with what to type', () => {
    expect(invalidFields(demo, { 'statedTotals[2].stated': 'Merchandise Processing Fee', 'lines[0].quantity': '-2', 'lines[0].rateText': ' ' })).toEqual({
      'statedTotals[2].stated': expect.stringMatching(/amount like 44\.50/),
      'lines[0].quantity': expect.stringMatching(/number like 320/),
      'lines[0].rateText': expect.stringMatching(/as it is printed/),
    });
  });
});

const flags: Flag[] = [
  { path: 'lines[0].rateText', label: 'Line 1 rate', read: '6.5%', source: 'page 1, box 31' },
  { path: 'header.entryNumber', label: 'Entry number', read: '123-4567890-1', source: 'page 1, box 1' },
];
const values = flags.map((f) => ({ path: f.path, value: f.read ?? '' }));
const reply = (status: number, body: unknown) => vi.fn(async () => new Response(JSON.stringify(body), { status }));

describe('sendConfirmation (Confirm fields)', () => {
  it('posts every value to the notice and succeeds on 200', async () => {
    const post = reply(200, {});
    expect(await sendConfirmation('n1', values, flags, post)).toEqual({ ok: true });
    expect(post).toHaveBeenCalledOnce();
    const [url, init] = post.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/notices/n1/confirm');
    expect(JSON.parse(String(init.body))).toEqual({ values });
  });

  // F28 (ritual-sound-polish R7.3): the server saves all or none, so a 409 not_flagged saved nothing. It is no longer
  // a success: the form says so, refreshes and keeps what the user typed.
  it('a 409 "no longer flagged" saved nothing: it says so and asks for a refresh', async () => {
    const post = reply(409, { error: 'not_flagged', path: 'lines[0].rateText' });
    expect(await sendConfirmation('n1', values, flags, post)).toEqual({
      ok: false,
      refresh: true,
      error: 'Line 1 rate: this value no longer needs confirming, so nothing was saved. Check the values below and press Confirm values again.',
    });
  });

  it('a value the server refuses names its field', async () => {
    const post = reply(400, { error: 'That does not look right for this field. Check the format on the notice.', path: 'header.entryNumber' });
    expect(await sendConfirmation('n1', values, flags, post)).toEqual({
      ok: false,
      error: 'Entry number: That does not look right for this field. Check the format on the notice.',
    });
  });

  it('any other failure says it could not be saved', async () => {
    expect(await sendConfirmation('n1', values, flags, reply(404, {}))).toEqual({ ok: false, error: 'Could not be saved.' });
    expect(await sendConfirmation('n1', values, flags, reply(409, { error: 'something_else' }))).toEqual({ ok: false, error: 'something_else' });
  });

  it('a network failure says so instead of throwing', async () => {
    const post = vi.fn(async () => {
      throw new TypeError('Failed to fetch');
    });
    expect(await sendConfirmation('n1', values, flags, post)).toEqual({ ok: false, error: 'Could not be saved. Check your connection and try again.' });
  });
});
