import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// F25 (.kiro/specs/kiro-run-evidence): committed transcripts of real kiro-cli runs. This test reads files only;
// it never runs kiro-cli and cannot judge whether a transcript is unedited (that rests on the index, R4 and R7.8).
const root = join(import.meta.dirname, '..');
const read = (f: string) => readFileSync(join(root, f), 'utf8');
const section = (text: string, from: string, to?: string) => text.slice(text.indexOf(from), to ? text.indexOf(to) : undefined);

const DIR = 'docs/kiro-runs';
const MCP = `${DIR}/01-mcp-lookup-and-duty.txt`;
const MCP_EVENTS = `${DIR}/01-mcp-lookup-and-duty.jsonl`;
const SPEC = `${DIR}/02-spec-run.txt`;
const HOOK = `${DIR}/03-hook-engine-property-tests.txt`;
const INDEX = `${DIR}/README.md`;
const RUNS = [MCP, MCP_EVENTS, SPEC, HOOK];

type Event = { type: string; data?: { status?: string; update?: Record<string, unknown> & { sessionUpdate?: string } } };

describe('docs/kiro-runs transcripts (F25)', () => {
  it.each([...RUNS, INDEX])('%s exists and is not empty', (f) => {
    expect(existsSync(join(root, f)), f).toBe(true);
    expect(statSync(join(root, f)).size).toBeGreaterThan(0);
  });

  it('the index links every transcript, says they are unedited, and gives the date and the commands', () => {
    const index = read(INDEX);
    for (const f of RUNS) expect(index).toContain(`](${f.split('/').at(-1)})`);
    expect(index).toMatch(/unedited/i);
    expect(index).toContain('2026-11-30');
    expect(index).toContain('kiro-cli chat --no-interactive --require-mcp-startup --trust-tools=@tariff-mcp/lookup_tariff,@tariff-mcp/calculate_duty');
    expect(index).toContain('kiro-cli chat --no-interactive --trust-tools=fs_read,fs_write');
    // the engine-property-tests hook names this command; its transcript holds only the Vitest summary
    expect(index).toContain('bunx vitest run packages/duty-engine > docs/kiro-runs/03-hook-engine-property-tests.txt 2>&1');
  });

  it('the MCP transcript shows Kiro calling lookup_tariff and calculate_duty on tariff-mcp', () => {
    const t = read(MCP);
    expect(t).toContain('[tool] Running: @tariff-mcp/lookup_tariff');
    expect(t).toContain('[tool] Running: @tariff-mcp/calculate_duty');
    expect(t).toMatch(/lookup_tariff[\s\S]*calculate_duty/);
  });

  it('the MCP events record both calls to the tariff-mcp server with their inputs and the server results', () => {
    const events = read(MCP_EVENTS)
      .split('\n')
      .filter((l) => l.trim() !== '')
      .map((l) => JSON.parse(l) as Event);
    const update = (kind: string) => events.map((e) => e.data?.update).filter((u) => u?.sessionUpdate === kind);

    const calls = update('tool_call').map((u) => ({ ...(u!._meta as { kiro: object }).kiro, input: u!.rawInput }));
    expect(calls).toMatchObject([
      { mcpServerName: 'tariff-mcp', toolName: 'lookup_tariff', input: { htsCode: '6109.10.00.12' } },
      { mcpServerName: 'tariff-mcp', toolName: 'calculate_duty', input: { htsCode: '6109.10.00.12', enteredValue: '1000.00' } },
    ]);

    const results = update('tool_call_update')
      .filter((u) => u!.status === 'completed')
      .map((u) => {
        const out = u!.rawOutput as { items: { Json: { content: { text: string }[] } }[] };
        return { title: u!.title, result: JSON.parse(out.items[0]!.Json.content[0]!.text) };
      });
    expect(results).toHaveLength(2);
    const byTool = Object.fromEntries(results.map((r) => [String(r.title).split('/').at(-1), r.result]));
    expect(byTool.lookup_tariff).toMatchObject({ status: 'ok', code: '6109.10.00.12', general: '16.5%', prov: { kind: 'tariff' } });
    expect(byTool.calculate_duty).toMatchObject({ status: 'ok', duty: { value: '165.00', prov: { kind: 'computed', formulaId: 'line.ad_valorem' } } });

    expect(events.at(-1)).toMatchObject({ type: 'runFinished', data: { status: 'success' } });
  });

  it('the spec run wrote the three kiro-run-evidence files with the file tools only', () => {
    const t = read(SPEC);
    for (const f of ['requirements.md', 'design.md', 'tasks.md']) {
      expect(t).toContain(`[tool] Creating ${f}`);
      expect(existsSync(join(root, '.kiro/specs/kiro-run-evidence', f)), f).toBe(true);
    }
    // its one shell command was refused: only fs_read and fs_write were trusted
    expect(t).toContain('[denied] tool permission approval is not supported in non-interactive mode');
  });

  it('the hook transcript is the passing Vitest summary of the command the engine-property-tests hook names', () => {
    const hook = JSON.parse(read('.kiro/hooks/engine-property-tests.kiro.hook')) as { then: { prompt: string } };
    expect(hook.then.prompt).toContain('bunx vitest run packages/duty-engine');
    const t = read(HOOK);
    expect(t).toMatch(/Test Files\s+\d+ passed \(\d+\)/);
    expect(t).toMatch(/Tests\s+\d+ passed \(\d+\)/);
    expect(t).not.toMatch(/fail/i);
  });
});

describe('links to docs/kiro-runs/ (F25 R6)', () => {
  it('README.md links to it in "Built with Kiro"', () => {
    expect(section(read('README.md'), '## Built with Kiro', '## Specimens')).toContain('](docs/kiro-runs/)');
  });

  it('docs/DEVPOST.md links to it in "How we used Kiro"', () => {
    // DEVPOST.md sits in docs/, so the link is relative to it
    expect(section(read('docs/DEVPOST.md'), '## How we used Kiro')).toContain('[docs/kiro-runs/](https://github.com/chrisbuildsonline/notice-exorcist/tree/main/docs/kiro-runs)');
  });
});
