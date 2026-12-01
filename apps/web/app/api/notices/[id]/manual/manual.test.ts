import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Notice } from '@notice-exorcist/notice-extract';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { closedPort } from '../../../../../../../packages/notice-extract/src/test/stub-server';
import { getDb } from '../../../../../lib/db';
import { fileNotice, getNotice } from '../../../../../lib/intake';
import { noticeView } from '../../../../../lib/notice-view';
import { freshDataDir, specimenBytes } from '../../../../../lib/test-env';
import { GET } from '../route';
import { POST } from './route';

// F27 (honest-reading) task 5: POST /api/notices/[id]/manual. A failed notice is made by filing a file with no
// recording while nothing listens at EXTRACT_BASE_URL, so no case can reach a model.

const sha256 = (b: Uint8Array) => createHash('sha256').update(b).digest('hex');

const ENV = ['EXTRACT_MODE', 'EXTRACT_BASE_URL', 'EXTRACT_MODEL', 'EXTRACT_PROVIDER'] as const;
let saved: Record<string, string | undefined> = {};

beforeEach(async () => {
  freshDataDir();
  saved = Object.fromEntries(ENV.map((k) => [k, process.env[k]]));
  for (const k of ENV) delete process.env[k];
  process.env.EXTRACT_BASE_URL = `${await closedPort()}/v1`;
});

afterEach(() => {
  for (const k of ENV) {
    if (saved[k] === undefined) delete process.env[k];
    else process.env[k] = saved[k];
  }
  vi.restoreAllMocks();
});

type Row = { status: string; kind: string | null; extracted_json: string | null; file_path: string };
const row = (id: string) => getDb().prepare('SELECT status, kind, extracted_json, file_path FROM notices WHERE id = ?').get(id) as Row;

let n = 0;
/** A failed notice: the Form 29 PNG with bytes appended (no recording) and no model listening. */
async function failed() {
  const bytes = new Uint8Array(Buffer.concat([Buffer.from(specimenBytes('specimen-2-form29.png')), Buffer.from(`\nmanual-${++n}\n`)]));
  const { id, settled } = fileNotice({ bytes, filename: 'scan.png', source: 'upload' });
  await settled;
  expect(row(id).status).toBe('failed');
  return { id, bytes };
}

const post = (id: string, body: unknown) =>
  POST(
    new Request(`http://x/api/notices/${id}/manual`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    }),
    { params: Promise.resolve({ id }) },
  );

type Line = { description: string; hts: string; value: string; rateText: string; duty: string };
const line = (o: Partial<Line> = {}): Line => ({ description: 'Cotton T-shirts', hts: '6109.10.00.12', value: '1000.00', rateText: '16.5%', duty: '150.00', ...o });
const form29 = (o: Record<string, unknown> = {}) => ({ kind: 'cbp_form_29', entryNumber: 'ABC-1234567-8', lines: [line()], mpf: null, hmf: null, ...o });

describe('POST /api/notices/[id]/manual: refusals (R7.1 to R7.5)', () => {
  it('404 for an unknown id', async () => {
    expect((await post('nope', form29())).status).toBe(404);
  });

  it('409 for a notice that read fine, and its stored reading is unchanged', async () => {
    const { id, settled } = fileNotice({ bytes: specimenBytes('specimen-2-form29.pdf'), filename: 'specimen-2-form29.pdf', source: 'upload' });
    await settled;
    const before = row(id);
    expect(before.status).toBe('ready');
    expect((await post(id, form29())).status).toBe(409);
    expect(row(id)).toEqual(before);
  });

  it.each([
    ['a body that is not JSON', '{"kind": "cbp_form_29",', 'body'],
    ['a bad HTS code', form29({ lines: [line({ hts: '6109.10' })] }), 'lines[0].hts'],
    ['11 lines', form29({ lines: Array.from({ length: 11 }, () => line()) }), 'lines'],
    ['0 lines', form29({ lines: [] }), 'lines'],
    ['no kind', form29({ kind: null }), 'kind'],
    ['a bad value on line 2', form29({ lines: [line(), line({ value: '-5' })] }), 'lines[1].value'],
    ['a bad MPF', form29({ mpf: 'MPF' }), 'mpf'],
    ['an unknown key', { ...form29(), total: '165.00' }, 'total'],
  ])('400 for %s, naming the field, and nothing changes', async (_why, body, field) => {
    const { id } = await failed();
    const before = row(id);
    const res = await post(id, body);
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'invalid', field });
    expect(row(id)).toEqual(before);
  });

  it('413 for a body over 64 KB, even when it is valid JSON, and nothing changes', async () => {
    const { id } = await failed();
    const before = row(id);
    const big = JSON.stringify(form29({ entryNumber: 'E'.repeat(70 * 1024) }));
    expect(big.length).toBeGreaterThan(64 * 1024);
    expect((await post(id, big)).status).toBe(413);
    expect(row(id)).toEqual(before);
  });
});

describe('POST /api/notices/[id]/manual: a stored manual notice (R7.6 to R7.11, R9)', () => {
  it('200 with { id }; the row is ready, of the typed kind, with the manual meta and the failure hash', async () => {
    const { id, bytes } = await failed();
    const failure = JSON.parse(row(id).extracted_json!) as { hash: string };
    expect(failure.hash).toBe(sha256(bytes));

    const res = await post(id, form29());
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ id });

    const r = row(id);
    expect(r.status).toBe('ready');
    expect(r.kind).toBe('cbp_form_29');
    const stored = JSON.parse(r.extracted_json!) as Record<string, unknown> & { notice: unknown };
    expect(stored).toMatchObject({ ok: true, needsConfirmation: [], honesty: [] });
    expect(stored.meta).toEqual({ kind: 'cbp_form_29', hash: failure.hash, provider: 'manual', model: 'none' });
    expect(Object.keys(stored).sort()).toEqual(['honesty', 'meta', 'needsConfirmation', 'notice', 'ok']);
    expect(Notice.safeParse(stored.notice).success).toBe(true);
  });

  it('a courier invoice is stored with its kind', async () => {
    const { id } = await failed();
    expect((await post(id, form29({ kind: 'courier_duty_invoice', mpf: '34.58' }))).status).toBe(200);
    expect(row(id).kind).toBe('courier_duty_invoice');
    expect(JSON.parse(row(id).extracted_json!).meta.kind).toBe('courier_duty_invoice');
  });

  it('a failure stored with an empty hash takes the sha256 of the stored original file', async () => {
    const { id, bytes } = await failed();
    getDb().prepare('UPDATE notices SET extracted_json = ? WHERE id = ?').run(JSON.stringify({ ok: false, reason: 'model_unreachable', hash: '' }), id);
    expect((await post(id, form29())).status).toBe(200);
    expect(JSON.parse(row(id).extracted_json!).meta.hash).toBe(sha256(bytes));
  });

  it('the notice view reads Typed in by you, and the API returns it', async () => {
    const { id } = await failed();
    await post(id, form29());
    const reading = { kind: 'manual', label: 'Typed in by you', detail: 'No model read this notice. Every value is as you typed it.' };
    expect(noticeView(getNotice(id)!).reading).toEqual(reading);
    const res = await GET(new Request(`http://x/api/notices/${id}`), { params: Promise.resolve({ id }) });
    expect(res.status).toBe(200);
    expect(((await res.json()) as { reading?: unknown }).reading).toEqual(reading);
  });

  it('the typed duty stays stated and disagrees with the engine, which shows 165.00 beside it', async () => {
    const { id } = await failed();
    await post(id, form29());
    const a = noticeView(getNotice(id)!).assessment!;
    // nothing to confirm: the user typed every value
    expect(a.flags).toEqual([]);
    const l = a.lines[0]!;
    expect(l.confirm).toEqual([]);
    expect(l.state).toBe('disagrees');
    // the API writes figures as plain decimals (assess figJson: Decimal toString), so 150.00 comes back as '150'
    expect(l.stated).toEqual({ value: '150', prov: 'stated', source: 'typed in by you' });
    // hand-worked: 1000.00 × 16.5% = 165.00
    expect(l.computed).toMatchObject({ value: '165', prov: 'computed' });
  });

  it('a second POST gets 409 and changes nothing', async () => {
    const { id } = await failed();
    expect((await post(id, form29())).status).toBe(200);
    const after = row(id);
    expect((await post(id, form29({ entryNumber: 'OTHER-1' }))).status).toBe(409);
    expect(row(id)).toEqual(after);
  });

  it('the stored original file is byte for byte unchanged', async () => {
    const { id, bytes } = await failed();
    await post(id, form29());
    expect(new Uint8Array(readFileSync(row(id).file_path))).toEqual(bytes);
  });

  it('logs nothing, so the typed values never reach a log', async () => {
    const spies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((m) => vi.spyOn(console, m).mockImplementation(() => {}));
    const { id } = await failed();
    await post(id, form29());
    await post(id, form29({ lines: [line({ hts: 'bad' })] }));
    for (const spy of spies) expect(spy).not.toHaveBeenCalled();
  });

  it('checks the status and writes in one statement, so a notice that left failed in between gets 409', () => {
    const src = readFileSync(fileURLToPath(new URL('./route.ts', import.meta.url)), 'utf8');
    expect(src).toMatch(/UPDATE notices SET[^;]*WHERE id = \? AND status = 'failed'/);
  });
});
