// Who wrote the lines in HEAD: `bun scripts/who-built-what.ts` prints the README's who-built-what table.
// Method: `git blame -w` on every tracked text file, then each line goes to one row.
//   Kiro: every line under .kiro/ (kiro-cli writes those files: steering, specs, hooks, agents), and every line still
//     standing from a commit whose subject starts with "kiro:" (the raw output of a kiro-cli agent run, committed as it
//     was written, before any fix).
//   Magic UI: apps/web/components/ui/ (installed from the Magic UI registry, then adapted by Claude Code).
//   Claude Code: every other line. Fixes to Kiro's output land in later commits, so they count here.
//   Not counted: generated or third-party data (the tariff and ruling snapshot, the fee-table source pages, specimen fixtures, recorded model
//   replies, snapshots, the lockfile) and the kiro-cli run transcripts in docs/kiro-runs/.
// git blame cannot tell a person's edit from an agent's: every commit carries the owner's git name, so no line is
// counted to the human. The human's part is the brief, the decisions and the approvals.
import { execFileSync } from 'node:child_process';

export type Row = 'kiro' | 'magic-ui' | 'claude';
export type Kind = 'code' | 'tests' | 'specs and steering' | 'docs';

const SKIP = /^(packages\/tariff-data\/data|packages\/duty-engine\/data\/sources|fixtures|packages\/notice-extract\/fixtures|packages\/notice-extract\/eval\/results|docs\/kiro-runs)\/|(^|\/)bun\.lock$|__snapshots__|\.(png|jpe?g|pdf|ico|woff2?|sqlite)$/;

/** Which row and kind a line of this file counts in, or null when the file is not counted. */
export function classify(file: string, kiroCommit: boolean): { row: Row; kind: Kind } | null {
  if (SKIP.test(file)) return null;
  if (file.startsWith('.kiro/')) return { row: 'kiro', kind: 'specs and steering' };
  const kind: Kind = /\.(test|spec)\.tsx?$/.test(file) || /^(e2e|test)\//.test(file) ? 'tests' : /\.md$/.test(file) || /^(docs|design)\//.test(file) ? 'docs' : 'code';
  if (file.startsWith('apps/web/components/ui/')) return { row: 'magic-ui', kind };
  return { row: kiroCommit ? 'kiro' : 'claude', kind };
}

function main() {
  const git = (...a: string[]) => execFileSync('git', a, { encoding: 'utf8', maxBuffer: 1 << 30 });
  const kiro = new Set(git('log', '--format=%H %s').trim().split('\n').filter((l) => l.slice(41).startsWith('kiro:')).map((l) => l.slice(0, 40)));
  const count: Record<Row, Record<Kind, number>> = {
    kiro: { code: 0, tests: 0, 'specs and steering': 0, docs: 0 },
    'magic-ui': { code: 0, tests: 0, 'specs and steering': 0, docs: 0 },
    claude: { code: 0, tests: 0, 'specs and steering': 0, docs: 0 },
  };
  for (const file of git('ls-files').trim().split('\n')) {
    if (SKIP.test(file)) continue;
    let out: string;
    try {
      out = git('blame', '--line-porcelain', '-w', '--', file);
    } catch {
      continue;
    }
    for (const line of out.split('\n')) {
      if (!/^[0-9a-f]{40} \d+ \d+/.test(line)) continue;
      const c = classify(file, kiro.has(line.slice(0, 40)));
      if (c) count[c.row][c.kind] += 1;
    }
  }
  const head = git('rev-parse', '--short', 'HEAD').trim();
  const total = (r: Row) => Object.values(count[r]).reduce((a, b) => a + b, 0);
  const all = total('kiro') + total('magic-ui') + total('claude');
  const name: Record<Row, string> = { kiro: 'Kiro (kiro-cli)', 'magic-ui': 'Magic UI (installed, adapted)', claude: 'Claude Code' };
  console.log(`Lines in HEAD ${head} by git blame (bun scripts/who-built-what.ts):\n`);
  console.log('| Who | Specs and steering | Code | Tests | Docs | Total | Share |');
  console.log('|---|---:|---:|---:|---:|---:|---:|');
  for (const r of ['kiro', 'claude', 'magic-ui'] as Row[]) {
    const c = count[r];
    console.log(`| ${name[r]} | ${c['specs and steering']} | ${c.code} | ${c.tests} | ${c.docs} | ${total(r)} | ${Math.round((total(r) / all) * 100)}% |`);
  }
  console.log('| Human | 0 | 0 | 0 | 0 | 0 | 0% |');
}

if (import.meta.main) main();
