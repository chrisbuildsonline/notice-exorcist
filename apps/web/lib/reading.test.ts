import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ServerResponse } from 'node:http';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { closedPort, sendJson, type Stub, startStub } from '../../../packages/notice-extract/src/test/stub-server';
import { GET } from '../app/api/notices/[id]/route';
import { fileNotice, fixturesDir, getNotice, type NoticeRow, rereadNotice } from './intake';
import { noticeView } from './notice-view';
import { modelReachable, readingOf } from './reading';
import { freshDataDir, specimenBytes } from './test-env';

// F27 (honest-reading) tasks 1 to 3: the probe, the reading label and the reading path. No case reaches a real
// Ollama: every EXTRACT_BASE_URL is a stub on 127.0.0.1 or a closed port.

const MODEL = 'qwen2.5vl:7b';
const sha256 = (b: Uint8Array) => createHash('sha256').update(b).digest('hex');

const ENV = ['EXTRACT_MODE', 'EXTRACT_BASE_URL', 'EXTRACT_MODEL', 'EXTRACT_PROVIDER'] as const;
let saved: Record<string, string | undefined> = {};
let stubs: Stub[] = [];

beforeEach(async () => {
  saved = Object.fromEntries(ENV.map((k) => [k, process.env[k]]));
  for (const k of ENV) delete process.env[k];
  // the default for every case: nothing listens, so no case can reach a model on this machine
  process.env.EXTRACT_BASE_URL = `${await closedPort()}/v1`;
});

afterEach(async () => {
  await Promise.all(stubs.map((s) => s.close()));
  stubs = [];
  for (const k of ENV) {
    if (saved[k] === undefined) delete process.env[k];
    else process.env[k] = saved[k];
  }
  vi.restoreAllMocks();
});

async function stub(handler: Parameters<typeof startStub>[0]): Promise<Stub> {
  const s = await startStub(handler);
  stubs.push(s);
  return s;
}

const listing = (res: ServerResponse, ids: string[]) => sendJson(res, 200, { object: 'list', data: ids.map((id) => ({ id, object: 'model' })) });

describe('modelReachable (R2)', () => {
  it('is true for 200 with the model listed, and asks GET {baseUrl}/models with no body', async () => {
    const s = await stub((_req, _body, res) => listing(res, ['llava:13b', MODEL]));
    await expect(modelReachable({ baseUrl: `${s.url}/v1`, model: MODEL })).resolves.toBe(true);
    expect(s.requests).toEqual([{ method: 'GET', path: '/v1/models', body: '' }]);
  });

  it('removes one trailing slash of baseUrl', async () => {
    const s = await stub((_req, _body, res) => listing(res, [MODEL]));
    await expect(modelReachable({ baseUrl: `${s.url}/v1/`, model: MODEL })).resolves.toBe(true);
    expect(s.requests.map((r) => r.path)).toEqual(['/v1/models']);
  });

  it('is false when only another model is listed', async () => {
    const s = await stub((_req, _body, res) => listing(res, ['llava:13b', 'qwen2.5vl:3b']));
    await expect(modelReachable({ baseUrl: `${s.url}/v1`, model: MODEL })).resolves.toBe(false);
  });

  it('is false for a 200 whose body is not JSON', async () => {
    const s = await stub((_req, _body, res) => {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end('qwen2.5vl:7b is here');
    });
    await expect(modelReachable({ baseUrl: `${s.url}/v1`, model: MODEL })).resolves.toBe(false);
  });

  it('is false for a 200 with no data, or data that is not an array', async () => {
    for (const body of [{}, { models: [{ id: MODEL }] }, { data: MODEL }, { data: { id: MODEL } }, null, [{ id: MODEL }]]) {
      const s = await stub((_req, _body, res) => sendJson(res, 200, body));
      await expect(modelReachable({ baseUrl: `${s.url}/v1`, model: MODEL }), JSON.stringify(body)).resolves.toBe(false);
    }
  });

  it('is false for a 500, even with the model listed', async () => {
    const s = await stub((_req, _body, res) => sendJson(res, 500, { data: [{ id: MODEL }] }));
    await expect(modelReachable({ baseUrl: `${s.url}/v1`, model: MODEL })).resolves.toBe(false);
  });

  it('does not follow a redirect, even to a server that would answer true', async () => {
    const good = await stub((_req, _body, res) => listing(res, [MODEL]));
    const s = await stub((_req, _body, res) => {
      res.writeHead(302, { location: `${good.url}/v1/models` });
      res.end();
    });
    await expect(modelReachable({ baseUrl: `${s.url}/v1`, model: MODEL })).resolves.toBe(false);
    expect(good.requests).toEqual([]);
  });

  it('is false for a closed port', async () => {
    await expect(modelReachable({ baseUrl: `${await closedPort()}/v1`, model: MODEL })).resolves.toBe(false);
  });

  it('is false for a host that does not resolve', async () => {
    await expect(modelReachable({ baseUrl: 'http://no-such-host.invalid/v1', model: MODEL })).resolves.toBe(false);
  });

  it('is false within 2 s for a server that accepts and never answers', async () => {
    const s = await stub(() => {});
    const t0 = Date.now();
    await expect(modelReachable({ baseUrl: `${s.url}/v1`, model: MODEL })).resolves.toBe(false);
    expect(Date.now() - t0).toBeLessThan(2000);
  });

  it('is false within 2 s for a server that sends headers and then stalls the body', async () => {
    const s = await stub((_req, _body, res) => {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.write('{"object":"list","data":[{"id":"qwen2.5vl:7b"}');
    });
    const t0 = Date.now();
    await expect(modelReachable({ baseUrl: `${s.url}/v1`, model: MODEL })).resolves.toBe(false);
    expect(Date.now() - t0).toBeLessThan(2000);
  });

  it('logs nothing, reachable or not', async () => {
    const spies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((m) => vi.spyOn(console, m).mockImplementation(() => {}));
    const s = await stub((_req, _body, res) => listing(res, [MODEL]));
    await modelReachable({ baseUrl: `${s.url}/v1`, model: MODEL });
    await modelReachable({ baseUrl: `${await closedPort()}/v1`, model: MODEL });
    for (const spy of spies) expect(spy).not.toHaveBeenCalled();
  });
});

describe('readingOf (R3.1, R3.2)', () => {
  it('a replay is a recorded reading, with the model in the detail', () => {
    expect(readingOf({ provider: 'fixture', model: MODEL })).toEqual({
      kind: 'recorded',
      label: 'Recorded reading (demo)',
      detail: 'A saved reply from qwen2.5vl:7b, replayed for this exact file. No model ran just now.',
    });
  });

  it('an Ollama reading is live and local', () => {
    expect(readingOf({ provider: 'ollama', model: MODEL })).toEqual({
      kind: 'live',
      label: 'Read live by a local model',
      detail: 'qwen2.5vl:7b read this file on this machine.',
    });
  });

  it('a Bedrock reading is live and in the cloud', () => {
    const model = 'anthropic.claude-sonnet-4-5-20250929-v1:0';
    expect(readingOf({ provider: 'bedrock', model })).toEqual({
      kind: 'live',
      label: 'Read live by a cloud model',
      detail: `${model} on Amazon Bedrock read this file.`,
    });
  });

  it('a manual notice was typed in by the user', () => {
    expect(readingOf({ provider: 'manual', model: 'none' })).toEqual({
      kind: 'manual',
      label: 'Typed in by you',
      detail: 'No model read this notice. Every value is as you typed it.',
    });
  });

  it('a provider it cannot name gives null', () => {
    for (const provider of ['local', 'openai', '', 'FIXTURE', 'Manual']) expect(readingOf({ provider, model: MODEL }), provider).toBeNull();
  });
});

/** The raw reply recorded for the Form 29 specimen PDF, which the fake model sends back for any file. */
const form29Raw = () => {
  const hash = sha256(specimenBytes('specimen-2-form29.pdf'));
  return (JSON.parse(readFileSync(join(fixturesDir(), `${hash}.json`), 'utf8')) as { raw: string }).raw;
};

/** A fake OpenAI-compatible model. `listed` can change between readings (no probe cache, R1.8). */
async function fakeModel(listed: string[] = [MODEL]) {
  const raw = form29Raw();
  const s = await stub((req, _body, res) => {
    if (req.method === 'GET' && req.url === '/v1/models') return listing(res, listed);
    if (req.method === 'POST' && req.url === '/v1/chat/completions') return sendJson(res, 200, { choices: [{ message: { role: 'assistant', content: raw } }] });
    sendJson(res, 404, { error: 'not found' });
  });
  process.env.EXTRACT_BASE_URL = `${s.url}/v1`;
  return {
    stub: s,
    listed,
    probes: () => s.requests.filter((r) => r.method === 'GET' && r.path === '/v1/models').length,
    chats: () => s.requests.filter((r) => r.method === 'POST' && r.path === '/v1/chat/completions').length,
  };
}

/** The Form 29 PNG with bytes appended: no recording matches its hash, and it is still a valid PNG to the reader. */
const unrecorded = (marker: string) => new Uint8Array(Buffer.concat([Buffer.from(specimenBytes('specimen-2-form29.png')), Buffer.from(`\n${marker}\n`)]));

type Stored = { ok: boolean; reason?: string; hash?: string; meta?: { kind: string; hash: string; provider: string; model: string } };

async function file(bytes: Uint8Array, source: 'upload' | 'email' | 'specimen' = 'upload', filename = 'notice.png') {
  const { id, settled } = fileNotice({ bytes, filename, source });
  await settled;
  const row = getNotice(id)!;
  return { id, row, stored: JSON.parse(row.extracted_json!) as Stored };
}

describe('the reading path (R1)', () => {
  beforeEach(() => {
    freshDataDir();
  });

  it('mode unset: a recorded upload replays its recording, with no probe and no model call', async () => {
    const fake = await fakeModel();
    const { row, stored } = await file(specimenBytes('specimen-2-form29.pdf'), 'upload', 'specimen-2-form29.pdf');
    expect(row.status).toBe('ready');
    expect(stored.meta).toMatchObject({ provider: 'fixture', hash: sha256(specimenBytes('specimen-2-form29.pdf')) });
    expect(fake.stub.requests).toEqual([]);
  });

  it('mode unset: an unrecorded upload with the model reachable is read live by it', async () => {
    const fake = await fakeModel();
    const bytes = unrecorded('live');
    const { row, stored } = await file(bytes);
    expect(row.status).toBe('ready');
    expect(row.kind).toBe('cbp_form_29');
    expect(stored).toMatchObject({ ok: true, meta: { kind: 'cbp_form_29', hash: sha256(bytes), provider: 'ollama', model: MODEL } });
    // the probe comes first and carries nothing of the notice
    expect(fake.stub.requests[0]).toEqual({ method: 'GET', path: '/v1/models', body: '' });
    expect(fake.probes()).toBe(1);
    expect(fake.chats()).toBeGreaterThanOrEqual(1);
  });

  it('an empty EXTRACT_MODE counts as unset', async () => {
    process.env.EXTRACT_MODE = '';
    const fake = await fakeModel();
    const { stored } = await file(unrecorded('empty-mode'));
    expect(stored.meta?.provider).toBe('ollama');
    expect(fake.probes()).toBe(1);
  });

  it('a forwarded email takes the same path as an upload', async () => {
    await fakeModel();
    const { stored } = await file(unrecorded('email'), 'email');
    expect(stored.meta?.provider).toBe('ollama');
  });

  it('mode unset: an unrecorded upload with nothing listening fails as model_unreachable, keeping the file hash', async () => {
    const bytes = unrecorded('closed');
    const { row, stored } = await file(bytes);
    expect(row.status).toBe('failed');
    expect(stored).toEqual({ ok: false, reason: 'model_unreachable', hash: sha256(bytes) });
  });

  it('mode unset: a server that answers but does not list the model counts as unreachable, and no model is called', async () => {
    const fake = await fakeModel(['llava:13b']);
    const bytes = unrecorded('wrong-model');
    const { stored } = await file(bytes);
    expect(stored).toEqual({ ok: false, reason: 'model_unreachable', hash: sha256(bytes) });
    expect(fake.probes()).toBe(1);
    expect(fake.chats()).toBe(0);
  });

  it('probes on every reading that needs it, with no cache', async () => {
    const fake = await fakeModel();
    await file(unrecorded('one'));
    await file(unrecorded('two'));
    expect(fake.probes()).toBe(2);
  });

  it('EXTRACT_MODE=fixture replays only: an unrecorded upload is no_fixture and nothing is probed', async () => {
    process.env.EXTRACT_MODE = 'fixture';
    const fake = await fakeModel();
    const bytes = unrecorded('fixture-mode');
    const { row, stored } = await file(bytes);
    expect(row.status).toBe('failed');
    expect(stored).toEqual({ ok: false, reason: 'no_fixture', hash: sha256(bytes) });
    expect(fake.stub.requests).toEqual([]);
  });

  it('EXTRACT_MODE=live reads live with no replay first and no probe', async () => {
    process.env.EXTRACT_MODE = 'live';
    const fake = await fakeModel();
    // the Form 29 PNG has a recording; live mode does not use it
    const { stored } = await file(specimenBytes('specimen-2-form29.png'));
    expect(stored.meta?.provider).toBe('ollama');
    expect(fake.probes()).toBe(0);
    expect(fake.chats()).toBeGreaterThanOrEqual(1);
  });

  it('a specimen replays its recording, whatever EXTRACT_MODE says, with no probe', async () => {
    for (const mode of [undefined, 'live']) {
      if (mode) process.env.EXTRACT_MODE = mode;
      const fake = await fakeModel();
      const { stored } = await file(specimenBytes('specimen-2-form29.pdf'), 'specimen', 'specimen-2-form29.pdf');
      expect(stored.meta?.provider, String(mode)).toBe('fixture');
      expect(fake.stub.requests, String(mode)).toEqual([]);
    }
  });

  it('a specimen with no recording fails as no_fixture, with no probe', async () => {
    const fake = await fakeModel();
    const bytes = unrecorded('specimen');
    const { stored } = await file(bytes, 'specimen');
    expect(stored).toEqual({ ok: false, reason: 'no_fixture', hash: sha256(bytes) });
    expect(fake.stub.requests).toEqual([]);
  });

  it('EXTRACT_PROVIDER=bedrock with mode unset: a recorded upload replays, and the local model is never probed', async () => {
    process.env.EXTRACT_PROVIDER = 'bedrock';
    process.env.EXTRACT_MODEL = 'anthropic.claude-test-v1:0';
    const fake = await fakeModel();
    const { stored } = await file(specimenBytes('specimen-2-form29.pdf'), 'upload', 'specimen-2-form29.pdf');
    expect(stored.meta?.provider).toBe('fixture');
    expect(fake.stub.requests).toEqual([]);
  });

  it('Try reading again takes the same path: a notice that failed with no model is read live once one is up', async () => {
    const fake = await fakeModel(['llava:13b']);
    const bytes = unrecorded('reread');
    const { id, stored } = await file(bytes);
    expect(stored.reason).toBe('model_unreachable');
    // same URL, same config: the model is now listed, and the probe is asked again
    fake.listed.splice(0, fake.listed.length, MODEL);
    const again = rereadNotice(id);
    if (!again || again === 'not_failed') throw new Error(`reread refused: ${String(again)}`);
    await again.settled;
    const row = getNotice(id)!;
    expect(row.status).toBe('ready');
    expect(JSON.parse(row.extracted_json!)).toMatchObject({ meta: { provider: 'ollama', model: MODEL, hash: sha256(bytes) } });
    expect(fake.probes()).toBe(2);
  });
});

describe('noticeView: the reading and the failure messages (R3.3 to R3.6, R5.1)', () => {
  beforeEach(() => {
    freshDataDir();
  });

  it('a replayed notice carries a recorded reading, built from its stored meta', async () => {
    const { row, stored } = await file(specimenBytes('specimen-2-form29.pdf'), 'upload', 'specimen-2-form29.pdf');
    expect(noticeView(row).reading).toEqual({
      kind: 'recorded',
      label: 'Recorded reading (demo)',
      detail: `A saved reply from ${stored.meta!.model}, replayed for this exact file. No model ran just now.`,
    });
  });

  it('a live notice carries a live reading', async () => {
    await fakeModel();
    const { row } = await file(unrecorded('view-live'));
    expect(noticeView(row).reading).toEqual({ kind: 'live', label: 'Read live by a local model', detail: `${MODEL} read this file on this machine.` });
  });

  it('a notice still reading has no reading key', async () => {
    const { id, settled } = fileNotice({ bytes: specimenBytes('specimen-2-form29.pdf'), filename: 'n.pdf', source: 'upload' });
    const view = noticeView(getNotice(id)!);
    await settled;
    expect(view.status).toBe('reading');
    expect('reading' in view).toBe(false);
  });

  it('a failed notice has no reading key', async () => {
    const { row } = await file(unrecorded('view-failed'));
    const view = noticeView(row);
    expect(view.status).toBe('failed');
    expect('reading' in view).toBe(false);
  });

  it('the reading comes from the stored meta only: the same notice under another provider reads differently', async () => {
    const { row, stored } = await file(specimenBytes('specimen-2-form29.pdf'), 'upload', 'specimen-2-form29.pdf');
    const withMeta = (meta: object): NoticeRow => ({ ...row, extracted_json: JSON.stringify({ ...stored, meta: { ...stored.meta, ...meta } }) });
    expect(noticeView(withMeta({ provider: 'manual', model: 'none' })).reading?.kind).toBe('manual');
    expect(noticeView(withMeta({ provider: 'ollama' })).reading?.kind).toBe('live');
    // a provider the app cannot name shows no source at all
    expect(noticeView(withMeta({ provider: 'mystery' })).reading).toBeUndefined();
  });

  it('model_unreachable says no recording and no local model', async () => {
    const { row } = await file(unrecorded('msg-unreachable'));
    expect(noticeView(row).failure).toEqual({
      reason: 'model_unreachable',
      message: 'No recorded reading for this file, and no local model is running to read it.',
    });
  });

  it('no_fixture says this server only replays recordings', async () => {
    process.env.EXTRACT_MODE = 'fixture';
    const { row } = await file(unrecorded('msg-fixture'));
    expect(noticeView(row).failure).toEqual({
      reason: 'no_fixture',
      message: 'No recorded reading for this file, and this server only replays recordings.',
    });
  });

  it('GET /api/notices/[id] returns the reading in its JSON', async () => {
    const { id } = await file(specimenBytes('specimen-2-form29.pdf'), 'upload', 'specimen-2-form29.pdf');
    const res = await GET(new Request(`http://x/api/notices/${id}`), { params: Promise.resolve({ id }) });
    expect(res.status).toBe(200);
    expect(((await res.json()) as { reading?: { kind: string; label: string } }).reading).toMatchObject({ kind: 'recorded', label: 'Recorded reading (demo)' });
  });
});
