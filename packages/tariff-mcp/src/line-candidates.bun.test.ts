import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { htsCandidates, rulingsFor } from '@notice-exorcist/tariff-data/line';
import { openIndex } from '@notice-exorcist/tariff-data';
import { call, connect, repoRoot, textOf } from './harness.bun.test';

// line_candidates is what the web app calls for a notice line (F26). Expected values come from the committed raw
// snapshot, never from the code under test.
const DATA = join(repoRoot, 'packages/tariff-data/data');
const raw = (ch: string, htsno: string) =>
  (JSON.parse(readFileSync(join(DATA, 'hts', `ch${ch}.json`), 'utf8')) as { htsno: string; general: string }[]).find((r) => r.htsno === htsno)!;
const edition: string = JSON.parse(readFileSync(join(DATA, 'manifest.json'), 'utf8')).edition;

type Candidate = { code: string; description: string; rate: string; source: string; edition: string; printed: boolean };
type Ruling = { number: string; date: string; title: string; url: string };
type Result = { candidates: Candidate[]; rulings: Ruling[] };

let client: Client;
beforeAll(async () => {
  client = await connect();
}, 15_000);
afterAll(() => client?.close());

const lineCandidates = async (args: Record<string, unknown>) => {
  const r = await call(client, 'line_candidates', args);
  expect(r.isError).toBeFalsy();
  // same data as text for clients that ignore structured content
  expect(JSON.parse(textOf(r))).toEqual(r.structuredContent!);
  return r.structuredContent as Result;
};

describe('line_candidates', () => {
  test('the Form 29 towels line: the printed code first, rate text verbatim with its source, then towel rulings only', async () => {
    const s = await lineCandidates({ hts: '6302.91.00', description: 'Cotton waffle-weave kitchen towels' });
    expect(s.candidates[0]).toMatchObject({ code: '6302.91.00', rate: raw('63', '6302.91.00').general, source: `data/hts/ch63.json; ${edition}`, edition, printed: true });
    expect(s.candidates.length).toBeLessThanOrEqual(3);
    for (const c of s.candidates) expect(c.rate).not.toBe('');
    const numbers = s.rulings.map((r) => r.number);
    expect(numbers).toContain('N352117');
    expect(numbers).not.toContain('N362359');
    for (const r of s.rulings) {
      expect(Object.keys(r).sort()).toEqual(['date', 'number', 'title', 'url']);
      expect(r.url.startsWith('https://rulings.cbp.gov')).toBe(true);
    }
  });

  test('a 10-digit code is listed with the same General rate text lookup_tariff returns for it', async () => {
    const s = await lineCandidates({ hts: '4202.32.10.00', description: 'Card wallets, outer surface of laminated plastic sheeting' });
    const looked = await call(client, 'lookup_tariff', { htsCode: '4202.32.10.00' });
    expect(s.candidates[0]).toMatchObject({ code: '4202.32.10.00', rate: looked.structuredContent!.general, printed: true });
  });

  test('nothing to look up gives empty lists, and free text never reaches FTS syntax', async () => {
    expect(await lineCandidates({ hts: null, description: null })).toEqual({ candidates: [], rulings: [] });
    expect(await lineCandidates({ hts: 'nonsense', description: '*" (' })).toEqual({ candidates: [], rulings: [] });
    // FTS operators are plain words: no error, and no printed candidate for a code that is not one
    expect((await lineCandidates({ hts: 'nonsense', description: '*" NEAR(' })).candidates.some((c) => c.printed)).toBe(false);
  });

  test('every specimen line, and odd queries, give exactly what the shared module gives on the same index, in two keys', async () => {
    const specimens = ['specimen-1-form28', 'specimen-2-form29', 'specimen-3-courier'].flatMap(
      (id) => (JSON.parse(readFileSync(join(repoRoot, 'fixtures/specimens', id + '.fields.json'), 'utf8')) as { lines: { hts: string; description: string }[] }).lines,
    );
    const queries = [...specimens.map((l) => ({ hts: l.hts, description: l.description })), { hts: '6302.91.00', description: null }, { hts: null, description: 'kitchen towels' }, { hts: '6302.91.00', description: 'acacia wood side tables' }];
    const db = openIndex();
    try {
      for (const q of queries) {
        const s = await lineCandidates(q);
        expect(Object.keys(s).sort()).toEqual(['candidates', 'rulings']);
        expect(s).toEqual({ candidates: htsCandidates(db, q), rulings: rulingsFor(db, q) });
      }
    } finally {
      db.close();
    }
  });

  test('a bad argument is a tool error naming the field, and the server keeps serving', async () => {
    const bad = await call(client, 'line_candidates', { hts: 5, description: 'towels' });
    expect(bad.isError).toBe(true);
    expect(textOf(bad)).toContain('hts');
    expect((await call(client, 'line_candidates', { hts: '6302.91.00' })).isError).toBe(true);
    expect((await call(client, 'line_candidates', { hts: null, description: 'x'.repeat(2001) })).isError).toBe(true);
    expect((await lineCandidates({ hts: '6302.91.00', description: null })).candidates[0]?.code).toBe('6302.91.00');
  });

  test('with no index it is a tool error naming the fix, not a crash', async () => {
    const missing = await connect({ TARIFF_INDEX_PATH: '/nonexistent/tariff.sqlite' });
    try {
      const r = await call(missing, 'line_candidates', { hts: '6302.91.00', description: 'towels' });
      expect(r.isError).toBe(true);
      expect(textOf(r)).toContain('data:build');
      expect(textOf(r)).toContain('TARIFF_INDEX_PATH');
    } finally {
      await missing.close();
    }
  });
});
