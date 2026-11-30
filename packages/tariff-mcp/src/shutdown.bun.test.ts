import { describe, expect, test } from 'bun:test';
import { spawn } from 'node:child_process';
import { mcpEntry, repoRoot } from './harness.bun.test';

// F26 (.kiro/specs/mcp-stitch R3.4): the web app spawns this server, so it must leave when its parent goes away.

const INIT = `${JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't', version: '0' } } })}\n`;

/** Spawns the server as .kiro/settings/mcp.json does and waits for its answer to `initialize`. */
async function started() {
  const { command, args } = mcpEntry();
  const child = spawn(command, args, { cwd: repoRoot, stdio: ['pipe', 'pipe', 'ignore'] });
  const answered = new Promise((r) => child.stdout.once('data', r));
  child.stdin.write(INIT);
  await answered;
  const exited = new Promise<{ code: number | null; signal: string | null }>((r) => child.once('exit', (code, signal) => r({ code, signal })));
  const within = (ms: number) => Promise.race([exited, new Promise<'alive'>((r) => setTimeout(() => r('alive'), ms))]);
  return { child, within };
}

describe('tariff-mcp shutdown', () => {
  test('exits within 2 s when its stdin closes, with no signal sent', async () => {
    const { child, within } = await started();
    child.stdin.end();
    const r = await within(2_000);
    if (r === 'alive') child.kill('SIGKILL');
    expect(r).toEqual({ code: 0, signal: null });
  }, 10_000);

  test('exits within 2 s on SIGTERM', async () => {
    const { child, within } = await started();
    child.kill('SIGTERM');
    const r = await within(2_000);
    if (r === 'alive') child.kill('SIGKILL');
    expect(r).not.toBe('alive');
  }, 10_000);
});
