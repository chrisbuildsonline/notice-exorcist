import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { Flag } from '../lib/assess';
import { afterSend, ConfirmFields, conflictMessage, sendConfirmation } from './ConfirmForm';

// F28 (ritual-sound-polish) task 6: a confirm conflict on the form. The answer names the field and the value stored
// elsewhere, the page refreshes, and what the user typed in the fields still flagged is kept. Static markup only.

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: () => {} }) }));

const TOTAL = 'statedTotals[2].stated';
const flags: Flag[] = [
  { path: TOTAL, label: 'Printed total', read: '44.50', source: 'page 1' },
  { path: 'lines[0].rateText', label: 'Duty rate', read: '9.2%', source: 'page 1' },
];
const values = flags.map((f) => ({ path: f.path, value: f.read ?? '' }));
const reply = (status: number, body: unknown) => vi.fn(async () => new Response(JSON.stringify(body), { status }));
const CONFLICT = {
  error: 'already_confirmed',
  path: TOTAL,
  confirmed: { value: '44.50', prov: 'stated', source: 'page 1 · confirmed by you' },
};
const MESSAGE = 'Printed total was already confirmed as 44.50 in another tab or window, so nothing was saved. Check the values below and press Confirm fields again.';

describe('conflictMessage (R7.2)', () => {
  it('names the field, quotes the stored value and the button to press', () => {
    expect(conflictMessage('Printed total', '44.50', 'Confirm fields')).toBe(MESSAGE);
    expect(conflictMessage('Duty rate', '9.2%', 'Confirm values')).toBe(
      'Duty rate was already confirmed as 9.2% in another tab or window, so nothing was saved. Check the values below and press Confirm values again.',
    );
  });
});

describe('sendConfirmation on a 409 (R7.1, R7.3, R7.8)', () => {
  it('already_confirmed: an error to show, a refresh, and the conflict with the field label and the stored value', async () => {
    expect(await sendConfirmation('n1', values, flags, reply(409, CONFLICT), 'Confirm fields')).toEqual({
      ok: false,
      error: MESSAGE,
      refresh: true,
      conflict: { path: TOTAL, label: 'Printed total', confirmed: '44.50' },
    });
  });

  it('not_flagged is no longer a success: nothing was saved, so it says so and refreshes', async () => {
    const r = await sendConfirmation('n1', values, flags, reply(409, { error: 'not_flagged', path: TOTAL }), 'Confirm fields');
    expect(r).toEqual({
      ok: false,
      error: 'Printed total: this value no longer needs confirming, so nothing was saved. Check the values below and press Confirm fields again.',
      refresh: true,
    });
  });

  it('the button title defaults to Confirm values, so the existing four-argument calls keep working', async () => {
    const r = await sendConfirmation('n1', values, flags, reply(409, CONFLICT));
    expect(r).toMatchObject({ ok: false, refresh: true, error: conflictMessage('Printed total', '44.50', 'Confirm values') });
    expect(await sendConfirmation('n1', values, flags, reply(409, { error: 'not_flagged', path: 'lines[0].rateText' }))).toMatchObject({
      ok: false,
      refresh: true,
      error: 'Duty rate: this value no longer needs confirming, so nothing was saved. Check the values below and press Confirm values again.',
    });
  });

  it('every other answer is as before, with no refresh', async () => {
    expect(await sendConfirmation('n1', values, flags, reply(200, {}), 'Confirm fields')).toEqual({ ok: true });
    expect(await sendConfirmation('n1', values, flags, reply(400, { error: 'Enter an amount like 44.50: digits, 0 or more.', path: TOTAL }), 'Confirm fields')).toEqual({
      ok: false,
      error: 'Printed total: Enter an amount like 44.50: digits, 0 or more.',
    });
    expect(await sendConfirmation('n1', values, flags, reply(404, {}), 'Confirm fields')).toEqual({ ok: false, error: 'Could not be saved.' });
    const offline = vi.fn(async () => {
      throw new TypeError('Failed to fetch');
    });
    expect(await sendConfirmation('n1', values, flags, offline, 'Confirm fields')).toEqual({ ok: false, error: 'Could not be saved. Check your connection and try again.' });
  });

  it('posts the same body as before: the title is not sent', async () => {
    const post = reply(200, {});
    await sendConfirmation('n1', values, flags, post, 'Confirm fields');
    const [url, init] = post.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/notices/n1/confirm');
    expect(JSON.parse(String(init.body))).toEqual({ values });
  });
});

describe('afterSend (R7.4)', () => {
  const router = () => {
    const log: string[] = [];
    return { log, router: { refresh: vi.fn(() => void log.push('refresh')) }, setError: vi.fn((e: string | null) => void log.push(`error:${e}`)) };
  };

  it('a result with refresh shows the error, then refreshes the page once', () => {
    const { log, router: r, setError } = router();
    afterSend({ ok: false, error: MESSAGE, refresh: true, conflict: { path: TOTAL, label: 'Printed total', confirmed: '44.50' } }, r, setError);
    expect(r.refresh).toHaveBeenCalledTimes(1);
    expect(setError).toHaveBeenCalledWith(MESSAGE);
    expect(log).toEqual([`error:${MESSAGE}`, 'refresh']);
  });

  it('a refused value (400) shows the error and does not refresh', () => {
    const { router: r, setError } = router();
    afterSend({ ok: false, error: 'Printed total: Enter an amount like 44.50: digits, 0 or more.' }, r, setError);
    expect(setError).toHaveBeenCalledWith('Printed total: Enter an amount like 44.50: digits, 0 or more.');
    expect(r.refresh).not.toHaveBeenCalled();
  });
});

describe('ConfirmFields after a conflict (R7.4, R7.5, R7.7)', () => {
  // After the refresh the printed total is gone (it was confirmed elsewhere); these two are still flagged.
  const remaining: Flag[] = [
    { path: 'lines[0].rateText', label: 'Duty rate', read: '9.2%', source: 'page 1' },
    { path: 'lines[0].dutyStated', label: 'Duty amount', read: '385.02', source: 'page 1' },
  ];
  const render = (error: string | null, typed: Record<string, string> = { 'lines[0].rateText': '6.5%' }) =>
    renderToStaticMarkup(<ConfirmFields id="cf" flags={remaining} typed={typed} error={error} fieldErrors={{}} title="Confirm fields" busy={false} />);
  const input = (html: string, path: string) => new RegExp(`<input[^>]*name="${path.replace(/[[\].]/g, '\\$&')}"[^>]*>`).exec(html)?.[0] ?? '';
  const alerts = (html: string) => [...html.matchAll(/<(\w+)[^>]*role="alert"[^>]*>([\s\S]*?)<\/\1>/g)].map((m) => m[2]!.replace(/<[^>]+>/g, '').trim());

  it('keeps what the user typed in a field still flagged, not the value as read', () => {
    const html = render(MESSAGE);
    expect(input(html, 'lines[0].rateText')).toMatch(/value="6\.5%"/);
    expect(input(html, 'lines[0].rateText')).not.toMatch(/value="9\.2%"/);
  });

  it('a field with nothing typed shows the value as read', () => {
    expect(input(render(MESSAGE), 'lines[0].dutyStated')).toMatch(/value="385\.02"/);
    expect(input(render(MESSAGE, {}), 'lines[0].rateText')).toMatch(/value="9\.2%"/);
  });

  it('shows one alert that names the field by its label and quotes the stored value, and no other figure', () => {
    const [alert, ...more] = alerts(render(MESSAGE));
    expect(more).toEqual([]);
    expect(alert).toContain('Printed total');
    expect(alert).toContain('44.50');
    expect(alert!.match(/\d+(?:[.,]\d+)*/g)).toEqual(['44.50']);
  });

  it('no error, no alert', () => {
    expect(alerts(render(null))).toEqual([]);
    expect(render(null)).not.toMatch(/role="alert"/);
  });

  it('the submit button carries the form title', () => {
    expect(render(null)).toMatch(/<button[^>]*type="submit"[^>]*>\s*Confirm fields\s*<\/button>/);
  });
});
