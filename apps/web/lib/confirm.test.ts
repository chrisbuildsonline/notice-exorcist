import { beforeEach, describe, expect, it } from 'vitest';
import { POST } from '../app/api/notices/[id]/confirm/route';
import { confirmationsFor, confirmField, confirmFields } from './confirm';
import { getDb } from './db';
import { fileNotice, getNotice } from './intake';
import { noticeView } from './notice-view';
import { freshDataDir, specimenBytes } from './test-env';

async function filed(file: string, flag: string[] = []): Promise<string> {
  const { id, settled } = fileNotice({ bytes: specimenBytes(file), filename: file, source: 'upload' });
  await settled;
  // Mark fields as the reader would when unsure (fixtures are all read with high confidence).
  const r = JSON.parse(getNotice(id)!.extracted_json!);
  for (const p of flag) {
    const leaf = p.split(/\.|(?=\[)/).reduce((o: any, k: string) => (k.startsWith('[') ? o[Number(k.slice(1, -1))] : o[k]), r.notice);
    leaf.needs_confirmation = true;
  }
  getDb().prepare('UPDATE notices SET extracted_json = ? WHERE id = ?').run(JSON.stringify(r), id);
  return id;
}

const view = (id: string) => noticeView(getNotice(id)!, confirmationsFor(id));

describe('confirm flow (R4.9)', () => {
  beforeEach(() => {
    freshDataDir();
    delete process.env.EXTRACT_MODE;
  });

  it('a line with a low-confidence input shows Confirm and is not calculated until confirmed', async () => {
    const id = await filed('specimen-2-form29.pdf', ['lines[0].rateText']);
    const before = view(id).assessment!;
    expect(before.lines[0]).toMatchObject({ state: 'confirm', computed: null, difference: null });
    expect(before.lines[0]!.confirm).toEqual([{ path: 'lines[0].rateText', label: 'Duty rate', read: '9.2%', source: 'page 1' }]);
    expect(before.status).toEqual({ kind: 'haunted', count: 1 });
    // the printed total is shown, but nothing is recomputed while a line in it is unconfirmed
    expect(before.totals.statedTotal).toMatchObject({ value: '17519.09', prov: 'stated' });
    expect(before.totals.computedTotal).toBeNull();

    expect(confirmField(id, 'lines[0].rateText', '9.2%')).toEqual({ ok: true });
    const after = view(id).assessment!;
    expect(after.lines[0]).toMatchObject({ state: 'verified', confirm: [] });
    expect(after.lines[0]!.stated).toMatchObject({ value: '10336.2', prov: 'stated' });
    expect(after.lines[0]!.computed).toMatchObject({ value: '10336.2', prov: 'computed' });
    expect(after.lines[4]).toMatchObject({ state: 'disagrees' });
    expect(after.totals).toMatchObject({
      name: 'Total amount due',
      statedTotal: { value: '17519.09', prov: 'stated' },
      computedTotal: { value: '17151.72', prov: 'computed' },
      difference: { value: '367.37', prov: 'computed' },
      flagged: false,
    });
  });

  it('a corrected value is used and its source says the user confirmed it', async () => {
    const id = await filed('specimen-2-form29.pdf', ['lines[0].dutyStated']);
    expect(confirmField(id, 'lines[0].dutyStated', '10336.20')).toEqual({ ok: true });
    const line = view(id).assessment!.lines[0]!;
    expect(line.state).toBe('verified');
    expect(line.stated).toMatchObject({ value: '10336.2', prov: 'stated', source: 'page 1 · confirmed by you' });
  });

  it('rejects an unknown notice, a field that is not flagged, and a value of the wrong shape', async () => {
    const id = await filed('specimen-2-form29.pdf', ['lines[0].dutyStated']);
    expect(confirmField('nope', 'lines[0].dutyStated', '1.00')).toMatchObject({ ok: false, status: 404 });
    expect(confirmField(id, 'lines[1].dutyStated', '1.00')).toMatchObject({ ok: false, status: 409 });
    expect(confirmField(id, 'lines[0].dutyStated', 'about 40')).toMatchObject({ ok: false, status: 400 });
    expect(confirmField(id, 'constructor', 'x')).toMatchObject({ ok: false, status: 409 });
    expect(confirmationsFor(id)).toEqual([]);
  });

  it('confirms several fields all or none: one bad value saves nothing and names the field', async () => {
    const id = await filed('specimen-2-form29.pdf', ['lines[0].rateText', 'lines[0].dutyStated']);
    expect(confirmFields(id, [{ path: 'lines[0].rateText', value: '9.2%' }, { path: 'lines[0].dutyStated', value: 'x' }])).toMatchObject({
      ok: false,
      status: 400,
      path: 'lines[0].dutyStated',
    });
    expect(confirmationsFor(id)).toEqual([]);
    expect(confirmFields(id, [{ path: 'lines[0].rateText', value: '9.2%' }, { path: 'lines[0].dutyStated', value: '774.18' }])).toEqual({ ok: true });
    expect(view(id).assessment!.lines[0]!.state).toBe('disagrees');
  });

  it('never presents a flagged printed total as the notice total; it is listed as a flagged field', async () => {
    const id = await filed('specimen-2-form29.pdf', ['statedTotals[3].stated']);
    const a = view(id).assessment!;
    expect(a.totals).toMatchObject({ name: 'Total amount due', statedTotal: null, difference: null, flagged: true });
    expect(a.flags).toContainEqual({ path: 'statedTotals[3].stated', label: 'Total amount due amount', read: '17519.09', source: 'page 1' });
  });

  it('the demo Form 29 no longer asks for its repeated total line: no flag, and the assessment notes it once (F31)', async () => {
    const id = await filed('specimen-2-form29.pdf');
    const a = view(id).assessment!;
    expect(a.flags).toEqual([]);
    expect(a.notes).toHaveLength(1);
  });

  it('confirming a repeated total confirms its printed name with it, so nothing is left to confirm (F21)', async () => {
    const id = await filed('specimen-2-form29.pdf');
    expect(confirmFields(id, [{ path: 'statedTotals[2].stated', value: '1038.23' }])).toEqual({ ok: true });
    expect(view(id).assessment!.flags).toEqual([]);
    expect(confirmationsFor(id)).toEqual(
      expect.arrayContaining([
        { path: 'statedTotals[2].stated', value: '1038.23' },
        { path: 'statedTotals[2].name', value: 'Merchandise Processing Fee' },
      ]),
    );
  });

  it.each(['Merchandise Processing Fee', 'abc', '-44.50', '44.505'])('the server refuses %j for an amount and names the field (F21)', async (bad) => {
    const id = await filed('specimen-2-form29.pdf');
    expect(confirmFields(id, [{ path: 'statedTotals[2].stated', value: bad }])).toMatchObject({
      ok: false,
      status: 400,
      path: 'statedTotals[2].stated',
      error: expect.stringMatching(/amount like 44\.50/),
    });
    expect(confirmationsFor(id)).toEqual([]);
  });

  it('an amount typed as "$44.5" is stored as 44.50 (F21)', async () => {
    const id = await filed('specimen-2-form29.pdf', ['lines[0].dutyStated']);
    expect(confirmFields(id, [{ path: 'lines[0].dutyStated', value: '$442.9' }])).toEqual({ ok: true });
    expect(confirmationsFor(id)).toEqual([{ path: 'lines[0].dutyStated', value: '442.90' }]);
    expect(view(id).assessment!.lines[0]!.stated).toMatchObject({ value: '442.9', prov: 'stated' });
  });

  it('courier: the payable total is recomputed with the unchecked courier fee as stated, honesty flags are listed', async () => {
    const id = await filed('specimen-3-courier.pdf');
    const a = view(id).assessment!;
    expect(a.lines.find((l) => l.label === 'Duty disbursement fee')).toMatchObject({ stated: { value: '18' }, state: 'unsupported' });
    expect(a.totals).toMatchObject({
      name: 'Total payable',
      statedTotal: { value: '202.32', prov: 'stated' },
      computedTotal: { value: '170.51', prov: 'computed' },
      difference: { value: '31.81', prov: 'computed' },
    });
    expect(a.flags.map((f) => f.path)).toEqual(expect.arrayContaining(['importer.name', 'importer.address', 'noticeType']));
  });

  it('CONFIRM_BELOW raises the confidence a reading needs; below it every line waits for the user', async () => {
    process.env.CONFIRM_BELOW = '0.96';
    try {
      const id = await filed('specimen-2-form29.pdf');
      expect(view(id).assessment!.lines.map((l) => l.state)).toEqual(Array(5).fill('confirm'));
    } finally {
      delete process.env.CONFIRM_BELOW;
    }
  });

  it('POST /api/notices/[id]/confirm confirms and returns the recalculated notice, sourced', async () => {
    const id = await filed('specimen-2-form29.pdf', ['lines[0].rateText']);
    const post = (body: unknown) =>
      POST(new Request(`http://x/api/notices/${id}/confirm`, { method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json' } }), {
        params: Promise.resolve({ id }),
      });
    expect((await post({ path: 'lines[0].rateText' })).status).toBe(400);
    const res = await post({ path: 'lines[0].rateText', value: '9.2%' });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { assessment: { lines: { state: string }[] } };
    expect(body.assessment.lines[0]!.state).toBe('verified');
    expect(body.assessment.lines[4]!.state).toBe('disagrees');
  });
});
