# Notice Exorcist: Devpost write-up

Category: Frankenstein. It stitches four sources that were never meant to meet: a local vision model reading the scan, the USITC tariff schedule, CBP CROSS rulings and a deterministic duty engine.

**The stakes, in the app's own numbers.** The bundled specimen is a CBP Form 29 that says the duty on four lines of goods is $648.36. Recomputed from the values and rates printed on that same notice, it is $706.32. The gap is $57.96, all on line 1: kitchen towels at 9.2%, printed as $385.02 where the rate gives $442.98. A small importer has until the response date (16 Nov 2026 on this notice) to answer, and no way to see that on paper. Notice Exorcist recomputes every line in code, shows the math, and drafts a cited reply the importer approves before anything leaves. Those four figures are on the first screen, from the engine, and Try a specimen opens that notice in one click.

All accuracy and duty results are in-sample: they come from the three bundled specimen notices and the bundled sample data (10 HTS chapters, 108 hand-picked CROSS rulings), and say nothing about other notices. The file that backs each claim is named next to it.

## How we used Kiro

- **Custom agents** (`.kiro/agents/`): the last two features, F27 (honest reading) and F28 (ritual sound and polish), were built by two kiro-cli agents, one after the other. `notice-specs` writes the spec, then the failing tests; `notice-builder` writes the code until those tests pass. Each may write only the files listed for the feature (exact paths) and run only listed commands (anchored, exact): neither can write `package.json`, the Vitest or Playwright configs, `scripts/`, `test/` or `.kiro/agents/`, and the builder cannot write a test. Run 07 shows the walls holding: writes to `test/`, `scripts/` and `playwright.config.ts` and a shell `ls` are refused. Kiro also pushed back: it refused our agent drafts twice (run 04: the shell rules were not anchored; run 05: fields its docs did not list) and wrote them once we showed `kiro-cli agent validate` passed, and in F28 it flagged that our toggle's accessible name broke WCAG 2.5.3, which we then fixed. What Kiro got wrong we fixed in separate commits and say so: one of its tests expected `'150.00'` where the API writes `'150'`. Existing tests outside its reach got their new expectations from us: five pinned off a real Ollama for F27, six for the new toggle and the one-click specimen in F28. The allowlists are guard rails, not a sandbox: an agent that can write `.ts` and run Vitest can run code.
- **Agent hooks**: both agents run `scripts/spec-check.ts` when a prompt is submitted, after every file write and when they stop. It names any ticked task whose test file is missing. kiro-cli keeps hook output out of its transcripts, so each firing appends a line to [docs/kiro-runs/hooks.log](https://github.com/chrisbuildsonline/notice-exorcist/blob/main/docs/kiro-runs/hooks.log), and the agents quote the hook's last line in their replies.
- **Run transcripts** ([docs/kiro-runs/](kiro-runs/)): the unedited output of every kiro-cli run, with the exact prompt of each in `docs/kiro-runs/prompts/`. Among them: [the F27 spec run](https://github.com/chrisbuildsonline/notice-exorcist/blob/main/docs/kiro-runs/08-honest-reading-spec.txt), [the failing tests](https://github.com/chrisbuildsonline/notice-exorcist/blob/main/docs/kiro-runs/09-honest-reading-tests.txt), [the code run](https://github.com/chrisbuildsonline/notice-exorcist/blob/main/docs/kiro-runs/11-honest-reading-code.txt), the same three for F28 (runs 15 to 17), [the agent walls](https://github.com/chrisbuildsonline/notice-exorcist/blob/main/docs/kiro-runs/07-agent-walls.txt), and from 2026-11-30 a chat in which Kiro calls `lookup_tariff` and `calculate_duty` on our MCP server. The earlier build sessions (F1 to F26) were not recorded.
- **Specs** (`.kiro/specs/`): one spec per feature (`duty-calculator`, `tariff-data`, `tariff-mcp`, `notice-extraction`, `specimen-notices`, `exorcism-flow`, `accessibility-edge-cases`, `haunting-ux`, `seance-theme`, `plain-language-export`, `exorcism-moment`, `kiro-run-evidence`, `mcp-stitch`, `honest-reading`, `ritual-sound-polish`), each with numbered EARS-style requirements, a design and a task list whose tasks name the test that covers them. kiro-cli wrote every spec. Claude Code built the tasks of the first thirteen; Kiro's agents built honest-reading and ritual-sound-polish end to end.
- **Steering** (`.kiro/steering/`): `product.md`, `tech.md`, `structure.md`, `no-model-math.md` (the model never computes, converts or rounds a figure; every displayed number carries provenance) and `approval-gate.md` are included in every session; `design-spooky.md` only for files under `apps/web`.
- **IDE hooks** (`.kiro/hooks/`): four file-edit hooks that ask the agent to check, not fix: `engine-property-tests`, `ui-money-literals`, `spec-task-has-test` and `refresh-fixture-index`. They advise; nothing is blocked. `test/kiro-config.test.ts` checks every hook's shape and that its file patterns match real paths.
- **MCP** (`.kiro/settings/mcp.json`): registers tariff-mcp, our stdio server with five tools: `lookup_tariff`, `search_rulings`, `explain_rate`, `calculate_duty` and `line_candidates`. Kiro used it to look up real schedule lines and compute line duties with the real engine. `calculate_duty` always asks for approval; a test fails if it is auto-approved.

Who built what, counted by `git blame` at commit 9c27539 with `bun scripts/who-built-what.ts`:

| Who | Specs and steering | Code | Tests | Docs | Total | Share |
|---|---:|---:|---:|---:|---:|---:|
| Kiro (kiro-cli) | 5284 | 1271 | 4005 | 0 | 10560 | 27% |
| Claude Code | 0 | 10843 | 15651 | 842 | 27336 | 71% |
| Magic UI (installed, adapted) | 0 | 596 | 0 | 0 | 596 | 2% |
| Human | 0 | 0 | 0 | 0 | 0 | 0% |

By tasks: kiro-cli wrote all 15 specs (280 tasks). Kiro's agents built 25 tasks end to end (spec, failing tests, code); Claude Code built the other ticked tasks from Kiro's specs and did the 2 human-step tasks. The human set the brief and makes the calls; git blame cannot tell a person's line from an agent's, so no line is counted to the human.

## What it does

- Upload a PDF, PNG or photo of a CBP Form 28, Form 29 or courier duty invoice, or forward it to the inbound email address.
- The reading says where it came from: `Recorded reading (demo)` for a saved model reply replayed, `Read live by a local model` when Ollama (qwen2.5vl:7b) answers on this machine, or `Typed in by you`. With no recording and no model, the app says so and offers a form for the printed values. Fields the reader may have misread are held for you to confirm.
- duty-engine recomputes every line duty and the MPF and HMF fees from the printed values, with the formula, inputs and rounding one click away, and flags each line where the notice and the code disagree. HTS candidates and CROSS rulings are shown as cited candidates, never as a classification.
- For a disagreeing notice the app builds a cited reply in code. You edit the words, tick an approval bound to the draft's sha256 hash, and the exorcism plays: lines clear of fog, red wax seals land on the wrong ones with their difference, and a paper ghost carries the total off as the room lights up. Optional ritual sound (Web Audio, off by default).
- Export is a PDF with the calculation trail and sources. Nothing is filed or sent automatically, and the app never calls a difference a refund.

Measured accuracy (in-sample, `packages/notice-extract/eval/results/RESULTS.md`): 96.3% of fields read exactly right (234 of 243) across five inputs; all 9 of 9 wrong fields were flagged for the user to confirm.

## Inspiration

Small importers and online sellers get customs notices that read like incantations, and they run a shop, not a brokerage. We wanted the notice treated as the monster under the bed: show exactly what is in it, and hand back a calm, checkable answer. We also wanted to show that a tool with a model in it can be trusted near money only if the model never does the arithmetic.

## How we built it

A TypeScript monorepo (Bun workspaces): a Next.js front end and API routes; an extraction package that turns scans into Zod-validated JSON with a local vision model; a pure calculation package on decimal.js with no network, file or model access; a tariff-data package that builds a SQLite FTS5 index from a committed USITC and CROSS snapshot; and tariff-mcp, our MCP server with five tools. The web app calls tariff-mcp over MCP for the HTS candidates and CROSS rulings of a notice line (`line_candidates`), from one server process it spawns under bun and reuses. Next.js runs on Node and cannot load the bun:sqlite index code, so the MCP boundary is what stitches the two runtimes together. It falls back to reading the index in-process (node:sqlite, the same selection code) if the server cannot be spawned or does not answer, and the line panel shows which one ran. Duty and fee figures never go through MCP: they come only from `duty-engine`. The landing uses five Magic UI components (number ticker, border beam, animated beam, blur fade, magic card), each changed so nothing moves with reduced motion. It runs locally, in Docker, or on Render from `render.yaml` (https://notice-exorcist.onrender.com, pending deploy).

## Challenges

Trust. A model that reads a scan can misread a digit, so every money figure the API returns must carry a `stated`, `computed` or `tariff` provenance record and a source, or the response is refused (`apps/web/lib/provenance-guard.ts`). Confidence scores were not enough: 8 of the 9 wrong fields in the eval were read with confidence 0.95 and were caught only by rule checks. Rate text is messy, so the parser covers a grammar we can test and returns everything else as `unsupported`. Honesty about the reader was the last challenge: the demo replays recorded replies, so F27 labels every reading and reads live only when a model really answers.

## Accomplishments

The calculator is a standalone, model-free package with a spec, property tests and a provenance trail, so a reader can check any figure by hand. The haunted interface ends in a ritual that never overstates: the specimen is $57.96 under the engine's figure, and the seal says so. Test counts from the last full run, all passing: 1317 Vitest tests in 139 files, 183 Playwright e2e tests (with axe-core accessibility checks), 79 tariff-data tests, 19 script tests and 61 tariff-mcp tests. We did not measure line coverage.

## What we learned

Steering works best as prohibitions. Hooks are prompts, not gates: the guarantees live in the tests and the server checks. Tight agent allowlists made Kiro's runs reviewable: a builder that cannot touch its own tests has to meet them. And kiro-cli hides hook output, so if you want proof a hook ran, have the hook write it down.

## What's next

More rate formats and notice types, a held-out set of real notices for the accuracy claim, and putting it in front of a few importers. It drafts and explains; it does not replace a licensed customs broker.
