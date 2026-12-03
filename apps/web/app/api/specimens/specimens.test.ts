import { afterEach, beforeEach, describe, expect, it } from 'vitest';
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
  const r = confirmFields(id, flagsOf(id).map((f) => ({ path: f.path, value: f.read ?? (f.path === 'noticeType' ? 'Duty and Tax Invoice' : '') })));
  expect(r).toEqual({ ok: true });
  expect(flagsOf(id)).toEqual([]);
};

const RATE = 'specimen-4-form29-rate';
const newest = () => listNotices()[0]!.id;

describe('POST /api/specimens', () => {
  beforeEach(() => {
    freshDataDir();
    // strict, so the Form 29 default has values to confirm (on the normal server it has none, F31)
    process.env.CONFIRM_BELOW = '0.96';
  });
  afterEach(() => {
    delete process.env.CONFIRM_BELOW;
  });

  it('files the CBP Form 29 by default and goes back to the inbox', async () => {
    const res = await post({});
    expect(res.status).toBe(303);
    expect(res.headers.get('location')).toBe('/');
    expect(noticeCount()).toBe(1);
    expect(listNotices()[0]).toMatchObject({ source: 'specimen', filename: 'specimen-5-form29-301.pdf', status: 'ready' });
  });

  it('the Try a specimen button (reuse=1) opens the notice already filed for that specimen instead of adding a copy', async () => {
    const first = await post({ reuse: '1' });
    expect([first.status, first.headers.get('location')]).toEqual([303, '/']);
    const id = listNotices()[0]!.id;

    const again = await post({ reuse: '1' });
    expect(again.status).toBe(303);
    expect(again.headers.get('location')).toBe(`/notices/${id}`);
    const named = await post({ reuse: '1', specimen: 'specimen-5-form29-301' });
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
    await post({ specimen: 'specimen-5-form29-301' });
    await post({ specimen: 'specimen-5-form29-301' });
    expect(noticeCount()).toBe(2);
  });

  it('a fresh copy carries nothing over from another copy: it has its own flags, whatever was confirmed on the first', async () => {
    await post({ specimen: RATE });
    const first = newest();
    const flags = flagsOf(first);
    expect(flags.length).toBeGreaterThan(0);
    confirmAll(first);

    await post({ specimen: RATE });
    const second = newest();
    expect(second).not.toBe(first);
    expect(confirmationsFor(second)).toEqual([]);
    expect(flagsOf(second)).toEqual(flags);
  });

  it('an approved copy is finished work: pressed again, the button files a fresh copy and leaves the approved one as it is', async () => {
    await post({ reuse: '1', specimen: RATE });
    const first = newest();
    confirmAll(first);
    const { ensureDraft, getDraftRow } = await import('../../../lib/drafts');
    const { recordApproval, recordExport, exportOf } = await import('../../../lib/approval');
    const { contentOf } = await import('../../../lib/drafts');
    const { draftHash } = await import('../../../lib/hash');
    const draft = (await ensureDraft(first))!;
    const hash = await draftHash(contentOf(draft));
    expect((await recordApproval(draft, hash)).ok).toBe(true);
    recordExport(draft.id, hash, 'notice-reply-x.pdf');

    // pressed again: a second copy is filed; the approved one keeps its values, draft, approval and export
    const again = await post({ reuse: '1', specimen: RATE });
    expect([again.status, again.headers.get('location')]).toEqual([303, '/']);
    expect(noticeCount()).toBe(2);
    const second = newest();
    expect(second).not.toBe(first);
    expect(confirmationsFor(first).length).toBeGreaterThan(0);
    expect(await exportOf(getDraftRow(draft.id)!)).toMatchObject({ file: 'notice-reply-x.pdf' });

    // and again: the fresh copy, still untouched, opens; no third row
    expect((await post({ reuse: '1', specimen: RATE })).headers.get('location')).toBe(`/notices/${second}`);
    expect(noticeCount()).toBe(2);
  });

  it('F23: an uploaded notice is never restarted, only specimen copies', async () => {
    const { id, settled } = fileNotice({ bytes: specimenBytes('specimen-2-form29.pdf'), filename: 'specimen-2-form29.pdf', source: 'upload' });
    await settled;
    confirmAll(id);
    await post({ reuse: '1' });
    expect(flagsOf(id)).toEqual([]);
    expect(noticeCount()).toBe(2);
  });

  it('F19: an older untouched copy is reopened even when a newer copy was confirmed', async () => {
    await post({ specimen: RATE });
    const untouched = newest();
    await post({ specimen: RATE });
    confirmAll(newest());

    const res = await post({ reuse: '1', specimen: RATE });
    expect(res.headers.get('location')).toBe(`/notices/${untouched}`);
    expect(noticeCount()).toBe(2);
  });

  it('an unknown specimen is a 404 and files nothing, with or without reuse', async () => {
    expect((await post({ specimen: 'nope' })).status).toBe(404);
    expect((await post({ specimen: 'nope', reuse: '1' })).status).toBe(404);
    expect(noticeCount()).toBe(0);
  });
});
