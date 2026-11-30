# Requirements: mcp-stitch

Packages: `packages/tariff-data`, `packages/tariff-mcp`, `apps/web`. The stitch is real: the Next.js server gets the HTS candidates and CROSS rulings for a notice line by calling tariff-mcp over MCP, and keeps reading the index in-process as the fallback. The line panel shows which one ran.

## Status: planned
Today `apps/web/lib/tariff.ts` reads the tariff index in-process with `node:sqlite` (`htsCandidates`, `rulingsFor`) and never calls tariff-mcp, which is a development tool for Kiro. The README and `docs/DEVPOST.md` say so, and `test/writeup.test.ts` guards that wording. This spec reverses it. Next runs on Node, so the web app cannot import `bun:sqlite`; the MCP boundary, with the server spawned under bun, is how it reaches the bun-side index code.

This spec changes where candidates and rulings are looked up. It changes no duty or fee figure, no selection rule, no draft text and no approval rule.

It supersedes two statements in `tariff-mcp`: R1.2 ("exactly four tools") and R9.1 ("list exactly four tools") become five tools (R3 below). The `tariff-mcp` spec files are not edited.

## Terms
- **Index**: the SQLite FTS5 file built by `packages/tariff-data` (`data:build`). Path from `TARIFF_INDEX_PATH`, default `packages/tariff-data/.cache/tariff.sqlite`.
- **Line query**: `{ hts: string | null, description: string | null }`, the printed HTS code and goods description of one notice line.
- **Line tariff**: `{ candidates: HtsCandidate[], rulings: RulingRef[] }` for one line, or `null` when the index is not built. The types are those in `apps/web/lib/tariff.ts` today and `LineTariff` in `lib/draft-builder.ts`.
- **Shared module**: `packages/tariff-data/src/query/line.ts`, exported as `@notice-exorcist/tariff-data/line`.
- **Database object**: any object with `prepare(sql)` returning a statement with `get(...params)` and `all(...params)`. `node:sqlite` `DatabaseSync` and `bun:sqlite` `Database` both qualify.
- **MCP path**: the web client calls `line_candidates` on a tariff-mcp child process.
- **In-process path**: `openTariff()` (`node:sqlite`) and the shared module, as today.
- **Via**: `tariff-mcp` when the MCP path answered, `in-process` when the in-process path produced the result.
- **Source chip**: the small pill in the line panel that shows the via value (R7).

## Requirements

### R1. Shared selection logic
1. THE functions `htsCandidates`, `rulingsFor`, `goodsWords` and `aboutTheGoods`, with their helpers (`normalize`, `fts`, `andThenOr`, `described`, `edition`, `NOT_GOODS`, `fold`) and the types `HtsCandidate` and `RulingRef`, SHALL move from `apps/web/lib/tariff.ts` to `packages/tariff-data/src/query/line.ts`. Their behavior, SQL, limits and ordering SHALL NOT change.
2. THE shared module SHALL import no sqlite driver (`bun:sqlite`, `node:sqlite`, `better-sqlite3`), no `node:` module and nothing that reads `import.meta.dir`, `process` or `Bun`. It SHALL take a database object (Terms) as its first argument and SHALL declare that shape as a type in the module.
3. THE shared module SHALL treat a missing row as either `undefined` (node:sqlite) or `null` (bun:sqlite) and give the same result for both.
4. `packages/tariff-data/package.json` SHALL export the subpath `@notice-exorcist/tariff-data/line`, and keep the root export as it is. `apps/web` SHALL import only this subpath from `tariff-data`, never the root (which imports `bun:sqlite`).
5. `apps/web/lib/tariff.ts` SHALL keep `tariffIndexPath` and `openTariff` (`node:sqlite`) and SHALL re-export the moved functions and types, so the in-process path, its callers and `apps/web/lib/tariff.test.ts` stay as they are.
6. THE shared module SHALL do no arithmetic on money, rates or quantities. Rate text SHALL stay verbatim as stored.

### R2. The `line_candidates` tool
Input: `{ hts: string | null, description: string | null }`. Both keys are required; `null` means "not printed". `hts` is at most 20 characters, `description` at most 2000.
1. THE tool SHALL return `{ candidates, rulings }` and nothing else: `candidates` is the output of `htsCandidates(db, query)` and `rulings` the output of `rulingsFor(db, query)`, each with the default limit of 3. Every field has the type the web app uses (`HtsCandidate`, `RulingRef`).
2. THE tool SHALL compute both with the shared module over the bun:sqlite index from `getDb()`. It SHALL NOT contain SQL or selection logic of its own.
3. FOR any line query and any built index, THE tool result SHALL equal what the in-process path returns for the same query and index.
4. WHEN both `hts` and `description` are `null`, or nothing matches, THE tool SHALL return empty lists and no error.
5. THE tool SHALL be read-only and SHALL do no math. Each candidate carries its rate text verbatim, its `source` and its `edition`.
6. THE description SHALL say that the results are candidates and citations to review, not a classification, and SHALL end with the same quote-every-figure sentence as the other tools (`QUOTE_FIGURES` in `tools/tool.ts`).
7. WHEN input fails its schema (wrong type, too long, a missing key), THE tool SHALL return a tool error that names the field, as in `tariff-mcp` R7.1. WHEN the index is missing or unreadable, THE tool SHALL return the same tool error as the other tools (`tariff-mcp` R7.2).
8. THE tool SHALL NOT write the line query to stdout, and SHALL NOT include it in a diagnostic on stderr.

### R3. Five tools, registered and approved
1. `TOOL_NAMES` SHALL list five tools in this order: `lookup_tariff`, `search_rulings`, `calculate_duty`, `explain_rate`, `line_candidates`. THE server SHALL list exactly these, in this order.
2. `.kiro/settings/mcp.json` SHALL list `line_candidates` in `autoApprove`, next to `lookup_tariff`, `search_rulings` and `explain_rate`. `calculate_duty` SHALL stay out of it.
3. `.kiro/steering/tech.md` and `.kiro/steering/structure.md` SHALL name `line_candidates` in their tool lists.
4. THE server SHALL exit when its stdin closes, so a parent that dies or closes the pipe never leaves it running. `SIGINT` and `SIGTERM` keep closing the index and exiting.

### R4. The web client
`apps/web/lib/tariff-mcp.ts`, server-side only.
1. THE client SHALL start the server lazily, on the first lookup, never at import time and never during `next build`.
2. THE client SHALL use the MCP TypeScript SDK `Client` with `StdioClientTransport`. The command is `bun` with args `run packages/tariff-mcp/src/server.ts`, the same as `.kiro/settings/mcp.json`, and the working directory is the repo root.
3. THE client SHALL pass `TARIFF_INDEX_PATH` to the child when it is set. It SHALL NOT pass any other secret or the whole environment; the transport's default safe environment applies.
4. THE client SHALL keep one server process per Next server and reuse it for every request, including concurrent ones. Concurrent first requests SHALL share one spawn.
5. THE client SHALL keep its state on `globalThis`, so a dev reload of the module reuses the running process and does not start a second one.
6. THE client SHALL apply a connect timeout and a per-call timeout (defaults 5000 ms and 3000 ms), both settable by the caller of the factory.
7. THE client SHALL validate every `line_candidates` result with Zod before returning it. It SHALL read `structuredContent` only.
8. THE client SHALL call only `line_candidates`. It SHALL NOT call `calculate_duty`, `lookup_tariff`, `search_rulings` or `explain_rate`.
9. WHEN the Next process exits (`exit`, `SIGINT`, `SIGTERM`, `beforeExit`), THE client SHALL close its child. Handlers SHALL be registered once, however many times the module loads.
10. THE client SHALL pass the line query as JSON over stdio. It SHALL NOT build a shell command from notice contents and SHALL NOT use a shell.
11. THE client SHALL NOT log a line query or a result. A fallback logs one line to stderr with the reason class only (`spawn`, `timeout`, `tool-error`, `invalid-result`).

### R5. Failure and fallback
1. WHEN the spawn fails (command not found, non-zero exit, no `initialize` answer), a call times out, the tool returns `isError`, or the result fails Zod validation, THE client SHALL close its client and child, and SHALL clear its state so the next call spawns again.
2. THE close SHALL end the child: after a failure there is no orphan process.
3. WHEN a failure happens, THE caller SHALL fall back to the in-process path and return its result. A failure SHALL NOT throw out of `lineTariffs` and SHALL NOT change what the page or the draft shows, except the source chip.
4. A failure of one call SHALL close only the client instance that failed, never a newer one started since.
5. THE fallback SHALL cover the whole request. IF any line of a request fails on the MCP path, THEN every line is looked up in-process and `via` is `in-process`. A request never mixes the two.
6. WHEN the index file does not exist, THE caller SHALL NOT spawn the server. It SHALL return `via: 'in-process'` with `null` for every line, as the in-process path does today.

### R6. `lineTariffs` and its callers
1. `lineTariffs(lines)` SHALL return `{ via: 'tariff-mcp' | 'in-process', tariffs: LineTariff[] }`, one entry per line, in order.
2. THE notice page (`app/notices/[id]/page.tsx`) and `lib/drafts.ts` SHALL get their candidates and rulings from `lineTariffs`, and SHALL NOT call `openTariff`, `htsCandidates` or `rulingsFor` directly.
3. THE draft content SHALL NOT depend on `via`: the same lines give the same `DraftContent`, the same citations and the same sha256 hash on both paths. `via` SHALL NOT be stored in the draft, the approval, the export or the PDF.
4. DUTY and fee figures SHALL still come only from `duty-engine`. THE MCP path carries no duty, fee, rate arithmetic or total (`no-model-math.md`).
5. THE notice page SHALL look up only the selected line, as today.

### R7. The source chip
1. WHEN the line panel shows HTS candidates, THE panel SHALL show a source chip beside the "Candidate HTS codes" label. WHEN it shows CROSS rulings, THE panel SHALL show one beside the "CROSS rulings" label. Both show the via value of the request that produced that line's tariff.
2. WHEN `via` is `tariff-mcp`, THE chip SHALL read `via tariff-mcp`, as a pill filled `accent-50` with `accent` text (`seance-accent-50` and `seance-accent` in the séance; `design/DESIGN.md` 2.1 and 3.2).
3. WHEN `via` is `in-process`, THE chip SHALL read `in-process`, in the neutral provenance-chip style: `surface-muted` fill, `text-secondary` text.
4. THE chip SHALL say `tariff-mcp` only when the MCP server answered and its result passed validation. A fallback SHALL never show the accent chip.
5. THE chip SHALL carry screen-reader text that names what was looked up: "HTS candidates looked up via tariff-mcp", "CROSS rulings looked up in-process", and so on for the other two combinations.
6. THE chip text SHALL have a contrast of at least 4.5:1 on its fill, in the light theme and in the séance. It is a status label, not a link or a button, and it has no number in it.
7. WHEN the tariff index is not built (`tariff` is `null`), THE panel SHALL show no chip. The "not built" sentences stay as they are.
8. WHEN the lookup ran and found nothing, THE chip SHALL still show, since the lookup happened.
9. `design/DESIGN.md` section 4 SHALL describe the source chip (R7.2 to R7.6) and the "Not done if" list in section 6 SHALL gain a line for it.
10. THE chip SHALL NOT change the page layout at 1440 or 390 wide: no horizontal overflow, no wrapped heading, and the touch targets in the panel stay as they are.

### R8. Docs say what is true
1. `README.md` and `docs/DEVPOST.md` SHALL say that the web app calls tariff-mcp over MCP for HTS candidates and CROSS rulings, falls back to reading the index in-process if the server cannot be spawned or does not answer, and shows which one ran.
2. BOTH SHALL list five tools, including `line_candidates`, and SHALL say that duty and fee figures never go through MCP: they come only from `duty-engine`.
3. NEITHER SHALL still say the web app "does not call" tariff-mcp or reads the index "directly" as its only path, and neither SHALL claim that MCP serves a figure the engine computes.
4. THE README SHALL add `mcp-stitch` to its list of specs and DEVPOST SHALL name it, so the existing count and name checks in `test/writeup.test.ts` hold.
5. `test/writeup.test.ts` SHALL guard the new wording: it SHALL replace the old "the web app reads the index directly; tariff-mcp is for Kiro" check, and SHALL fail on the old claim.
6. THE docs SHALL NOT say that the MCP path is faster, safer or required. It exists because Next runs on Node and the index code runs on bun.

### R9. Docker and local runs
1. THE default Docker image SHALL serve the app with the MCP path working. It already has `bun`, the `packages/tariff-mcp` sources and the built index; the Dockerfile SHALL need no new stage. The chip SHALL read `via tariff-mcp` there.
2. `bun.lock` and `apps/web/package.json` SHALL carry the new dependencies so `bun install --frozen-lockfile` in the Dockerfile still passes.
3. THE local-only mode SHALL stay local: the child is a local process on stdio and opens no connection off the machine (`e2e/local-mode.spec.ts` stays green).
4. WHEN `bun` is not on the `PATH` of the Next server, THE app SHALL still work through the fallback, with the `in-process` chip.

### R10. Boundaries
1. `apps/web` SHALL NOT import `bun:sqlite` or `@notice-exorcist/tariff-mcp`. It reaches tariff-mcp only by spawning it.
2. `packages/tariff-mcp` SHALL NOT import `apps/web`, and its boundary test (`decimal.js`, `Number(`, `parseFloat`, `fetch(`, `process.stdout`, `console.log`) SHALL cover the new tool.
3. `packages/tariff-data` SHALL stay the only place that reshapes tariff data; the shared module lives there.
4. NOTHING in this feature files, sends or approves anything. The approval gate (`approval-gate.md`) is untouched.
5. EVERY number the line panel shows still has a provenance record. The chip has no number.
6. New dependencies in `apps/web`: `@modelcontextprotocol/sdk` (pinned to the version `packages/tariff-mcp` uses) and `zod` (the version the repo uses). `tech.md` names both as the stack, and there is no standard-library MCP client.

### R11. Tests and wiring
1. EVERY task writes its named test first and sees it fail.
2. THE integration test SHALL spawn the real server through the web client under Node (Vitest) against the real index. No mocks.
3. THE fallback tests SHALL cover a command that does not exist, a server that never answers within the timeout, a tool error and a result that fails validation.
4. THE bun tests SHALL run in root `bun run test` through `packages/tariff-data` and `packages/tariff-mcp`. Vitest SHALL run `apps/web` tests.
5. THE e2e test SHALL run on the Form 29 specimen at 1440 and 390 wide, take a screenshot of each and fail on any console error.
6. `bun run typecheck` SHALL pass, with the shared module checked both under the web app's Node types and under `packages/tariff-data`'s bun types.
7. THE tests that need the index SHALL fail with a message naming `data:build` when it is missing. They SHALL NOT skip.
