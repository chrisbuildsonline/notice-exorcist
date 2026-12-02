import { beforeEach, describe, expect, it } from 'vitest';
import { POST } from '../app/api/notices/[id]/confirm/route';
import { confirmationsFor, confirmFields } from './confirm';
import { getDb } from './db';
import { fileNotice, getNotice } from './intake';
import { freshDataDir, specimenBytes } from './test-env';

// F28 (ritual-sound-polish) task 5: a value confirmed elsewhere (another tab, a double submit) is skipped when it is the
// same, and refused with what was stored when it differs. Nothing is saved on a refusal.

const TOTAL = 'statedTotals[2].stated';
const TOTAL_NAME = 'statedTotals[2].name';
const RATE = 'lines[0].rateText';

/** The Form 29 specimen as an upload, with `flag` marked as the reader would when unsure (as confirm.test.ts does). */
async function filed(flag: string[] = []): Promise<string> {
  const { id, settled } = fileNotice({ bytes: specimenBytes('specimen-2-form29.pdf'), filename: 'specimen-2-form29.pdf', source: 'upload' });
  await settled;
  const r = JSON.parse(getNotice(id)!.extracted_json!);
  for (const p of flag) {
    const leaf = p.split(/\.|(?=\[)/).reduce((o: any, k: string) => (k.startsWith('[') ? o[Number(k.slice(1, -1))] : o[k]), r.notice);
    leaf.needs_confirmation = true;
  }
  getDb().prepare('UPDATE notices SET extracted_json = ? WHERE id = ?').run(JSON.stringify(r), id);
  return id;
}

type Row = { path: string; value: string; confirmed_at: string };
const rows = (id: string) => getDb().prepare('SELECT path, value, confirmed_at FROM confirmations WHERE notice_id = ? ORDER BY path').all(id) as Row[];
const row = (id: string, path: string) => rows(id).find((r) => r.path === path);
const pause = () => new Promise((r) => setTimeout(r, 15));

/** A Form 29 with the line 1 rate flagged too, and the printed total confirmed as 44.50. */
async function withTotalConfirmed(): Promise<string> {
  const id = await filed([RATE]);
  expect(confirmFields(id, [{ path: TOTAL, value: '44.50' }])).toEqual({ ok: true });
  expect(row(id, TOTAL)?.value).toBe('44.50');
  // the repeated total's name is confirmed with it (F21)
  expect(row(id, TOTAL_NAME)).toBeDefined();
  await pause();
  return id;
}

const post = (id: string, body: unknown) =>
  POST(new Request(`http://x/api/notices/${id}/confirm`, { method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json' } }), {
    params: Promise.resolve({ id }),
  });

describe('confirmFields: a value already confirmed (R6.1 to R6.9)', () => {
  beforeEach(() => {
    freshDataDir();
    delete process.env.EXTRACT_MODE;
  });

  it('the same value in another form is skipped; the rest is saved; the stored row keeps its first value and time', async () => {
    const id = await withTotalConfirmed();
    const before = rows(id);
    expect(
      confirmFields(id, [
        { path: TOTAL, value: '44.5' },
        { path: RATE, value: '9.2%' },
      ]),
    ).toEqual({ ok: true });
    expect(row(id, RATE)?.value).toBe('9.2%');
    expect(row(id, TOTAL)).toEqual(before.find((r) => r.path === TOTAL));
    expect(rows(id).filter((r) => r.path === TOTAL)).toHaveLength(1);
  });

  it('a skipped printed total does not re-add its name: the name row keeps its first time', async () => {
    const id = await withTotalConfirmed();
    const name = row(id, TOTAL_NAME);
    expect(
      confirmFields(id, [
        { path: TOTAL, value: '$44.50' },
        { path: RATE, value: '9.2%' },
      ]),
    ).toEqual({ ok: true });
    expect(row(id, TOTAL_NAME)).toEqual(name);
  });

  it('a double submit: every value already confirmed as the same is { ok: true } and writes nothing', async () => {
    const id = await withTotalConfirmed();
    const values = [
      { path: TOTAL, value: '44.50' },
      { path: RATE, value: '9.2%' },
    ];
    expect(confirmFields(id, values)).toEqual({ ok: true });
    const once = rows(id);
    await pause();
    expect(confirmFields(id, values)).toEqual({ ok: true });
    expect(rows(id)).toEqual(once);
  });

  it('a different value is 409 already_confirmed with the stored value and its source, and saves nothing', async () => {
    const id = await withTotalConfirmed();
    const before = rows(id);
    expect(
      confirmFields(id, [
        { path: TOTAL, value: '40.00' },
        { path: RATE, value: '9.2%' },
      ]),
    ).toEqual({
      ok: false,
      status: 409,
      error: 'already_confirmed',
      path: TOTAL,
      confirmed: { value: '44.50', prov: 'stated', source: 'page 1 · confirmed by you' },
    });
    expect(rows(id)).toEqual(before);
    expect(row(id, RATE)).toBeUndefined();
  });

  it('all or none: a conflict after a good value still saves nothing', async () => {
    const id = await withTotalConfirmed();
    const before = rows(id);
    expect(
      confirmFields(id, [
        { path: RATE, value: '9.2%' },
        { path: TOTAL, value: '40.00' },
      ]),
    ).toMatchObject({ ok: false, status: 409, error: 'already_confirmed', path: TOTAL });
    expect(rows(id)).toEqual(before);
  });

  it('a value for a confirmed path that fails the check is also already_confirmed, not 400', async () => {
    const id = await withTotalConfirmed();
    expect(confirmFields(id, [{ path: TOTAL, value: 'Merchandise Processing Fee' }])).toMatchObject({
      ok: false,
      status: 409,
      error: 'already_confirmed',
      path: TOTAL,
      confirmed: { value: '44.50', prov: 'stated' },
    });
  });

  it('a path neither flagged nor confirmed is still 409 not_flagged, with no confirmed value, and saves nothing', async () => {
    const id = await withTotalConfirmed();
    const before = rows(id);
    const r = confirmFields(id, [
      { path: RATE, value: '9.2%' },
      { path: 'lines[1].dutyStated', value: '1.00' },
    ]);
    expect(r).toEqual({ ok: false, status: 409, error: 'not_flagged', path: 'lines[1].dutyStated' });
    expect('confirmed' in r).toBe(false);
    expect(rows(id)).toEqual(before);
  });

  it('the other checks stay in input order: a bad value before a conflict is 400, after it the conflict wins', async () => {
    const id = await withTotalConfirmed();
    const before = rows(id);
    expect(
      confirmFields(id, [
        { path: RATE, value: ' ' },
        { path: TOTAL, value: '40.00' },
      ]),
    ).toMatchObject({ ok: false, status: 400, path: RATE });
    expect(
      confirmFields(id, [
        { path: TOTAL, value: '40.00' },
        { path: RATE, value: ' ' },
      ]),
    ).toMatchObject({ ok: false, status: 409, error: 'already_confirmed', path: TOTAL });
    expect(confirmFields('no-such-notice', [{ path: TOTAL, value: '44.50' }])).toMatchObject({ ok: false, status: 404 });
    expect(rows(id)).toEqual(before);
  });

  it('confirmationsFor still lists each path once after a skip', async () => {
    const id = await withTotalConfirmed();
    confirmFields(id, [
      { path: TOTAL, value: '44.50' },
      { path: RATE, value: '9.2%' },
    ]);
    const paths = confirmationsFor(id).map((c) => c.path);
    expect(new Set(paths).size).toBe(paths.length);
  });
});

describe('POST /api/notices/[id]/confirm on a conflict (R6.10)', () => {
  beforeEach(() => {
    freshDataDir();
    delete process.env.EXTRACT_MODE;
  });

  it('answers 409 with { error, path, confirmed } for already_confirmed', async () => {
    const id = await withTotalConfirmed();
    const res = await post(id, { values: [{ path: TOTAL, value: '40.00' }] });
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({
      error: 'already_confirmed',
      path: TOTAL,
      confirmed: { value: '44.50', prov: 'stated', source: 'page 1 · confirmed by you' },
    });
  });

  it('answers 409 with { error, path } and no confirmed key for not_flagged', async () => {
    const id = await withTotalConfirmed();
    const res = await post(id, { values: [{ path: 'lines[1].dutyStated', value: '1.00' }] });
    expect(res.status).toBe(409);
    const body = (await res.json()) as Record<string, unknown>;
    expect(body).toEqual({ error: 'not_flagged', path: 'lines[1].dutyStated' });
    expect('confirmed' in body).toBe(false);
  });

  it('answers 200 with the notice view when the repeated value is skipped', async () => {
    const id = await withTotalConfirmed();
    const res = await post(id, {
      values: [
        { path: TOTAL, value: '44.50' },
        { path: RATE, value: '9.2%' },
      ],
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { id: string; assessment: { flags: { path: string }[]; lines: { state: string }[] } };
    expect(body.id).toBe(id);
    expect(body.assessment.flags.map((f) => f.path)).not.toContain(TOTAL);
    expect(body.assessment.lines[0]!.state).toBe('verified');
    expect(body.assessment.lines[4]!.state).toBe('disagrees');
  });
});
