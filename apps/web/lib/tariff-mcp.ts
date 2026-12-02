import { existsSync } from 'node:fs';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { z } from 'zod';
import { repoRoot } from './db';
import type { LineTariff } from './draft-builder';
import { type HtsCandidate, htsCandidates, type LineQuery, openTariff, type RulingRef, rulingsFor, tariffIndexPath } from './tariff';

/**
 * The web app's MCP client for tariff-mcp (F26, .kiro/specs/mcp-stitch). Next runs on Node and cannot load bun:sqlite,
 * so the Next server spawns the tariff-mcp server under bun and asks it, over MCP on stdio, for the HTS candidates and
 * CROSS rulings of a notice line (`line_candidates`). One lazily spawned process per Next server, reused for every
 * request. When it cannot answer, the lookup runs in-process (node:sqlite, the same selection code) and says so.
 * Duty and fee figures never come through here: only duty-engine computes them.
 */

/** The same command as .kiro/settings/mcp.json, so the web app and Kiro run the one server. */
export const TARIFF_MCP_SERVER = { command: 'bun', args: ['run', 'packages/tariff-mcp/src/server.ts'] };

export type Via = 'tariff-mcp' | 'in-process';
export type LineTariffs = { via: Via; tariffs: LineTariff[] };
export type TariffMcpOptions = { command?: string; args?: string[]; cwd?: string; env?: Record<string, string>; connectTimeoutMs?: number; callTimeoutMs?: number };
export interface TariffMcp {
  lineCandidates(q: LineQuery): Promise<{ candidates: HtsCandidate[]; rulings: RulingRef[] }>;
  close(): Promise<void>;
  /** The live server's pid, or null when none is running. */
  pid(): number | null;
}

const candidate = z.object({ code: z.string(), description: z.string(), heading: z.string().optional(), rate: z.string(), source: z.string(), edition: z.string(), printed: z.boolean() });
const ruling = z.object({ number: z.string(), date: z.string(), title: z.string(), url: z.string() });
const result = z.object({ candidates: z.array(candidate), rulings: z.array(ruling) });

type Reason = 'spawn' | 'timeout' | 'tool-error' | 'invalid-result';
export class TariffMcpError extends Error {
  constructor(readonly reason: Reason) {
    super(`tariff-mcp failed (${reason})`);
    this.name = 'TariffMcpError';
  }
}

const isTimeout = (e: unknown) => e instanceof Error && /timed out|timeout/i.test(e.message);

/** One instance owns at most one child process, spawned on the first lookup and reused until it fails or is closed. */
export function createTariffMcp(opts: TariffMcpOptions = {}): TariffMcp {
  const { command = TARIFF_MCP_SERVER.command, args = TARIFF_MCP_SERVER.args, connectTimeoutMs = 5_000, callTimeoutMs = 3_000 } = opts;
  type Live = { client: Client; transport: StdioClientTransport };
  let state: Promise<Live> | null = null;
  let live: Live | null = null;

  /** Closes `which` if it is still the current one; a newer client is never touched (R5.4). */
  async function drop(which: Promise<Live>, reason: Reason | null) {
    if (state === which) {
      state = null;
      live = null;
    }
    const l = await which.catch(() => null);
    await l?.client.close().catch(() => {});
    if (reason) console.error(`tariff-mcp: fell back to in-process (${reason})`);
  }

  function ensure(): Promise<Live> {
    if (state) return state;
    const transport = new StdioClientTransport({
      command,
      args,
      cwd: opts.cwd ?? repoRoot(),
      // only the index path; the SDK adds its safe default environment (PATH, HOME, ...), nothing else of ours
      env: opts.env ?? (process.env.TARIFF_INDEX_PATH ? { TARIFF_INDEX_PATH: process.env.TARIFF_INDEX_PATH } : {}),
      stderr: 'inherit',
    });
    const client = new Client({ name: 'notice-exorcist-web', version: '0.0.0' });
    const p: Promise<Live> = client.connect(transport, { timeout: connectTimeoutMs }).then(
      () => {
        if (state === p) live = { client, transport };
        // the child died: the next lookup spawns a new one
        client.onclose = () => {
          if (state === p) {
            state = null;
            live = null;
          }
        };
        return { client, transport };
      },
      async (e: unknown) => {
        if (state === p) state = null;
        await transport.close().catch(() => {});
        throw new TariffMcpError(isTimeout(e) ? 'timeout' : 'spawn');
      },
    );
    state = p;
    return p;
  }

  return {
    async lineCandidates(q) {
      const p = ensure();
      let l: Live;
      try {
        l = await p;
      } catch (e) {
        await drop(p, e instanceof TariffMcpError ? e.reason : 'spawn');
        throw e;
      }
      let reason: Reason | null = null;
      try {
        const r = await l.client.callTool({ name: 'line_candidates', arguments: { hts: q.hts, description: q.description } }, undefined, { timeout: callTimeoutMs });
        if (r.isError) reason = 'tool-error';
        else {
          const parsed = result.safeParse(r.structuredContent);
          if (parsed.success) return parsed.data;
          reason = 'invalid-result';
        }
      } catch (e) {
        reason = isTimeout(e) ? 'timeout' : 'spawn';
      }
      await drop(p, reason);
      throw new TariffMcpError(reason);
    },
    async close() {
      if (state) await drop(state, null);
    },
    pid: () => live?.transport.pid ?? null,
  };
}

const KEY = Symbol.for('notice-exorcist.tariff-mcp');
const g = globalThis as { [KEY]?: TariffMcp };

/** The one client of this Next server, kept on globalThis so a dev reload finds the running process. */
export function getTariffMcp(): TariffMcp {
  if (!g[KEY]) {
    const mcp = createTariffMcp();
    g[KEY] = mcp;
    // close the child with the Next process; on `exit` only synchronous work runs, so signal the pid directly
    const kill = () => {
      const pid = mcp.pid();
      if (pid) {
        try {
          process.kill(pid, 'SIGTERM');
        } catch {}
      }
    };
    process.once('exit', kill);
    process.once('beforeExit', () => void mcp.close());
    for (const sig of ['SIGINT', 'SIGTERM'] as const) {
      process.once(sig, () => {
        kill();
        // re-raise when nobody else handles it, so Next's own shutdown is never swallowed
        if (process.listenerCount(sig) === 0) process.kill(process.pid, sig);
      });
    }
  }
  return g[KEY];
}

/** Today's in-process lookup: node:sqlite and the shared selection code, nulls when the index is not built. */
function inProcess(lines: LineQuery[]): LineTariff[] {
  const db = openTariff();
  if (!db) return lines.map(() => null);
  try {
    return lines.map((l) => ({ candidates: htsCandidates(db, l), rulings: rulingsFor(db, l) }));
  } finally {
    db.close();
  }
}

/**
 * The HTS candidates and CROSS rulings for each line, from tariff-mcp, or all of them in-process when any line fails
 * there, so `via` is true for every entry. No index: no spawn, nulls, as before.
 */
export async function lineTariffs(lines: LineQuery[], client?: TariffMcp): Promise<LineTariffs> {
  if (!existsSync(/* turbopackIgnore: true */ tariffIndexPath())) return { via: 'in-process', tariffs: lines.map(() => null) };
  const mcp = client ?? getTariffMcp();
  try {
    const tariffs = await Promise.all(lines.map((l) => mcp.lineCandidates(l)));
    return { via: 'tariff-mcp', tariffs };
  } catch {
    return { via: 'in-process', tariffs: inProcess(lines) };
  }
}
