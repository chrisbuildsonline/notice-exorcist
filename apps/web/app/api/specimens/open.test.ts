import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it } from 'vitest';
import { EmptyInbox, SpecimenPill } from '../../../components/EmptyInbox';
import { getNotice, listNotices } from '../../../lib/intake';
import { freshDataDir, noticeCount } from '../../../lib/test-env';
import { POST } from './route';

// F28 (ritual-sound-polish) task 7: Try a specimen on the empty inbox sends open=1, and the route then answers with the
// notice it filed instead of the inbox. Without open=1 nothing changes.

const post = (fields: Record<string, string>) => {
  const form = new FormData();
  for (const [k, v] of Object.entries(fields)) form.append(k, v);
  return POST(new Request('http://x/api/specimens', { method: 'POST', body: form }));
};
const where = (res: Response) => [res.status, res.headers.get('location')] as const;

describe('POST /api/specimens with open=1 (R10.1 to R10.4)', () => {
  beforeEach(() => {
    freshDataDir();
  });

  it('files the courier duty invoice and answers 303 to that notice, read and ready', async () => {
    const res = await post({ open: '1' });
    expect(noticeCount()).toBe(1);
    const [only] = listNotices();
    expect(where(res)).toEqual([303, `/notices/${only!.id}`]);
    expect(getNotice(only!.id)).toMatchObject({ source: 'specimen', filename: 'specimen-3-courier.pdf', status: 'ready' });
  });

  it('with reuse=1 on an empty store it does the same, and posted again it opens the same notice and files nothing', async () => {
    const first = await post({ open: '1', reuse: '1' });
    const id = listNotices()[0]!.id;
    expect(where(first)).toEqual([303, `/notices/${id}`]);
    expect(getNotice(id)?.status).toBe('ready');
    const again = await post({ open: '1', reuse: '1' });
    expect(where(again)).toEqual([303, `/notices/${id}`]);
    expect(noticeCount()).toBe(1);
  });

  it('opens the specimen it was asked for', async () => {
    const res = await post({ open: '1', specimen: 'specimen-2-form29' });
    const form29 = listNotices().find((n) => n.filename === 'specimen-2-form29.pdf');
    expect(form29).toBeDefined();
    expect(where(res)).toEqual([303, `/notices/${form29!.id}`]);
    expect(noticeCount()).toBe(1);
  });

  it.each<Record<string, string>>([{}, { reuse: '1' }, { open: 'true' }, { open: '0', reuse: '1' }])('without open=1 (%j) it still answers 303 to the inbox after filing', async (fields) => {
    expect(where(await post(fields))).toEqual([303, '/']);
    expect(noticeCount()).toBe(1);
  });

  it('an unknown specimen is still 404 and files nothing, with or without open=1', async () => {
    expect((await post({ open: '1', specimen: 'nope' })).status).toBe(404);
    expect((await post({ open: '1', reuse: '1', specimen: 'nope' })).status).toBe(404);
    expect((await post({ specimen: 'nope' })).status).toBe(404);
    expect(noticeCount()).toBe(0);
  });
});

describe('the Try a specimen forms (R10.5, R10.7)', () => {
  /** The hidden inputs of the form posting to /api/specimens, as name=value. */
  const hidden = (html: string) => {
    const form = /<form action="\/api\/specimens" method="post">([\s\S]*?)<\/form>/.exec(html)?.[1];
    expect(form, 'no plain POST form to /api/specimens').toBeDefined();
    return [...form!.matchAll(/<input type="hidden" name="(\w+)" value="([^"]*)"\/>/g)].map((m) => `${m[1]}=${m[2]}`).sort();
  };

  it('on the empty inbox it sends reuse=1 and open=1, as a plain form POST', () => {
    expect(hidden(renderToStaticMarkup(createElement(EmptyInbox, { preview: null })))).toEqual(['open=1', 'reuse=1']);
  });

  it('on the inbox with notices (SpecimenPill alone) it sends reuse=1 only', () => {
    expect(hidden(renderToStaticMarkup(createElement(SpecimenPill)))).toEqual(['reuse=1']);
  });
});
