import { describe, expect, it, vi } from 'vitest';
import type { Flag } from '../lib/assess';
import { sendConfirmation } from './ConfirmForm';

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

  it('treats 409 "already confirmed" as success: the value is on the server, so the page just refreshes', async () => {
    const post = reply(409, { error: 'not_flagged', path: 'lines[0].rateText' });
    expect(await sendConfirmation('n1', values, flags, post)).toEqual({ ok: true });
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
