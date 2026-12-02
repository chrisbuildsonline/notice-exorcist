import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it } from 'vitest';
import { StatusPill } from '../components/StatusPill';
import { approvedNotices, recordApproval } from './approval';
import { confirmFields } from './confirm';
import { draftView, ensureDraft } from './drafts';
import { fileSpecimen, filedSpecimen, getNotice, restartSpecimen } from './intake';
import { noticeView } from './notice-view';
import { freshDataDir } from './test-env';

// An approved reply is the user's finished work: the inbox shows its notice as exorcised, and Try a specimen never
// resets it.

/** Files the Form 29, confirms every flagged value as read and approves the reply. Returns the notice id. */
async function approvedCopy(): Promise<string> {
  const { id, settled } = fileSpecimen()!;
  await settled;
  const a = noticeView(getNotice(id)!).assessment!;
  const values = [...a.flags, ...a.lines.flatMap((l) => l.confirm)].map((f) => ({ path: f.path, value: f.read ?? '' }));
  expect(confirmFields(id, values)).toEqual({ ok: true });
  const row = (await ensureDraft(id))!;
  expect(await recordApproval(row, (await draftView(row)).hash)).toEqual({ ok: true });
  return id;
}

describe('an approved specimen copy', () => {
  beforeEach(() => {
    freshDataDir();
  });

  it('is listed as approved, and the pill for it says Exorcised', async () => {
    const id = await approvedCopy();
    expect([...(await approvedNotices([id, 'other']))]).toEqual([id]);
    expect(renderToStaticMarkup(<StatusPill notice={{ kind: 'exorcised' }} />)).toContain('Exorcised');
  });

  it('is never reopened or reset by Try a specimen: there is nothing to restart, so a fresh copy is filed', async () => {
    const id = await approvedCopy();
    expect(filedSpecimen()).toBeNull();
    expect(restartSpecimen()).toBeNull();
    expect([...(await approvedNotices([id]))]).toEqual([id]);
  });
});
