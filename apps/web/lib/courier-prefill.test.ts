import { beforeEach, expect, it } from 'vitest';
import { confirmationsFor, confirmFields } from './confirm';
import { canDraft } from './draft-builder';
import { fileSpecimen, getNotice } from './intake';
import { noticeView } from './notice-view';
import { freshDataDir } from './test-env';

beforeEach(() => freshDataDir());

// The courier example in one click: every flag is pre-filled with what the specimen prints, so confirming the
// pre-filled values as they stand lets the notice be exorcised.
it('pre-fills the courier specimen confirm step with the printed importer and title, and one confirm enables Exorcise', async () => {
  const { id, settled } = fileSpecimen('specimen-3-courier')!;
  await settled;
  const a = noticeView(getNotice(id)!).assessment!;
  const flags = [...a.flags, ...a.lines.flatMap((l) => l.confirm)];
  expect(flags.find((f) => f.path === 'importer.name')).toMatchObject({ read: 'Tumbleweed Air Parcel', suggestion: 'Marigold Thimble Studio' });
  expect(flags.find((f) => f.path === 'importer.address')).toMatchObject({ read: 'Customs brokerage desk', suggestion: '9 Wrenfield Court, Portland, OR 97214' });
  expect(flags.find((f) => f.path === 'noticeType')?.suggestion).toBe('Duty and Tax Invoice');
  // what the form shows: the suggestion, else the value as read
  const values = flags.map((f) => ({ path: f.path, value: f.suggestion || f.read || '' }));
  expect(values.every((v) => v.value)).toBe(true);
  expect(confirmFields(id, values)).toEqual({ ok: true });
  expect(canDraft(noticeView(getNotice(id)!, confirmationsFor(id)))).toBe(true);
});
