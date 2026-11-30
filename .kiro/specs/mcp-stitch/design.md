# Design: mcp-stitch

## Layout
```
packages/tariff-data/
  package.json                    exports: "." -> src/query/index.ts, "./line" -> src/query/line.ts
  src/query/line.ts               new: htsCandidates, rulingsFor, goodsWords, aboutTheGoods, types (no sqlite import)
  src/query/line.bun.test.ts      new
packages/tariff-mcp/
  src/index.ts                    TOOL_NAMES gains line_candidates (last)
  src/tools/line-candidates.ts    new: schema + handler over the shared module
  src/server.ts                   registers the fifth tool; exits when stdin closes
  src/line-candidates.bun.test.ts new
  src/shutdown.bun.test.ts        new: the server exits on stdin close
apps/web/
  next.config.ts                  transpilePackages += '@notice-exorcist/tariff-data'
  package.json                    + @modelcontextprotocol/sdk, + zod
  lib/tariff.ts                   keeps openTariff, tariffIndexPath; re-exports the moved functions and types
  lib/tariff-mcp.ts               new: the MCP client, getTariffMcp(), lineTariffs()
  lib/tariff-mcp.test.ts          new
  lib/tariff-shared.test.ts       new: re-exports, import boundary
  components/LinePanel.tsx        source chips, new `via` prop
  components/LinePanel.test.tsx   new
e2e/mcp-stitch.spec.ts            new
design/DESIGN.md                  section 4 gains "Source chip"; section 6 gains a line
.kiro/settings/mcp.json           autoApprove += line_candidates
.kiro/steering/tech.md            tool list += line_candidates
.kiro/steering/structure.md       tool list += line_candidates
```
No file other than these changes, apart from the callers named in "Callers".

## Why this shape
Next runs on Node. The index code in `packages/tariff-data` runs on bun (`bun:sqlite`), and the web app reads the index with `node:sqlite`. Before this feature the two sides kept separate copies of the selection logic only because the web copy had to avoid `bun:sqlite`. The selection logic is SQL plus string rules and needs neither driver. So it moves to one driver-free module, and each runtime passes its own database object:

- bun side: the `line_candidates` tool passes the `bun:sqlite` index.
- Node side: the in-process fallback passes `node:sqlite`.

The web app gets the bun-side answer by spawning the server over stdio. That is the MCP boundary doing the one job Node cannot.

## 1. Shared module (`line.ts`)
```ts
export interface LineStatement { get(...params: never[]): unknown; all(...params: never[]): unknown[] }
export interface LineDb { prepare(sql: string): LineStatement }
```
Method-shorthand members keep both drivers assignable (parameter bivariance). The functions take `db: LineDb`.

Moved verbatim, with these edits only:
- `DatabaseSync` in signatures becomes `LineDb`.
- Each `.get(...) as X | undefined` becomes `as X | null | undefined`, and the code tests for a missing row with `!row` or `?? undefined`. `node:sqlite` returns `undefined` for no row and `bun:sqlite` returns `null`. Today's code compares with `undefined` only in `edition()` (`?.value`) and `byCode.get(code)` (`own?.general`, `rated?.general`): the `?.` forms already treat both as missing. Task 1 pins this with a test on both shapes.
- `normalize` stays a private copy inside `line.ts`. `packages/tariff-data/src/codes.ts` has the same rule, but it imports `./config`, which may read `import.meta.dir`. Importing it would make the module non-neutral. Task 1 checks `config.ts`; if it is neutral, `line.ts` may import `normalizeHts` and drop the copy. Otherwise the copy stays and a test asserts that both functions agree on a table of inputs.

`apps/web/lib/tariff.ts` after the move:
```ts
export { aboutTheGoods, goodsWords, htsCandidates, rulingsFor, type HtsCandidate, type RulingRef } from '@notice-exorcist/tariff-data/line';
// tariffIndexPath, openTariff unchanged (node:sqlite)
```
`DatabaseSync` satisfies `LineDb`, so the existing callers and `tariff.test.ts` compile and pass unchanged.

`packages/tariff-data/package.json`:
```json
"exports": { ".": "./src/query/index.ts", "./line": "./src/query/line.ts" }
```
`apps/web` compiles the TypeScript source through `transpilePackages`, as it does for `duty-engine` and `notice-extract`. A test fails if any file under `apps/web` imports `@notice-exorcist/tariff-data` without `/line`.

## 2. The tool (`tools/line-candidates.ts`)
```ts
const schema = z.object({
  hts: z.string().max(20).nullable().describe('The HTS code printed on the notice line, or null'),
  description: z.string().max(2000).nullable().describe('The goods description printed on the line, or null'),
});
handler: ({ hts, description }) => {
  const db = bunAsLineDb(getDb());          // { prepare: (sql) => getDb().query(sql) }
  const q = { hts, description };
  return ok({ candidates: htsCandidates(db, q), rulings: rulingsFor(db, q) });
}
```
- `bunAsLineDb` maps `prepare` to `Database.query`, which caches the compiled statement, so repeated calls do not allocate new statements. The adapter lives in the tool file, is four lines, and holds no logic.
- The result has exactly two keys. There is no `notice` field; the description carries the "candidates, not a classification" sentence, as `lookup_tariff` and `search_rulings` do, followed by `QUOTE_FIGURES`.
- Both keys of the input are required, so a caller cannot forget one. `null` is a value.
- A description over 2000 characters is a tool error (so the web falls back and still gets the full text matched). Notice descriptions are short; the limit only stops abuse.
- Registered by the existing loop in `createServer()` once `TOOL_NAMES` and `TOOLS` have the fifth entry. The `Record<ToolName, ...>` type fails to compile until both are updated.

### Shutdown on stdin close
`main()` in `server.ts` adds `process.stdin.on('end', stop)` and `process.stdin.on('close', stop)`, with the same `stop` as the signals. The stdio transport reads stdin but does not exit on EOF by itself under bun. The web client's `transport.close()` ends stdin and then sends `SIGTERM`; the stdin hook makes the server leave even if the signal never arrives (parent killed with `SIGKILL`).

## 3. The web client (`lib/tariff-mcp.ts`)
```ts
export type Via = 'tariff-mcp' | 'in-process';
export type LineQuery = { hts: string | null; description: string | null };
export type LineTariffs = { via: Via; tariffs: LineTariff[] };

export type TariffMcpOptions = { command?: string; args?: string[]; cwd?: string; env?: Record<string, string>; connectTimeoutMs?: number; callTimeoutMs?: number };
export interface TariffMcp { lineCandidates(q: LineQuery): Promise<{ candidates: HtsCandidate[]; rulings: RulingRef[] }>; close(): Promise<void>; pid(): number | null }

export function createTariffMcp(opts?: TariffMcpOptions): TariffMcp;   // one instance = one lazily spawned child
export function getTariffMcp(): TariffMcp;                              // the globalThis singleton
export async function lineTariffs(lines: LineQuery[], client?: TariffMcp): Promise<LineTariffs>;
```

### Process lifecycle
State of one instance: `{ client, transport } | null` and a `connecting: Promise` while a spawn is in flight.
1. `lineCandidates` calls `ensure()`. If `connecting` is set it awaits it; else it creates `new StdioClientTransport({ command, args, cwd, env, stderr: 'inherit' })` and `new Client({ name: 'notice-exorcist-web', version: '0.0.0' })`, and awaits `client.connect(transport, { timeout: connectTimeoutMs })`. Concurrent callers share the one promise.
2. Defaults: `command: 'bun'`, `args: ['run', 'packages/tariff-mcp/src/server.ts']`, `cwd: repoRoot()` (from `lib/db.ts`). The values are constants in one place. A test reads `.kiro/settings/mcp.json` and asserts they are equal, so the two cannot drift.
3. `env`: `{ TARIFF_INDEX_PATH }` only when `process.env.TARIFF_INDEX_PATH` is set. The SDK merges it with its default safe environment (`PATH`, `HOME` and similar), which is enough for `bun` to start. Nothing else from the Next environment (keys, `NOTICE_DATA_DIR`, `NODE_OPTIONS`) reaches the child. This also keeps the `e2e/offline.cjs` guard out of the child, which needs no network.
4. The call is `client.callTool({ name: 'line_candidates', arguments: q }, undefined, { timeout: callTimeoutMs })`. Defaults 5000 ms to connect, 3000 ms per call. A cold `bun` start is a few hundred ms. A missing `bun` fails at once with `ENOENT`, so a machine without bun pays no timeout; only a hung server costs one.
5. The result is checked, in order: not `isError`, has `structuredContent`, parses with the Zod schema below. Anything else is a failure.
```ts
const candidate = z.object({ code: z.string(), description: z.string(), rate: z.string(), source: z.string(), edition: z.string(), printed: z.boolean() });
const ruling = z.object({ number: z.string(), date: z.string(), title: z.string(), url: z.string() });
const result = z.object({ candidates: z.array(candidate), rulings: z.array(ruling) });
```
Zod strips unknown keys, so a server that adds a field cannot leak it into the page. The values are used as returned. The web code never rewrites a rate, a code or a date.

### Failure
`fail(instance, reason)` runs on any of: connect rejection or timeout, call rejection or timeout, `isError`, validation failure.
1. If the state still holds the client that failed (identity check), set state to `null`. A newer client is never touched (R5.4).
2. `await client.close()` (the transport ends stdin, sends `SIGTERM`, and escalates to `SIGKILL` after the SDK's grace period), ignoring errors from the close itself.
3. Log one stderr line, `tariff-mcp: fell back to in-process (<reason>)`, with reason class only.
4. Rethrow a small `TariffMcpError(reason)`, which `lineTariffs` catches.

A connect timeout also closes the transport, so a child that never answered does not stay alive. The test checks the pid is gone with `process.kill(pid, 0)`.

### Shutdown
On first `getTariffMcp()`, register once (guarded by a flag on `globalThis`) `process.once('exit')`, `SIGINT`, `SIGTERM` and `beforeExit` handlers that close the child. On `exit` only synchronous work runs, so that handler calls `transport.close()` without awaiting and, if a pid is known, `process.kill(pid, 'SIGTERM')` in a try block. The server's stdin hook (section 2) is the second line of defence. `SIGINT` and `SIGTERM` handlers re-raise the signal after closing when no other handler exists, so Next's own shutdown is not swallowed.

### globalThis
```ts
const KEY = Symbol.for('notice-exorcist.tariff-mcp');
const g = globalThis as { [KEY]?: TariffMcp };
export const getTariffMcp = () => (g[KEY] ??= createTariffMcp());
```
`Symbol.for` survives a module reload in dev, because the registry is process-wide. The reloaded module finds the same instance and its child.

### `lineTariffs`
```ts
export async function lineTariffs(lines, client = getTariffMcp()) {
  if (!existsSync(tariffIndexPath())) return { via: 'in-process', tariffs: lines.map(() => null) };   // R5.6: no spawn
  try {
    const tariffs = await Promise.all(lines.map((l) => client.lineCandidates(l)));
    return { via: 'tariff-mcp', tariffs };
  } catch (e) {
    return { via: 'in-process', tariffs: inProcess(lines) };
  }
}
```
- `inProcess(lines)` is today's `tariffFor` from `drafts.ts`: `openTariff()`, `htsCandidates` and `rulingsFor` per line, `db.close()` in `finally`, nulls when the index is not built.
- The calls on one request run in parallel over the one process; MCP multiplexes requests. If any rejects, the whole request is redone in-process (R5.5), so `via` is true for every entry. A late failure of a parallel call after another succeeded does not matter: the successful results are dropped.
- The existence check is a `statSync` and is cheap. It exists so a machine without an index does not spawn a server on every page view only to get a tool error that closes it again.

### Callers
- `drafts.ts`: `tariffFor` is deleted; `ensureDraft` does `const { tariffs } = await lineTariffs(v.assessment!.lines)` and passes `tariffs` to `buildDraft`. `via` is dropped there. `ensureDraft` is already `async`.
- `app/notices/[id]/page.tsx`: `const { via, tariffs } = line ? await lineTariffs([line]) : { via: 'in-process', tariffs: [null] }`; passes `tariff={tariffs[0]}` and `via` to `LinePanel`. The page is already an async server component with `force-dynamic`.
- The draft hash: `buildDraft` receives candidates and rulings that are equal on both paths (R2.3), so the content and hash are equal (R6.3). A test hashes both.

## 4. The source chip
`LinePanel` gets one new prop, `via: 'tariff-mcp' | 'in-process'`, and renders a `SourceChip` (a small function in the same file) beside each of the two section labels:
```tsx
<div className="flex items-center gap-2"><Label>Candidate HTS codes</Label><SourceChip via={via} what="HTS candidates" /></div>
```
The chip is rendered only when `tariff !== null`.

```tsx
function SourceChip({ via, what }: { via: Via; what: string }) {
  const mcp = via === 'tariff-mcp';
  return (
    <span data-testid="source-chip" data-via={via}
      className={`inline-flex items-center rounded-xs px-1.5 text-[11px] leading-4 font-semibold ${mcp ? 'bg-accent-50 text-accent' : 'bg-surface-muted text-text-secondary'}`}>
      <span className="sr-only">{`${what} looked up ${mcp ? 'via tariff-mcp' : 'in-process'}`}</span>
      <span aria-hidden="true">{mcp ? 'via tariff-mcp' : 'in-process'}</span>
    </span>
  );
}
```
(Shown to fix the class names and the structure; the build writes the final code.) The sr-only span carries the whole sentence ("HTS candidates looked up via tariff-mcp") and the visible span is `aria-hidden`, so a screen reader hears the sentence once. The sentence and the visible label are built from the same `via` value, so they cannot disagree.

### Colour and contrast
- `bg-accent-50 text-accent` and `bg-surface-muted text-text-secondary` are utility classes on tokens the séance already swaps (`design/DESIGN.md` 3.2: `accent-50` to `seance-accent-50`, `accent` to `seance-accent`, `surface-muted` to `seance-surface-muted`). The chip adds no token and no `seance:` class. It uses the same pair as the existing USITC chip, so it follows the theme the same way.
- Light: `accent` on `accent-50` is about 5.4:1 and `text-secondary` on `surface-muted` about 7.4:1. Séance: DESIGN.md 2.1 gives `seance-accent` on `seance-accent-50` as 6.7 and `text-secondary` on `seance-surface-muted` as 10.3. These are the figures to write into DESIGN.md section 4 after the test computes them (task 8), not before.
- The chip has its own opaque fill, so the fog and the mist behind the panel cannot lower its contrast, the same as the existing chips.
- It is 11px type like the `tariff` provenance chip. It is not interactive, so the 44px target rule does not apply, and it has no hover state.

### Layout
Both labels become a flex row (`gap-2`) holding the label and the chip. At 390 wide the label is short and the chip is 80px at most, so the row fits on one line. The Playwright test measures overflow with the helpers in `e2e/helpers.ts`.

### The one-accent rule
`DESIGN.md` 2.1 allows accent for "links, selection, focus ring, chart series, citation chips". The source chip is a citation-style chip (it says where the citation came from), so it fits the "citation chips" use and needs no new exception. Task 8 states this in section 4. The `in-process` chip uses no accent, so the accent never marks a result that did not come over MCP.

## 5. Docs
The wording below is the contract for `test/writeup.test.ts`. README and DEVPOST both contain these exact phrases:
- `calls tariff-mcp over MCP`
- `falls back to reading the index in-process`
- `shows which one ran`
- `five tools`
and both name `line_candidates`. README's package line becomes:
> `packages/tariff-mcp`: a stdio MCP server on the MCP TypeScript SDK with five tools (`lookup_tariff`, `search_rulings`, `calculate_duty`, `explain_rate`, `line_candidates`) over the tariff index and the duty engine. The web app calls tariff-mcp over MCP, with one server process spawned under bun and reused, for the HTS candidates and CROSS rulings of a notice line. It falls back to reading the index in-process (`node:sqlite`) if the server cannot be spawned or does not answer, and the line panel shows which one ran. Duty and fee figures never go through MCP: they come only from `duty-engine`.

DEVPOST's MCP bullet gets the same facts, keeps "`calculate_duty` always asks for approval" and drops "The web app reads the same index directly and does not call it."

`test/writeup.test.ts` changes:
- replaces `not.toMatch(/(product|app) (also )?calls .../)` with `not.toMatch(/does not call it/)`, `not.toMatch(/reads the same index directly/)`, and a check that no sentence ties the web app to `calculate_duty`;
- adds the four phrases above for both files, and `line_candidates`;
- keeps the other guards. The spec-name and task-count checks pick up `mcp-stitch` from `.kiro/specs/*/tasks.md`; README's "Twelve features" and the tick counts are updated in the same task.

## 6. Docker
No Dockerfile change is expected. `COPY . .` brings `packages/tariff-mcp/src`, `bun` is installed globally in `base`, the index is built in `base`, and the app stage runs `bun run start` from `/app`, which is `repoRoot()`. The task verifies this with the Docker flow check rather than assuming it (`e2e/served.docker.ts`) and with a static check in `test/docker.test.ts` that the Dockerfile installs `bun` and copies the `tariff-mcp` manifest. `bun.lock` changes with the two new `apps/web` dependencies; the task regenerates it with `bun install`.

## 7. Decisions and open points
1. **Whole-request fallback.** A mixed result would make `via` untrue for part of a request. The cost is one wasted MCP round for the lines that succeeded. Chosen for honesty of the chip.
2. **Any tool error closes the client**, as specified. The one common tool error, an unbuilt index, never happens on this path because `lineTariffs` checks the file first. A bad input is not possible from the web (the query comes from the engine's line types) except a description over 2000 characters; that falls back, correctly.
3. **No back-off.** After a failure the next request tries to spawn again. On a machine without `bun` that costs one instant `ENOENT` per request. On a machine where the server hangs it costs up to the connect timeout per request. A cool-down is not specified and is not built. If it proves needed it goes in `fail()` and `ensure()` and keeps `via` truthful.
4. **Timeouts** (5000 ms connect, 3000 ms per call) are defaults chosen to cover a cold `bun` start with margin and to keep a hung server from stalling a page render for long. They are options on `createTariffMcp`, not environment variables.
5. **Dependencies.** `apps/web` declares `@modelcontextprotocol/sdk` at the version `packages/tariff-mcp` pins (1.32.2) and `zod` at `^4.6.7`. Both are already in the lockfile through other workspaces; the web package must declare what it imports. There is no standard-library MCP client.
6. **Bundling.** Next externalizes plain `node_modules` packages on the server by default. If `next build` or `next dev` fails to resolve the SDK subpaths (`@modelcontextprotocol/sdk/client/index.js`, `.../client/stdio.js`), add `serverExternalPackages: ['@modelcontextprotocol/sdk']`. Task 6 runs `bun run build` to find out.
7. **`apps/web` typecheck** pulls `line.ts` in through `transpilePackages`. It has no driver and no bun types, so it checks under Node types; `tsc -p packages/tariff-data` checks it under bun types. Both are in root `typecheck`.
8. **Old spec text.** `tariff-mcp` R1.2 and R9.1 say "four tools". They are superseded here and left as written.
9. **Not done:** a UI or API switch to force one path, a health endpoint, persistent MCP sessions across Next restarts, and calling `lookup_tariff`/`calculate_duty` from the web.

## Testing
- `[bun]` `packages/tariff-data/src/query/line.bun.test.ts`: the moved functions against the real bun:sqlite index and a tmp index built from `src/build/schema.sql` (same data as `apps/web/lib/tariff.test.ts`): printed code first, walk to the 8-digit rate, towels do not cite an exfoliating cloth. A fake database object whose `get` returns `null` and another returning `undefined` give the same output. A source scan fails on a sqlite driver, `node:`, `Bun`, `process` or `import.meta` in `line.ts`.
- `[unit]` `apps/web/lib/tariff-shared.test.ts` (Vitest, Node): `@notice-exorcist/tariff-data/line` loads under Node; `tariff.ts` re-exports the same function objects; no file in `apps/web` imports the tariff-data root.
- `[bun]` `packages/tariff-mcp/src/line-candidates.bun.test.ts` over stdio with the real index: result equals the shared module on the same index for a table of line queries; exactly two keys; both-null returns empty lists; a bad type is `isError` naming the field; a missing index is `isError` naming `TARIFF_INDEX_PATH`; the description contains the quote-every-figure sentence. `server.bun.test.ts` and `src/index.test.ts` list five tools. `boundary.bun.test.ts` checks `line_candidates` is in `mcp.json` `autoApprove` and `calculate_duty` is not, and scans the new tool file.
- `[bun]` `packages/tariff-mcp/src/shutdown.bun.test.ts`: spawn the server, close its stdin, expect exit within 2 s.
- `[integration]` `apps/web/lib/tariff-mcp.test.ts` (Vitest, Node, real server): for every line of the three specimens (from `fixtures/specimens/*.fields.json`), the MCP result equals `htsCandidates`/`rulingsFor` on `openTariff()`; ten calls, one pid; `close()` ends the pid; concurrent first calls spawn once; a second module instance finds the `globalThis` client; `mcp.json` command and args equal the client defaults; the draft built from MCP results has the same hash as the in-process one.
- `[unit]` same file, fallbacks: command `definitely-not-a-command-xyz` gives `via: 'in-process'` and the in-process tariffs; a server that reads stdin and never answers (`bun -e` or `node -e` one-liner) with `connectTimeoutMs: 300` gives the same and its pid is gone; a stub client that returns `isError` gives the same; a stub whose result misses `rulings` gives the same; one failing line of three makes all three in-process; after a failure a good client spawns again; a missing index returns nulls and never spawns.
- `[component]` `apps/web/components/LinePanel.test.tsx`: both chip labels and their screen-reader text, in both sections; the accent classes for `tariff-mcp`, the neutral classes for `in-process`; no chip with `tariff={null}`; a chip on an empty result.
- `[unit]` `apps/web/app/a11y-contrast.test.ts` (new cases; existing ones untouched): the chip pairs are at least 4.5:1 in light and in the séance.
- `[e2e]` `e2e/mcp-stitch.spec.ts`: Form 29 specimen, the line panel chip reads `via tariff-mcp` at 1440 and 390, a screenshot of each in `test-results/mcp-stitch/`, no `console` error and no `pageerror`. `e2e/a11y.spec.ts` (unchanged) runs axe over the notice view with the chip present.
- Docker: `e2e/served.docker.ts` gains the chip assertion; `test/docker.test.ts` gains the static checks.
- Expected figures in tests come from the in-process path or hand-worked literals, never from the code under test.
