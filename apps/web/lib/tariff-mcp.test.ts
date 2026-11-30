import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { repoRoot } from './db';
import { htsCandidates, openTariff, rulingsFor } from './tariff';
import { confirmationsFor } from './confirm';
import { buildDraft } from './draft-builder';
import { draftHash } from './hash';
import { getNotice } from './intake';
import { noticeView } from './notice-view';
import { createTariffMcp, getTariffMcp, lineTariffs, TARIFF_MCP_SERVER, type TariffMcp } from './tariff-mcp';
import { freshDataDir, haunted } from './test-env';

// F26 (.kiro/specs/mcp-stitch): the Next server asks tariff-mcp over MCP for each line's HTS candidates and CROSS
// rulings, and reads the index in-process only when the server cannot answer.

type Line = { hts: string | null; description: string | null };
const specimenLines: Line[] = ['specimen-1-form28', 'specimen-2-form29', 'specimen-3-courier'].flatMap((id) =>
  (JSON.parse(readFileSync(join(repoRoot(), 'fixtures', 'specimens', `${id}.fields.json`), 'utf8')) as { lines: Line[] }).lines.map((l) => ({
    hts: l.hts,
    description: l.description,
  })),
);
const towels = specimenLines.findIndex((l) => l.description === 'Cotton waffle-weave kitchen towels');

/** The in-process answer, written out here so the client's fallback is checked against the path it replaces. */
function inProcess(lines: Line[]) {
  const db = openTariff();
  expect(db, 'build the index first: bun run --cwd packages/tariff-data data:build').not.toBeNull();
  try {
    return lines.map((l) => ({ candidates: htsCandidates(db!, l), rulings: rulingsFor(db!, l) }));
  } finally {
    db!.close();
  }
}

const alive = (pid: number) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};
async function ended(pid: number) {
  for (let i = 0; i < 50 && alive(pid); i++) await new Promise((r) => setTimeout(r, 100));
  return !alive(pid);
}

/**
 * A stand-in MCP server on Node. It writes its pid to a file, then: `silent` never answers anything, `hang` answers
 * the handshake but never a tool call, `bad` answers a tool call with a result of the wrong shape.
 */
function fake(mode: 'silent' | 'hang' | 'bad') {
  const pidFile = join(mkdtempSync(join(tmpdir(), 'tariff-mcp-fake-')), 'pid');
  const script = `
    require('fs').writeFileSync(${JSON.stringify(pidFile)}, String(process.pid));
    const send = (o) => process.stdout.write(JSON.stringify(o) + '\\n');
    let buf = '';
    process.stdin.on('data', (d) => {
      buf += d;
      for (let i; (i = buf.indexOf('\\n')) >= 0; ) {
        const m = JSON.parse(buf.slice(0, i));
        buf = buf.slice(i + 1);
        if (${JSON.stringify(mode)} === 'silent') continue;
        if (m.method === 'initialize') send({ jsonrpc: '2.0', id: m.id, result: { protocolVersion: m.params.protocolVersion, capabilities: { tools: {} }, serverInfo: { name: 'fake', version: '0' } } });
        if (m.method === 'tools/call' && ${JSON.stringify(mode)} === 'bad') send({ jsonrpc: '2.0', id: m.id, result: { content: [], structuredContent: { candidates: 'nope' } } });
      }
    });
    setInterval(() => {}, 1000);`;
  return { options: { command: process.execPath, args: ['-e', script], connectTimeoutMs: 400, callTimeoutMs: 400 }, pid: () => Number(readFileSync(pidFile, 'utf8')) };
}

describe('the web client and the real tariff-mcp server (integration)', () => {
  const mcp = createTariffMcp();
  afterAll(() => mcp.close());

  it('spawns the same command Kiro runs, from .kiro/settings/mcp.json', () => {
    const entry = JSON.parse(readFileSync(join(repoRoot(), '.kiro', 'settings', 'mcp.json'), 'utf8')).mcpServers['tariff-mcp'];
    expect(TARIFF_MCP_SERVER).toEqual({ command: entry.command, args: entry.args });
  });

  it('answers every specimen line with exactly the in-process candidates and rulings', async () => {
    const got = await lineTariffs(specimenLines, mcp);
    expect(got.via).toBe('tariff-mcp');
    expect(got.tariffs).toEqual(inProcess(specimenLines));
    // not an empty match: the demo towels line has its printed code first and a towel ruling
    expect(got.tariffs[towels]?.candidates[0]).toMatchObject({ code: '6302.91.00', printed: true });
    expect(got.tariffs[towels]?.rulings.map((r) => r.number)).toContain('N352117');
  }, 20_000);

  it('spawns lazily, reuses one process for every call, and close ends it', async () => {
    const own = createTariffMcp();
    expect(own.pid()).toBeNull();
    await own.lineCandidates(specimenLines[0]!);
    const pid = own.pid()!;
    expect(pid).toBeGreaterThan(0);
    await Promise.all(specimenLines.map((l) => own.lineCandidates(l)));
    expect(own.pid()).toBe(pid);
    await own.close();
    expect(own.pid()).toBeNull();
    expect(await ended(pid)).toBe(true);
  }, 20_000);

  it('spawns a fresh server when the old one died', async () => {
    const own = createTariffMcp();
    try {
      await own.lineCandidates(specimenLines[0]!);
      const first = own.pid()!;
      process.kill(first, 'SIGKILL');
      expect(await ended(first)).toBe(true);
      const got = await lineTariffs([specimenLines[towels]!], own);
      expect(got.via).toBe('tariff-mcp');
      expect(own.pid()).not.toBe(first);
    } finally {
      await own.close();
    }
  }, 20_000);

  it('the app keeps one client, on globalThis, so a reload of the module does not spawn more', async () => {
    const first = getTariffMcp();
    const handlers = ['exit', 'beforeExit', 'SIGINT', 'SIGTERM'].map((e) => process.listenerCount(e));
    vi.resetModules();
    const again = (await import('./tariff-mcp')).getTariffMcp();
    expect(again).toBe(first);
    expect((globalThis as Record<symbol, unknown>)[Symbol.for('notice-exorcist.tariff-mcp')]).toBe(first);
    // handlers are registered once, however many times the module loads
    expect(['exit', 'beforeExit', 'SIGINT', 'SIGTERM'].map((e) => process.listenerCount(e))).toEqual(handlers);
  });

  it('the client asks for line_candidates and nothing else', () => {
    const src = readFileSync(join(repoRoot(), 'apps', 'web', 'lib', 'tariff-mcp.ts'), 'utf8');
    expect(src).toContain("name: 'line_candidates'");
    expect(src).not.toMatch(/calculate_duty|lookup_tariff|search_rulings|explain_rate/);
  });

  it('the draft built over MCP is the same draft, with the same hash, as the in-process one', async () => {
    freshDataDir();
    const id = await haunted();
    const v = noticeView(getNotice(id)!, confirmationsFor(id));
    const lines = v.assessment!.lines;
    const viaMcp = await lineTariffs(lines, mcp);
    expect(viaMcp.via).toBe('tariff-mcp');
    const failing: TariffMcp = { lineCandidates: () => Promise.reject(new Error('down')), close: async () => {}, pid: () => null };
    const local = await lineTariffs(lines, failing);
    expect(local.via).toBe('in-process');
    const a = buildDraft(v, viaMcp.tariffs);
    const b = buildDraft(v, local.tariffs);
    expect(a).toEqual(b);
    expect(await draftHash(a)).toBe(await draftHash(b));
  }, 20_000);
});

describe('the in-process fallback, labelled as such', () => {
  const lines = [specimenLines[towels]!, specimenLines[0]!];

  it('a command that does not exist', async () => {
    const mcp = createTariffMcp({ command: 'tariff-mcp-not-installed' });
    expect(await lineTariffs(lines, mcp)).toEqual({ via: 'in-process', tariffs: inProcess(lines) });
    expect(mcp.pid()).toBeNull();
  });

  it('a server that never answers the handshake within the timeout is stopped', async () => {
    const f = fake('silent');
    const mcp = createTariffMcp(f.options);
    const t0 = Date.now();
    expect(await lineTariffs(lines, mcp)).toEqual({ via: 'in-process', tariffs: inProcess(lines) });
    expect(Date.now() - t0).toBeLessThan(6_000);
    expect(mcp.pid()).toBeNull();
    expect(await ended(f.pid())).toBe(true);
  }, 15_000);

  it('a tool call that does not answer within the timeout is stopped', async () => {
    const f = fake('hang');
    const mcp = createTariffMcp(f.options);
    expect(await lineTariffs(lines, mcp)).toEqual({ via: 'in-process', tariffs: inProcess(lines) });
    expect(mcp.pid()).toBeNull();
    expect(await ended(f.pid())).toBe(true);
  }, 15_000);

  it('a result of the wrong shape is refused', async () => {
    const f = fake('bad');
    const mcp = createTariffMcp(f.options);
    expect(await lineTariffs(lines, mcp)).toEqual({ via: 'in-process', tariffs: inProcess(lines) });
    expect(mcp.pid()).toBeNull();
    expect(await ended(f.pid())).toBe(true);
  }, 15_000);

  it('one failing line of three puts all three in-process', async () => {
    const three = specimenLines.slice(0, 3);
    let n = 0;
    const flaky: TariffMcp = { lineCandidates: async (l) => { if (n++ === 1) throw new Error('down'); return inProcess([l])[0]!; }, close: async () => {}, pid: () => null };
    expect(await lineTariffs(three, flaky)).toEqual({ via: 'in-process', tariffs: inProcess(three) });
  });

  it('no index: nulls, in-process, and no spawn', async () => {
    const before = process.env.TARIFF_INDEX_PATH;
    process.env.TARIFF_INDEX_PATH = '/nonexistent/tariff.sqlite';
    try {
      const never: TariffMcp = { lineCandidates: () => { throw new Error('spawned'); }, close: async () => {}, pid: () => null };
      expect(await lineTariffs(lines, never)).toEqual({ via: 'in-process', tariffs: [null, null] });
    } finally {
      if (before === undefined) delete process.env.TARIFF_INDEX_PATH;
      else process.env.TARIFF_INDEX_PATH = before;
    }
  });

  it('a fallback logs one line with the reason class and nothing of the line', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      await lineTariffs([specimenLines[towels]!], createTariffMcp({ command: 'tariff-mcp-not-installed' }));
      const said = spy.mock.calls.map((c) => c.join(' '));
      expect(said).toEqual(['tariff-mcp: fell back to in-process (spawn)']);
    } finally {
      spy.mockRestore();
    }
  });

  it('a tool error (this server has no index) closes the server', async () => {
    const mcp = createTariffMcp({ env: { TARIFF_INDEX_PATH: '/nonexistent/tariff.sqlite' } });
    expect(await lineTariffs(lines, mcp)).toEqual({ via: 'in-process', tariffs: inProcess(lines) });
    expect(mcp.pid()).toBeNull();
  }, 15_000);
});
