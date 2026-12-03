import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import { beforeEach, expect, it } from 'vitest';
import { ConfirmFields } from '../components/ConfirmForm';
import { confirmationsFor, confirmFields } from './confirm';
import { canDraft } from './draft-builder';
import { fileSpecimen, getNotice } from './intake';
import { noticeView } from './notice-view';
import { freshDataDir } from './test-env';

beforeEach(() => freshDataDir());

// Juror 8: the confirm step pre-fills only what the reader read. The importer the reader took from the courier and
// the title it read as nothing start empty, labelled not read; the user types them from the scan, then one press.
it('the courier confirm step pre-fills nothing the reader did not read, and labels it', async () => {
  const { id, settled } = fileSpecimen('specimen-3-courier')!;
  await settled;
  const flags = noticeView(getNotice(id)!).assessment!.flags;
  const html = renderToStaticMarkup(createElement(ConfirmFields, { id: 'cf', flags, typed: {}, error: null, fieldErrors: {}, title: 'Confirm fields', busy: false }));
  for (const name of ['importer.name', 'importer.address', 'noticeType']) {
    const input = html.match(new RegExp(`<input[^>]*name="${name.replace('.', '\\.')}"[^>]*>`))?.[0];
    expect(input, name).toBeDefined();
    expect(input).not.toMatch(/value="[^"]+"/);
  }
  expect(html).not.toContain('Marigold Thimble Studio');
  expect(html).not.toContain('Tumbleweed Air Parcel');
  expect(html.match(/· not read/g)?.length).toBe(3);
  expect(html).toContain('Usually “Duty and Tax Invoice”.');

  // typed in from the scan, one confirm enables Exorcise
  const typed: Record<string, string> = { 'importer.name': 'Marigold Thimble Studio', 'importer.address': '9 Wrenfield Court, Portland, OR 97214', noticeType: 'Duty and Tax Invoice' };
  expect(confirmFields(id, flags.map((f) => ({ path: f.path, value: typed[f.path] ?? f.read ?? '' })))).toEqual({ ok: true });
  expect(canDraft(noticeView(getNotice(id)!, confirmationsFor(id)))).toBe(true);
});
