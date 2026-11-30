import { beforeEach, describe, expect, it } from 'vitest';
import { fileNotice, listNotices } from '../../../lib/intake';
import { freshDataDir, noticeCount, specimenBytes } from '../../../lib/test-env';
import { POST } from './route';

const post = (fields: Record<string, string>) => {
  const form = new FormData();
  for (const [k, v] of Object.entries(fields)) form.append(k, v);
  return POST(new Request('http://x/api/specimens', { method: 'POST', body: form }));
};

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

  it('an unknown specimen is a 404 and files nothing, with or without reuse', async () => {
    expect((await post({ specimen: 'nope' })).status).toBe(404);
    expect((await post({ specimen: 'nope', reuse: '1' })).status).toBe(404);
    expect(noticeCount()).toBe(0);
  });
});
