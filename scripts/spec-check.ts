// Spec check, run by the Kiro agents' hooks (.kiro/agents/*.json) and by hand: `bun scripts/spec-check.ts [spec]`.
// For each .kiro/specs/<spec>/tasks.md it prints the ticked and open task counts, and names every ticked task whose
// test file cannot be found (a path from the repo root or from its package, or a bare file name). It changes no
// source file and always exits 0: it is advice for the agent, the same rule as the spec-task-has-test hook.
// With `--hook <event>` it also appends one line per firing to docs/kiro-runs/hooks.log (SPEC_CHECK_LOG overrides),
// because kiro-cli keeps hook output out of its transcripts.
import { appendFileSync, existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';

const TEST = /`([^`\s]+\.(?:test|spec)\.tsx?)`/g;

export type Task = { n: string; ticked: boolean; tests: string[] };

/** The tasks of one tasks.md: number, tick and the test files named in the task and its sub-bullets. */
export function parseTasks(md: string): Task[] {
  const tasks: Task[] = [];
  for (const line of md.split('\n')) {
    const head = /^- \[( |x)\] (\d+)\./.exec(line);
    if (head) tasks.push({ n: head[2]!, ticked: head[1] === 'x', tests: [] });
    const t = tasks.at(-1);
    if (t) for (const m of line.matchAll(TEST)) if (!t.tests.includes(m[1]!)) t.tests.push(m[1]!);
  }
  return tasks;
}

/** The ticked tasks whose named tests are all missing. `exists` answers for a repo path or a bare file name. */
export function missingTests(tasks: Task[], exists: (f: string) => boolean): Task[] {
  return tasks.filter((t) => t.ticked && t.tests.length > 0 && !t.tests.some(exists));
}

/** Every file in the repo as a path from the root, skipping dependencies, builds and test output. */
function repoFiles(root: string, dir = '', out: string[] = []): string[] {
  for (const e of readdirSync(join(root, dir), { withFileTypes: true })) {
    if (['node_modules', '.next', '.git', 'test-results'].includes(e.name) || e.name.startsWith('.e2e-data')) continue;
    const p = dir ? `${dir}/${e.name}` : e.name;
    if (e.isDirectory()) repoFiles(root, p, out);
    else out.push(p);
  }
  return out;
}

if (import.meta.main) {
  const root = join(import.meta.dir, '..');
  const specsDir = join(root, '.kiro', 'specs');
  const args = process.argv.slice(2);
  const at = args.indexOf('--hook');
  const hook = at >= 0 ? args.splice(at, 2)[1] : undefined;
  const only = args[0];
  const names = readdirSync(specsDir).filter((s) => (!only || s === only) && existsSync(join(specsDir, s, 'tasks.md')));
  const files = repoFiles(root);
  // a spec names a test from the repo root, from its own package (`app/x.test.ts`) or by file name alone
  const exists = (f: string) => files.some((p) => p === f || p.endsWith(`/${f}`) || (!f.includes('/') && basename(p) === f));
  let problems = 0;
  for (const s of names.sort()) {
    const tasks = parseTasks(readFileSync(join(specsDir, s, 'tasks.md'), 'utf8'));
    const missing = missingTests(tasks, exists);
    problems += missing.length;
    console.log(`${s}: ${tasks.filter((t) => t.ticked).length} ticked, ${tasks.filter((t) => !t.ticked).length} open`);
    for (const t of missing) console.log(`  task ${t.n} is ticked but its test is missing: ${t.tests.join(', ')}`);
  }
  const summary = problems ? `spec check: ${problems} ticked task(s) without their test` : 'spec check: every ticked task names a test that exists';
  console.log(summary);
  if (hook) {
    const counts = names.map((s) => {
      const t = parseTasks(readFileSync(join(specsDir, s, 'tasks.md'), 'utf8'));
      return `${s} ${t.filter((x) => x.ticked).length}/${t.length}`;
    });
    appendFileSync(process.env.SPEC_CHECK_LOG || join(root, 'docs', 'kiro-runs', 'hooks.log'), `${new Date().toISOString()} ${hook}: ${summary} (${counts.join(', ')})\n`);
  }
}
