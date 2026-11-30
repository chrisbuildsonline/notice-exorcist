import { beforeEach, describe, expect, it } from 'vitest';
import { confirmationsFor, confirmFields } from '../../../lib/confirm';
import { fileNotice, getNotice, listNotices } from '../../../lib/intake';
import { noticeView } from '../../../lib/notice-view';
import { freshDataDir, noticeCount, specimenBytes } from '../../../lib/test-env';
import { POST } from './route';

const post = (fields: Record<string, string>) => {
  const form = new FormData();
  for (const [k, v] of Object.entries(fields)) form.append(k, v);
  return POST(new Request('http://x/api/specimens', { method: 'POST', body: form }));
};

/** The values the confirm form asks for on a notice, as the page lists them. */
const flagsOf = (id: string) => {
  const a = noticeView(getNotice(id)!, confirmationsFor(id)).assessment!;
  return [...a.flags, ...a.lines.flatMap((l) => l.confirm)];
};

/** Confirms every flagged value as read, as a user pressing Confirm fields does. */
const confirmAll = (id: string) => {
  const r = confirmFields(id, flagsOf(id).map((f) => ({ path: f.path, value: f.read ?? '' })));
  expect(r).toEqual({ ok: true });
  expect(flagsOf(id)).toEqual([]);
};

const newest = () => listNotices()[0]!.id;

describe('POST /api/specimens', () => {
  beforeEach(() => {
    freshDataDir();
  });

  it('files the haunted Form 29 by default and goes back to the inbox', async () => {
    const res = await post({});
    expect(res.status).toBe(303);
    expect(res.headers.get('location')).toBe('/');
    expect(noticeCount()).toBe(1);
    expect(listNotices()[0]).toMatchObject({ source: 'specimen', filename: 'specimen-2-form29.pdf', status: 'ready' });
  });

  it('the Try a specimen button (reuse=1) opens the notice already filed for that specimen instead of adding a copy', async () => {
    const first = await post({ reuse: '1' });
    expect([first.status, first.headers.get('location')]).toEqual([303, '/']);
    const id = listNotices()[0]!.id;

    const again = await post({ reuse: '1' });
    expect(again.status).toBe(303);
    expect(again.headers.get('location')).toBe(`/notices/${id}`);
    const named = await post({ reuse: '1', specimen: 'specimen-2-form29' });
    expect(named.headers.get('location')).toBe(`/notices/${id}`);
    expect(noticeCount()).toBe(1);
  });

  it('reuse is per specimen: another specimen is still filed once', async () => {
    await post({ reuse: '1' });
    const courier = await post({ reuse: '1', specimen: 'specimen-3-courier' });
    expect(courier.headers.get('location')).toBe('/');
    expect(noticeCount()).toBe(2);
    const again = await post({ reuse: '1', specimen: 'specimen-3-courier' });
    const id = listNotices().find((n) => n.filename === 'specimen-3-courier.pdf')!.id;
    expect(again.headers.get('location')).toBe(`/notices/${id}`);
    expect(noticeCount()).toBe(2);
  });

  it('an uploaded copy of the same file is not a specimen notice, so it is not reused', async () => {
    await fileNotice({ bytes: specimenBytes('specimen-2-form29.pdf'), filename: 'specimen-2-form29.pdf', source: 'upload' }).settled;
    const res = await post({ reuse: '1' });
    expect(res.headers.get('location')).toBe('/');
    expect(noticeCount()).toBe(2);
  });

  it('without reuse (the API and the test suites) every post files a fresh notice', async () => {
    await post({ specimen: 'specimen-2-form29' });
    await post({ specimen: 'specimen-2-form29' });
    expect(noticeCount()).toBe(2);
  });

  it('a fresh copy carries nothing over from another copy: it has its own flags, whatever was confirmed on the first', async () => {
    await post({});
    const first = newest();
    const flags = flagsOf(first);
    expect(flags.length).toBeGreaterThan(0);
    confirmAll(first);

    await post({});
    const second = newest();
    expect(second).not.toBe(first);
    expect(confirmationsFor(second)).toEqual([]);
    expect(flagsOf(second)).toEqual(flags);
  });

  it('F19: the button never reopens a copy whose values were confirmed; it files a fresh copy that starts at the confirm step', async () => {
    await post({ reuse: '1' });
    const first = newest();
    confirmAll(first);

    // pressed again after the review: a new copy, back to the inbox, still flagged
    const again = await post({ reuse: '1' });
    expect([again.status, again.headers.get('location')]).toEqual([303, '/']);
    expect(noticeCount()).toBe(2);
    const second = newest();
    expect(second).not.toBe(first);
    expect(flagsOf(second).length).toBeGreaterThan(0);

    // pressed once more: that untouched copy opens, no third copy
    const third = await post({ reuse: '1' });
    expect(third.headers.get('location')).toBe(`/notices/${second}`);
    expect(noticeCount()).toBe(2);
  });

  it('F19: an older untouched copy is reopened even when a newer copy was confirmed', async () => {
    await post({});
    const untouched = newest();
    await post({});
    confirmAll(newest());

    const res = await post({ reuse: '1' });
    expect(res.headers.get('location')).toBe(`/notices/${untouched}`);
    expect(noticeCount()).toBe(2);
  });

  it('an unknown specimen is a 404 and files nothing, with or without reuse', async () => {
    expect((await post({ specimen: 'nope' })).status).toBe(404);
    expect((await post({ specimen: 'nope', reuse: '1' })).status).toBe(404);
    expect(noticeCount()).toBe(0);
  });
});
