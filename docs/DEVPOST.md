# Notice Exorcist: Devpost write-up

Category: Frankenstein. It stitches four sources that were never meant to meet: a local vision model reading the scan, the USITC tariff schedule, CBP CROSS rulings and a deterministic duty engine. The hosted demo has no model: it replays the vision model's recorded readings of the bundled specimens, and live reading runs when you run it on your own machine with Ollama.

**The stakes, in the app's own numbers.** The specimen that leads is a CBP Form 29 rate advance for a $299,720.00 entry. It keeps line 2's declared code, HTS 4202.32.10.00 (card wallets of laminated plastic sheeting), but charges 20%, the rate of the neighbouring subheading; the code's general rate in the bundled USITC snapshot (2026 HTS Revision 23) is 12.1¢/kg + 4.6%. The arithmetic at the printed rate is right, so an arithmetic check alone would pass it. Notice Exorcist checks every printed rate against the snapshot's general rate for the printed code, recomputes at that rate, and finds the notice billing $25,538.56 where it should be $17,151.72: an $8,386.84 overcharge. The reply is the written response to the Notice of Action and names the CBP Form 19 protest under 19 CFR Part 174 if the entry is liquidated as proposed. Two more examples are one click away: a Form 29 whose MPF is charged with no cap ($367.37 over the FY 2027 maximum, CBP Dec. 26-14) and a courier duty invoice that charges the formal-entry MPF minimum on an informal entry ($31.81 over). The snapshot holds no Chapter 99, so Section 301 and other additional duties are not checked, and the app says so. All specimens are synthetic and their errors are planted to show what the engine checks.

**Why now.** Since 29 August 2025, US duty-free de minimis treatment is suspended for shipments of any value from every country ([Executive Order 14324](https://www.whitehouse.gov/presidential-actions/2025/07/suspending-duty-free-de-minimis-treatment-for-all-countries/), signed 30 July 2025). Shipments sent other than by post owe all applicable duties, taxes and fees; shipments through the international postal network owe duty too, under a separate method set in the order (Section 3). Low-value parcels that used to clear duty-free now carry duties and fees, and the paperwork that comes with them.

All accuracy and duty results are in-sample: they come from the three bundled specimen notices and the bundled sample data (10 HTS chapters, 108 hand-picked CROSS rulings), and say nothing about other notices. The file that backs each claim is named next to it.

## How we used Kiro

- **F34, the rate check, built end to end by Kiro's two agents** (runs 46 to 53): `notice-specs` wrote the spec and a failing test, `notice-builder` wrote the code until it passed. When the builder's writes to the line panel failed twice, the task was cut smaller and rerun, and Kiro fixed the one wrong assertion in its own test. No Claude Code code fix. F27, F28, F29 and F31 were built end to end the same way; F32 and F33 by the same agents with Claude Code fixes, each in a commit that says so.
- **Agent walls and the test-first split** (`.kiro/agents/`): each agent may write only the files listed for the feature (exact paths) and run only listed commands (anchored, exact); the builder can never write a test, and neither can touch `package.json`, configs, `scripts/`, `test/` or `.kiro/agents/`. Run 07 shows the walls refusing. Guard rails, not a sandbox: an agent that can write `.ts` and run Vitest can run code.
- **Specs and steering** (`.kiro/specs/`, `.kiro/steering/`): one spec per feature (`duty-calculator`, `tariff-data`, `tariff-mcp`, `notice-extraction`, `specimen-notices`, `exorcism-flow`, `accessibility-edge-cases`, `haunting-ux`, `seance-theme`, `plain-language-export`, `exorcism-moment`, `kiro-run-evidence`, `mcp-stitch`, `honest-reading`, `ritual-sound-polish`, `visitor-inbox`, `fee-cap-dispute`, `demo-polish`, `courier-hero`, `judge-ready`, `rate-check`), with EARS-style requirements and tasks that name their tests. Twelve early specs have no transcript of Kiro writing them, so we do not claim them as evidence. Steering keeps the rules: the model never computes a figure, every number carries provenance, nothing is exported without an approval bound to the draft's hash.
- **MCP** (`.kiro/settings/mcp.json`): registers tariff-mcp, our stdio server with five tools: `lookup_tariff`, `search_rulings`, `explain_rate`, `calculate_duty` and `line_candidates`. Kiro calls it to look up schedule lines and compute duties with the real engine (run 01); `calculate_duty` always asks for approval, and a test fails if it is auto-approved.
- **Run transcripts** ([docs/kiro-runs/](https://github.com/chrisbuildsonline/notice-exorcist/tree/main/docs/kiro-runs)): the unedited output of every kiro-cli run we recorded, from 2026-11-30 on, with the exact prompt of each. The earlier sessions (F1 to F26) were not recorded.
- **Which Kiro**: kiro-cli 2.33 only, not the Kiro IDE, Web or Crew. The four `.kiro/hooks/*.kiro.hook` files are IDE save hooks; with no IDE in use they never fired. The hooks that did fire are the CLI agents' own (prompt submitted, after each file write, on stop), which run `scripts/spec-check.ts` and log each firing to `hooks.log`; the agents quote the hook's last line in their replies only in runs 13, 16 to 18, 27 and 29.
- **Property-based tests**: fast-check invariants on duty-engine: duties and fees are never negative, a total is the sum of its parts with no extra rounding, rounding is half-up to cents exactly once, the MPF stays within its minimum and maximum, ad valorem duty never falls as value rises, every output carries provenance, and supported rate text parses back to its values. No failure of theirs is on record; they guard those rules against regressions.
- **Kiro powers**: not used.

Who built what, counted by `git blame` at commit 76e2305 with `bun scripts/who-built-what.ts`:

| Who | Specs and steering | Code | Tests | Docs | Total | Share |
|---|---:|---:|---:|---:|---:|---:|
| Kiro (kiro-cli) | 6297 | 1759 | 5412 | 0 | 13468 | 32% |
| Claude Code | 0 | 11227 | 16026 | 883 | 28136 | 67% |
| Magic UI (installed, adapted) | 0 | 598 | 0 | 0 | 598 | 1% |
| Human | 0 | 0 | 0 | 0 | 0 | 0% |

By tasks: there are 21 specs (312 tasks). Eight have a transcript of Kiro writing them (kiro-run-evidence, honest-reading, ritual-sound-polish, visitor-inbox, demo-polish, courier-hero, judge-ready, rate-check), fee-cap-dispute has a transcript of its requirements and design only, and the other twelve have none, so the table's count of `.kiro/` lines as Kiro's is by rule, not evidence. Kiro's agents built 39 tasks end to end (spec, failing tests, code): 25 for F27 and F28, 6 for F29, 5 for F31 and 3 for F34; they built F32's 5 tasks and F33's 3 with Claude Code fixes (ticked in runs 40 and 45, after Claude Code fixed the mistakes in Kiro's tests); Claude Code built the other ticked tasks, including F30's, and did the human-step tasks. The human set the brief and makes the calls; git blame cannot tell a person's line from an agent's, so no line is counted to the human.

## What it does

- Upload a PDF, PNG or photo of a CBP Form 28, Form 29 or courier duty invoice, or forward it to the inbound email address. Each browser has its own inbox, through an httpOnly `nx_visitor` cookie with a random id (F29); forwarded notices are listed in every inbox, a notice's page stays reachable by its link, and the cookie is not authentication. The hosted demo at notice-exorcist.onrender.com runs no model: it replays the recorded readings and hides the forwarding address; live reading runs on your own machine.
- The reading says where it came from: `Recorded reading (demo)` for a saved model reply replayed, `Read live by a local model` when Ollama (qwen2.5vl:7b) answers on this machine, or `Typed in by you`. With no recording and no model, the app says so and offers a form for the printed values. Fields the reader may have misread are held for you to confirm.
- duty-engine recomputes every line duty and the MPF and HMF fees from the printed values, with the formula, inputs and rounding one click away, and flags each line where the notice and the code disagree. HTS candidates and CROSS rulings are shown as cited candidates, never as a classification.
- For a disagreeing notice the app builds a cited reply in code. When the notice charges more than its own values and rates give, the reply is a dispute that asks for the corrected figure and the difference back. You edit the words, tick an approval bound to the draft's sha256 hash, and the exorcism plays: lines clear of fog, red wax seals land on the wrong ones with their difference, and a paper ghost carries the total off as the room lights up. Optional ritual sound (Web Audio, off by default).
- Export is a PDF with the calculation trail and sources. Nothing is filed or sent automatically, and the app never says money was recovered: a dispute asks for the difference back, it does not promise it.

Measured accuracy (in-sample, `packages/notice-extract/eval/results/RESULTS.md`): 95% of fields read exactly right (286 of 301) across six inputs; 9 of the 15 wrong fields were flagged for the user to confirm, and the other 6 are the Form 29's Total amount due shifted one row by a flagged misread, in each of its three inputs.

## Inspiration

Small importers and online sellers get customs notices that read like incantations, and they run a shop, not a brokerage. We wanted the notice treated as the monster under the bed: show exactly what is in it, and hand back a calm, checkable answer. We also wanted to show that a tool with a model in it can be trusted near money only if the model never does the arithmetic.

## How we built it

A TypeScript monorepo (Bun workspaces): a Next.js front end and API routes; an extraction package that turns scans into Zod-validated JSON with a local vision model; a pure calculation package on decimal.js with no network, file or model access; a tariff-data package that builds a SQLite FTS5 index from a committed USITC and CROSS snapshot; and tariff-mcp, our MCP server with five tools. The web app calls tariff-mcp over MCP for the HTS candidates and CROSS rulings of a notice line (`line_candidates`), from one server process it spawns under bun and reuses. Next.js runs on Node and cannot load the bun:sqlite index code, so the MCP boundary is what stitches the two runtimes together. It falls back to reading the index in-process (node:sqlite, the same selection code) if the server cannot be spawned or does not answer, and the line panel shows which one ran. Duty and fee figures never go through MCP: they come only from `duty-engine`. The landing uses five Magic UI components (number ticker, border beam, animated beam, blur fade, magic card), each changed so nothing moves with reduced motion. It runs locally, in Docker, or on Render from `render.yaml` (live at https://notice-exorcist.onrender.com).

## Challenges

Trust. A model that reads a scan can misread a digit, so every money figure the API returns must carry a `stated`, `computed` or `tariff` provenance record and a source, or the response is refused (`apps/web/lib/provenance-guard.ts`). Confidence scores were not enough: 14 of the 15 wrong fields in the eval were read with confidence 0.95; rule checks caught 8 of them, and 6 were not caught. Rate text is messy, so the parser covers a grammar we can test and returns everything else as `unsupported`. Honesty about the reader was the last challenge: the demo replays recorded replies, so F27 labels every reading and reads live only when a model really answers.

## Accomplishments

The calculator is a standalone, model-free package with a spec, property tests and a provenance trail, so a reader can check any figure by hand. The haunted interface ends in a ritual that never overstates: the specimen's MPF is $367.37 over its cap, and the seal says so. Test counts from the last full run, all passing: 1317 Vitest tests in 139 files, 183 Playwright e2e tests (with axe-core accessibility checks), 79 tariff-data tests, 19 script tests and 61 tariff-mcp tests. We did not measure line coverage.

## What we learned

Steering works best as prohibitions. Hooks are prompts, not gates: the guarantees live in the tests and the server checks. Tight agent allowlists made Kiro's runs reviewable: a builder that cannot touch its own tests has to meet them. And kiro-cli hides hook output, so if you want proof a hook ran, have the hook write it down.

## What's next

More rate formats and notice types, a held-out set of real notices for the accuracy claim, and putting it in front of a few importers. It drafts and explains; it does not replace a licensed customs broker.

## Credits

Fonts: Geist Sans and Geist Mono (Vercel), under the SIL Open Font License 1.1. Model: the vision reader is qwen2.5vl:7b, run locally through Ollama; it is Qwen2.5-VL-7B-Instruct, licensed Apache-2.0 on its [Hugging Face model card](https://huggingface.co/Qwen/Qwen2.5-VL-7B-Instruct). The repo and the hosted demo do not bundle the model: the demo replays its recorded readings of the specimens. Five landing components come from Magic UI (MIT). Tariff data from the USITC HTS (public domain); rulings from CBP CROSS.
