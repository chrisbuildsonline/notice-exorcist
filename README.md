# Notice Exorcist

Scan the customs notice that haunts your small import business; every duty figure is recomputed by code, never guessed by the model, and every reply is a cited draft you approve.

Built for [Kiroween 2026](https://kiroween.devpost.com/), category Frankenstein. Submissions close 2026-12-04.

![Notice Exorcist. The notice bills $50,315.60; recomputed, $26,215.60; Section 301 duty on goods not of China, $24,100.00 back. The haunted notice beside the exorcised reply.](docs/thumbnail.png)

The specimen that leads is a CBP Form 29 rate advance for a $148,700.00 entry. Line 1, polyester backpacks, prints its country of origin as Vietnam. Line 2 adds Section 301 duty on line 1 at 25% under heading 9903.88.03, List 3 of the Section 301 tariff actions on China, which applies only to products of China ([HTS chapter 99](https://hts.usitc.gov/reststop/file?release=currentRelease&filename=Chapter%2099), subchapter III, U.S. note 20(f)). So no 301 duty is due on line 1, and $24,100.00 is charged for nothing. The arithmetic at the printed rate is right, so a check of the arithmetic alone would pass it. The app checks every 9903.88 line against Lists 1, 2, 3 and 4A, copied from chapter 99 of the 2026 HTS Revision 23 (U.S. note 20(b), (d), (f) and (s)(i), 10,003 subheadings, with each heading's rate: 25%, 25%, 25% and 7.5%): the 301 duty is owed only if the covered line's printed origin is China, its code is on the heading's list, and the rate is the list's rate. It also notes a China-origin line on a list that no 301 line covers, and a listed line whose origin is not printed ("Origin unknown: Section 301 may apply"). When the notice charges 301 on goods printed as not of China, the reply asks CBP for the basis of any origin or transshipment finding and lists the origin evidence to enclose. Every finding cites the list, the heading and the note. Line 4, List 4A at 7.5% on kitchen towels of Chinese origin, checks out. The notice bills $50,315.60; recomputed, $26,215.60; the overcharge is $24,100.00. USTR exclusions (headings 9903.88.05 onward), the 2024 increases under 9903.91, AD/CVD and other Chapter 99 duties are not checked, and the app says so. A second example charges line 2, card wallets under HTS 4202.32.10.00, at 20%, the rate of the neighbouring subheading; the code's general rate in the bundled USITC snapshot is 12.1¢/kg + 4.6%, so the app recomputes at that rate and finds $8,386.84 over ($25,538.56 billed, $17,151.72 recomputed). A third is a CBP Form 29 for a $299,720.00 entry whose MPF is charged with no cap. It bills $17,519.09: $16,480.86 of duty, every line of it right, and a Merchandise Processing Fee of $1,038.23, which is 0.3464% of the value with no cap. For entries from 1 October 2026 the MPF is capped at $670.86 ([CBP Dec. 26-14, 91 FR 48398](https://www.federalregister.gov/documents/2026/07/31/2026-15530/customs-user-fees-to-be-adjusted-for-inflation-in-fiscal-year-2027), Table 2; the 0.3464% rate is unchanged). Recomputed from the notice's own values and rates and that fee table, it comes to $17,151.72: the notice overcharges by $367.37, and nothing needs confirming first. The reply is the written response to the Notice of Action and names the CBP Form 19 protest under 19 CFR Part 174 if the entry is liquidated as proposed ([19 CFR 174.12](https://www.ecfr.gov/current/title-19/chapter-I/part-174/subpart-B/section-174.12)). The fourth is a courier duty invoice for a $2,180.00 shipment that charges the $34.58 formal-entry MPF minimum on an informal entry, where the FY 2027 informal-entry MPF is $2.77 (same table, 19 CFR 24.23(b)(2)(i); informal entry for $2,500 or less, [19 CFR 143.21(a)](https://www.law.cornell.edu/cfr/text/19/143.21)): it bills $202.32 against a recomputed $170.51, which includes the courier's own $18.00 fee taken as printed, $31.81 over; the invoice prints no origin, so Section 301 has nothing to check there. All specimens are synthetic and their errors are planted to show what the engine checks; we found no courier fee schedule we could verify (the courier sites refused our fetches), so courier fees are taken as printed.

Why now: since 29 August 2025, US duty-free de minimis treatment is suspended for shipments of any value from every country ([Executive Order 14324](https://www.whitehouse.gov/presidential-actions/2025/07/suspending-duty-free-de-minimis-treatment-for-all-countries/), signed 30 July 2025). Shipments sent other than by post owe all applicable duties, taxes and fees; shipments through the international postal network owe duty too, under a separate method set in the order (Section 3). Low-value parcels that used to clear duty-free now carry duties and fees, and the paperwork that comes with them.

## What it does

A user uploads a PDF, PNG or JPEG of a US customs notice (CBP Form 28, CBP Form 29 or a courier duty invoice), or forwards it to the app's inbound email endpoint. A local vision model reads the header fields and line items into Zod-validated JSON, and fields read with low confidence are held for the user to confirm. Each printed HTS code is looked up in a local index of the USITC tariff schedule, and candidate codes and CBP CROSS rulings are found by full-text search over the goods description; they are shown as cited candidates, never as a classification. A ruling is listed or cited only when its subject names the same goods as the line (a shared word, checked in code), so a ruling that merely shares the subheading is left out. A deterministic duty engine recomputes every line duty and the MPF and HMF fees from the values printed on the notice, shows the formula, inputs and rounding for each, and flags where the notice and the recomputation disagree. Each printed rate is checked against the general rate of its code in the snapshot, and each Section 301 line (heading 9903.88) against Lists 1, 2, 3 and 4A of HTS chapter 99 by the covered line's code, its printed origin and the list's rate (a listed line with no printed origin is flagged as one where Section 301 may apply); USTR exclusions and the 2024 increases (9903.91) are not checked. Each line also gets a short plain-English note; the wording is fixed text chosen by the engine's result, not written by a model. For a notice with a disagreeing line, the app builds a cited reply draft in code (figures and citations are placed from provenance records). The user edits it and ticks an approval bound to the draft's sha256 hash; the server refuses to export anything else. Export is a PDF with the calculation trail and sources. Nothing is filed or sent automatically.

Measured accuracy: 94.6% of fields read exactly right (334 of 353) across seven inputs (the five specimen PDFs, plus a PNG and a phone photo of the MPF Form 29) with the local qwen2.5vl:7b model, from 92.3% to 100% per input (the wrong-rate Form 29 read 52 of 52); 47.4% of the wrong fields (9 of 19) were flagged for confirmation. The 10 wrong fields left unflagged are two slips. In each input of the MPF Form 29 the model read the MPF row as a third total (flagged by a rule check), which pushed Total amount due to a fourth total that the truth file does not have (6 fields). On the Section 301 Form 29 it filled the blank quantity and unit of the two 301 lines with 1 No. (4 fields); a 301 rate is ad valorem, so the quantity is not used.

**In-sample only.** Every figure in this repo, including the accuracy above and the duty and fee results, has been checked only against the five bundled specimen notices and the bundled sample data: 10 HTS chapters, 108 hand-picked CROSS rulings, the Section 301 lists in `packages/tariff-data/data/section301.json` and the fee table in `packages/duty-engine/data/fees.json`. It says nothing about other notices, goods or rate forms. Notice Exorcist is not legal or customs advice; check the current HTS edition and ruling status before relying on any output. Full eval: `packages/notice-extract/eval/results/RESULTS.md`.

## Screenshots

At 1440px, with the bundled specimens. `e2e/readme-shots.spec.ts` takes them from the running app into `test-results/readme/`, each page with the viewport stretched to the page height, so the glow and the mist reach the bottom (`design/DESIGN.md` 3.2, Full height). While a screen is haunted, the page turns into a séance: a deep ink-violet canvas with a violet glow, and the notice and every card become dark ink surfaces with a violet glow edge. At peace, or once the reply is approved, the page is light again (`design/DESIGN.md` 3.2). Mist drifts over the canvas while anything is unverified. A document with a disagreeing line gives off an ember aura, and the wrong figure carries a ghostly afterimage. Approving the reply lifts the fog. With reduced motion everything stays, still (`design/DESIGN.md` 3.1).

| Inbox | Notice view |
|---|---|
| ![Inbox with two haunted notices, glowing haunted pills and mist on the canvas](docs/screenshots/inbox.png) | ![Form 29 notice: the possessed line glows, its stated figure has an ember afterimage](docs/screenshots/notice.png) |
| **See the math** | **Exorcise** |
| ![Calculation drawer: the engine's formula, inputs and rounding for the recomputed total](docs/screenshots/drawer.png) | ![Exorcise screen: the notice under fog, the cited reply draft and the approval card, before approval](docs/screenshots/exorcise.png) |
| **Exorcised** | |
| ![After approval: the MPF line carries a red wax seal reading over $367.37, the line duties are checked, and the room is lit](docs/screenshots/exorcised.png) | |

Phone (390px): [Inbox](docs/screenshots/inbox-390.png) · [Notice view](docs/screenshots/notice-390.png)

Gallery, 3:2 with captions, for Devpost: [docs/gallery/](docs/gallery/) ([captions](docs/gallery/CAPTIONS.md)).

## Stack

TypeScript monorepo (Bun workspaces), MIT licensed.

- `apps/web`: Next.js and Tailwind UI and API routes. App data (notices, drafts, approvals) in SQLite through `node:sqlite`. PDF export renders HTML with Playwright's Chromium (`page.pdf`) on the server, with network requests blocked.
- `packages/duty-engine`: pure duty and fee calculation with decimal.js, no I/O. Vitest unit tests and fast-check property tests. MPF and HMF parameters come from a sourced fee table, not constants.
- `packages/notice-extract`: extraction client and Zod schemas. Providers:
  - local Ollama (`qwen2.5vl:7b` through its OpenAI-compatible API), the default for live reads;
  - fixture replay of recorded Ollama replies (`packages/notice-extract/fixtures/`, keyed by the input's sha256), which the web app uses unless `EXTRACT_MODE` is set;
  - Amazon Bedrock (Claude via the Converse API), selected with `EXTRACT_PROVIDER=bedrock`. This path is experimental: it is tested only with a mocked client, the AWS SDK (`@aws-sdk/client-bedrock-runtime`) is an optional peer dependency that is not installed, and the in-app notice that a document goes to a cloud service is not built yet.
- `packages/tariff-data`: fetch and build scripts for a committed snapshot of USITC HTS and CBP CROSS data, and a read-only query API over a SQLite FTS5 index (built locally, not in git).
- `packages/tariff-mcp`: a stdio MCP server on the MCP TypeScript SDK with five tools (`lookup_tariff`, `search_rulings`, `calculate_duty`, `explain_rate`, `line_candidates`) over the tariff index and the duty engine. The web app calls tariff-mcp over MCP, with one server process spawned under bun and reused, for the HTS candidates and CROSS rulings of a notice line (`line_candidates`). It falls back to reading the index in-process (`node:sqlite`, the same selection code from `packages/tariff-data/src/query/line.ts`) if the server cannot be spawned or does not answer, and the line panel shows which one ran: a `via tariff-mcp` chip, or `in-process`. Duty and fee figures never go through MCP: they come only from `duty-engine`. Kiro uses the same server while building (see below).
- `e2e/`: Playwright, with axe-core accessibility checks.

Hosted: https://notice-exorcist.onrender.com (Render free plan: the first visit after it sleeps takes about a minute). The app also runs locally or in Docker (see Run in Docker). A local-only mode is tested end to end: `e2e/local-mode.spec.ts` runs the specimen flow to an exported PDF on a server whose outbound connections off the machine are refused (`e2e/offline.cjs`).

## Develop

### Run it

No API key and no Ollama: the specimens replay recorded model replies.

```sh
bun install
bun run --cwd packages/tariff-data data:build   # tariff index into packages/tariff-data/.cache/ (offline, not in git)
bunx playwright install chromium                # once: PDF export prints with Chromium
bun run build
bun run start      # http://localhost:3000; another port: bun run start --port 3300
```

Open http://localhost:3000 and walk the demo:

1. Press Try a specimen: it opens the haunted CBP Form 29 rate advance. The `Recorded reading (demo)` chip says the reading is a saved model reply, replayed. Nothing needs confirming. Line 2 disagrees: it charges 25% Section 301 duty under heading 9903.88.03 (List 3) on line 1, whose printed origin is Vietnam, and List 3 applies only to products of China, so $24,100.00 printed against $0.00. Line 4, List 4A on a China-origin line, checks out. The line panel says exactly what was checked and what was not (exclusions and the 2024 increases), and the strip under the totals names the source behind each figure tag. `Ritual sound` in the header turns on the optional sound (off by default).
2. Press Exorcise this notice. Read the cited reply: the written response to the Notice of Action, with To, From and Re lines, and a note on the CBP Form 19 protest. Edit the words if you like (amounts can't be typed).
3. Tick I approve this exact draft. The exorcism plays on the notice card: the lines clear one by one, line 2 gets a red wax seal reading over $24,100.00, a paper ghost carries the $24,100.00 off and the page turns light (on a phone the seal is brought into view and the sticky bar steps aside). The Export PDF pill turns on; any later edit clears the approval.
4. Press Export PDF. The PDF downloads, and the line under the pill says Approved and exported with the time and the file name, still there after a reload. The inbox shows `Disputed $24,100.00` and the notice as Exorcised. Pressing Try a specimen again never reopens or resets an approved copy: it files and opens a fresh one. On the hosted demo the store lives only as long as the service: the free plan has no disk and sleeps after about 15 minutes idle, so a restart empties every inbox.
5. The other examples are one click away under Try a specimen, empty inbox or not: `the wrong rate` (the Form 29 that charges a card-wallet line 20% where the code's general rate is 12.1¢/kg + 4.6%, $8,386.84 over), `the MPF over its cap` (the Form 29 whose MPF is $367.37 over the FY 2027 maximum) and `the courier invoice` (its confirm step pre-fills only what the reader read: the importer it took from the courier and the title it read as nothing start empty, labelled not read, with page 1 of the scan beside the fields to type them from; one press of Confirm fields then enables Exorcise, and its reply is a billing dispute with the courier).

The HTS candidates and rulings come from tariff-mcp, which the server starts with `bun`; with no `bun` on the `PATH` they are read in-process and the line panel says `in-process`. Any other file is read like this (F27): a saved model reply for that exact file is replayed and labelled `Recorded reading (demo)`; otherwise, if a local model answers (Ollama with `qwen2.5vl:7b` pulled, checked with one `GET /models` on each reading), the file is read live and labelled `Read live by a local model`; otherwise the notice says that no recording and no model was there, and offers `Type it in yourself`, a form for the printed values that the engine then checks the same way (`Typed in by you`). `EXTRACT_MODE=fixture` replays recordings only, `EXTRACT_MODE=live` always reads live, and `EXTRACT_BASE_URL` and `EXTRACT_MODEL` override the defaults `http://localhost:11434/v1` and `qwen2.5vl:7b`.

### Work on it

```sh
bun install
bun run --cwd packages/tariff-data data:build   # once, before the tests: they read the index
bun run dev        # web app on http://localhost:3000
bun run test       # Vitest (apps, packages, scripts, test), then bun test for packages/tariff-data, scripts/**/*.bun.test.ts and packages/tariff-mcp
bun run typecheck
bun run e2e        # Playwright (chromium), builds and serves on ports 3210-3212; first run: bunx playwright install chromium

# extraction against a live model (needs Ollama; not part of bun run test)
bun run --cwd packages/notice-extract test:live
bun run --cwd packages/notice-extract eval:live

# tariff data (packages/tariff-data)
bun run --cwd packages/tariff-data data:fetch   # re-download USITC HTS + CBP CROSS into data/ (network)
```

The tariff and ruling data in `packages/tariff-data/data/` is US government public domain, not MIT; see its `SOURCES.md`.

### Deploy on Render

[Deploy to Render](https://render.com/deploy?repo=https://github.com/chrisbuildsonline/notice-exorcist) from `render.yaml`: one Docker web service on the free plan, built from the repo's `Dockerfile`, health-checked at `/api/health`, with `INBOUND_SECRET` generated by Render. Live at https://notice-exorcist.onrender.com. The free plan has no Ollama and no disk, so the specimens replay their recorded readings (labelled `Recorded reading (demo)`), an upload with no recording says no model is there and offers `Type it in yourself`, and the inbox starts empty after each deploy or idle restart. Each browser gets its own inbox (F29, `.kiro/specs/visitor-inbox/`): an httpOnly cookie holds a random visitor id, the inbox lists only that visitor's notices, and Try a specimen files the visitor's own copy, so no visitor sees another's notices in the list; a notice's own page is reachable by its random link. The hosted app hides the forwarding address, since no mail server receives mail for it there, and says that it replays recorded readings while live reading runs on your own machine.

### Run in Docker

The default image serves the app with no key: it installs the dependencies and Playwright Chromium (for the PDF export), builds the tariff index and the Next.js app, and starts it on port 3000 (`-e PORT=...` for another).

```sh
docker build -t notice-exorcist .
docker run --rm -p 3000:3000 notice-exorcist
```

Open http://localhost:3000 and press Try a specimen, as in Run it. The notice store lives in the container, so each `docker run` starts with an empty inbox. With the container up, `bun run docker:check` (on the host, after `bun install`) walks the specimen flow against it with Playwright; `SERVE_URL` points it at another address.

The `test` target runs typecheck, tests and e2e in that order and stops at the first failure:

```sh
docker build --target test -t notice-exorcist-test .
docker run --rm notice-exorcist-test
```

The same commands are in `package.json` as `docker:build`, `docker:serve` and `docker:test`.

## Built with Kiro

The `.kiro/` folder holds the steering, specs, hooks and MCP config used to build this repo. The Devpost write-up, including how Kiro was used, is in `docs/DEVPOST.md`.

**Newest Kiro build: F36, origin disputes and a real letter** (runs 71 to 87, 2026-12-03). Kiro's two agents wrote the spec, the failing test and the code. A line whose code is on a Section 301 list but whose origin is not printed now says "Origin unknown: Section 301 may apply" instead of "no 301 duty" (the courier invoice's 7117.19.90 and 6307.10.20 lines are such lines), a fee line such as the MPF gets no Section 301 sentence, and a product line whose 301 duty is charged on a separate 9903.88 line says so ("Its Section 301 duty is charged on line 2 (9903.88.03)"). A 9903.88 line's panel states its finding once and says why it has no HTS candidates or rulings. When CBP charges Section 301 on goods printed as not of China, the reply asks for the basis of any origin or transshipment finding and lists the origin evidence to enclose (certificate of origin, production records, invoice and packing list, bill of lading). The letter shows amounts without provenance tags (the calculation trail keeps them) and ends with a sign-off, the importer, the date and an enclosures line, and a duty-free line's trail states its reason instead of "× 0". Where Kiro's own test was wrong, Kiro fixed it (run 79), and it updated its own F34 and F35 tests to the new behaviour (run 83).

**Before it: F35, the Section 301 check** (runs 54 to 70, 2026-12-03). Kiro's two agents wrote the spec, the failing tests and the code that checks each 9903.88 line on a notice against Lists 1, 2, 3 and 4A by the covered line's code and printed origin: a 301 duty charged on goods not of China, on a code on no list, or at a rate that is not the list's is flagged and recomputed; a China-origin line on a list with no 301 line is noted. The line panel says exactly what was checked and why the duty is or is not due, and the reply letter cites the list, the heading and the U.S. note. When the builder's edits to `assess.ts` and the line panel failed, the task was cut smaller and rerun (runs 60 and 61); when the money guard refused its `toFixed(2)`, Kiro fixed its own test and code (runs 66 and 67). No Claude Code fix to Kiro's code; Claude Code copied the lists from HTS chapter 99 into tariff-data, made the specimen and wrote the landing sentence. F34, the rate check (runs 46 to 53), was built the same way.

**What Kiro did, in short.** Two custom kiro-cli agents built features test first, behind walls: `notice-specs` writes a spec and then failing tests, `notice-builder` writes code until those tests pass, and neither can touch the other's files, configs, `scripts/` or `.kiro/agents/` (run 07 shows the walls refusing). Kiro calls the same tariff-mcp server the app uses (`lookup_tariff`, `calculate_duty`; run 01), and the transcripts of every recorded run are in docs/kiro-runs/.

**Custom agents** (`.kiro/agents/`). F27 (honest reading), F28 (ritual sound and polish) and F29 (visitor inbox, runs 20 to 27), F31 (demo polish, runs 30 to 33), F34 (rate check, runs 46 to 53), F35 (Section 301, runs 54 to 70) and F36 (origin disputes and the letter, runs 71 to 87) were built by two kiro-cli agents end to end, and F32 (courier hero, runs 34 to 40) and F33 (judge ready, runs 41 to 45) by the same agents with Claude Code fixes, one after the other, each run saved in `docs/kiro-runs/`: `notice-specs` writes the spec and then the failing tests, and `notice-builder` writes the code until those tests pass. Each may write only the files listed for the feature (exact paths) and run only the listed commands (anchored, exact). Neither can write `package.json`, `tsconfig.json`, the Vitest or Playwright configs, `scripts/`, `test/` or `.kiro/agents/`, and the builder cannot write any test. Run 07 shows the walls holding (writes to `test/`, `scripts/` and `playwright.config.ts` and a shell `ls` are all refused). Their hooks run `scripts/spec-check.ts` on each prompt, after each file write and when the agent stops; kiro-cli keeps hook output out of its transcripts, so each firing appends a line to `docs/kiro-runs/hooks.log`. The allowlists are guard rails, not a sandbox: both agents can write `.ts` files and then run Vitest or typecheck, which executes that code. Run kiro-cli in a throwaway container if you do not trust the spec.

**MCP server** (`.kiro/settings/mcp.json`). Registers `tariff-mcp`, started with `bun run packages/tariff-mcp/src/server.ts`, so the agent can look up HTS lines, search the CROSS snapshot, parse rate text and compute a line duty with the real engine instead of doing the math itself. The web app spawns the same command (`apps/web/lib/tariff-mcp.ts`), and `apps/web/lib/tariff-mcp.test.ts` checks the two match. `lookup_tariff`, `search_rulings`, `explain_rate` and `line_candidates` are auto-approved; `calculate_duty` always asks first, and both `test/kiro-config.test.ts` and `packages/tariff-mcp/src/boundary.bun.test.ts` fail if it is added to `autoApprove`. The MCP integration tests spawn the server with the exact command from `mcp.json` and call each tool against the real index.

**Run transcripts** ([docs/kiro-runs/](docs/kiro-runs/)). The unedited output of every kiro-cli run we recorded, from 2026-11-30 on; the sessions before that (F1 to F26 and most specs) were not recorded. The first runs, from 2026-11-30: a chat in which Kiro calls `lookup_tariff` and `calculate_duty` on tariff-mcp (the JSON events hold the server's raw results), the run that wrote the `kiro-run-evidence` spec with only the file tools trusted, and the `engine-property-tests` hook command run by hand. The folder's README gives the date and exact command of each run, and `test/kiro-runs.test.ts` checks that the files are there and show the tool calls.

**Who built what.** Lines in the repo by `git blame` at commit febe3d1 (2026-12-03), counted with `bun scripts/who-built-what.ts` (the script says how each line is placed; data snapshots, recordings and run transcripts are not counted):

| Who | Specs and steering | Code | Tests | Docs | Total | Share |
|---|---:|---:|---:|---:|---:|---:|
| Kiro (kiro-cli) | 6601 | 2021 | 6002 | 0 | 14624 | 33% |
| Claude Code | 0 | 12274 | 16162 | 944 | 29380 | 66% |
| Magic UI (installed, adapted) | 0 | 598 | 0 | 0 | 598 | 1% |
| Human | 0 | 0 | 0 | 0 | 0 | 0% |

Not every spec has a record of Kiro writing it. Twelve specs have no run transcript: five were committed on 2026-11-14 (`duty-calculator`, `exorcism-flow`, `notice-extraction`, `tariff-data`, `specimen-notices`) and seven between 2026-11-17 and 2026-11-30, from sessions that were not recorded. The specs with a transcript are `kiro-run-evidence` (run 02), `honest-reading` (run 08), `ritual-sound-polish` (run 15), `visitor-inbox` (run 24), `demo-polish` (run 31), `courier-hero` (run 35), `judge-ready` (run 42), `rate-check` (run 47), `section-301` (run 55) and `origin-dispute` (run 72). For `fee-cap-dispute` (F30), Kiro's spec run 29 wrote `requirements.md` and `design.md` and then hit our 15-minute limit, so Claude Code wrote its `tasks.md`, tests and code; the file says so. F31 `demo-polish` (the confirm step on the MPF row read twice, the amount in dispute, the copy fixes) went through both agents end to end in runs 30 to 33: spec, failing tests, then code, with short prompts after run 29's timeout. F32 `courier-hero` (the courier invoice as an example; the informal-entry MPF in the engine) went through both agents in runs 34 to 40, with Claude Code fixes: run 36 wrote the engine test and held back the app test, so run 37 wrote that alone; Claude Code then fixed three mistakes in Kiro's work in a separate commit (a `localCopy` path, its engine test's source path and whitespace, and an app test that looked for digits in a draft, which holds figures only as tokens). The table counts every line under `.kiro/` as Kiro's by rule, so for those twelve specs it is our account, not evidence, and the 40-odd lines of `fee-cap-dispute/tasks.md` that Claude Code wrote count as Kiro's too. Claude Code built the tasks of the first thirteen specs (F1 to F26) from those specs. Kiro's two custom agents built honest-reading, ritual-sound-polish, visitor-inbox, demo-polish, rate-check, section-301 and origin-dispute end to end (spec, failing tests and code): 25 tasks for the first two, 6 for visitor-inbox, 5 for demo-polish, 3 for rate-check, 5 for section-301 and 6 for origin-dispute, and courier-hero and judge-ready with Claude Code fixes, with the human-step tasks (config lines, existing tests, docs) done by Claude Code. For visitor-inbox, Claude Code also gave the Playwright contexts one shared visitor cookie, so the older e2e specs keep their shared store. Claude Code's fixes to Kiro's output are separate commits that say so. After F35, Claude Code made two wording edits to Kiro's `apps/web/lib/rate-check.test.ts`: its expected closing sentence now names the Section 301 check (937ef87), then the edition as `2026 Revision 23` (6f59e0d). In the same rounds it changed expected text in Kiro's `judge-ready.test.tsx` (the courier confirm step, b8cdbf8 and 3b5dc1a), `visitor-inbox.test.ts` and `courier-hero.test.tsx` (the new lead specimen and the one-line landing disclaimer); git blame counts those edited lines as Claude Code's. The human (the repo owner) set the brief, made the calls and approves the submission; git blame cannot tell a person's line from an agent's, so no line is counted to the human.

**Which Kiro.** kiro-cli 2.33 only, not the Kiro IDE, Web or Crew. The four `.kiro/hooks/*.kiro.hook` files are IDE save hooks; with no IDE in use they never fired. The hooks that did fire are the CLI agents' own (prompt submitted, after each file write, on stop), which run `scripts/spec-check.ts` and log each firing to `docs/kiro-runs/hooks.log`; the agents quote the hook's last line in their replies only in runs 13, 16 to 18, 27 and 29. **Kiro powers:** not used.

**Steering** (`.kiro/steering/`). Five files are included in every session: `product.md` (audience, what the app does and never does), `tech.md` (stack, commands, rules such as Zod at the model boundary and decimal.js for money), `structure.md` (package layout and boundaries: duty math only in `duty-engine`, tariff data reshaped only in `tariff-data`), `no-model-math.md` (the model never computes, converts or rounds a figure; every displayed number carries `stated`, `computed` or `tariff` provenance) and `approval-gate.md` (approval bound to the draft hash, server-side 403 on export without it). `design-spooky.md` is included only for files under `apps/web/**` and points at `design/DESIGN.md` for visual values.

**Specs** (`.kiro/specs/`). Twenty-three features, each with `requirements.md` (numbered EARS-style requirements), `design.md` and `tasks.md`: `duty-calculator`, `tariff-data`, `tariff-mcp`, `notice-extraction`, `specimen-notices`, `exorcism-flow`, `accessibility-edge-cases`, `haunting-ux`, `seance-theme`, `plain-language-export`, `exorcism-moment`, `kiro-run-evidence`, `mcp-stitch`, `honest-reading`, `ritual-sound-polish`, `visitor-inbox`, `fee-cap-dispute`, `demo-polish`, `courier-hero`, `judge-ready`, `rate-check`, `section-301` and `origin-dispute`. Tasks name the test that covers them. 305 tasks are ticked and 20 are open; `test/writeup.test.ts` recounts them from the `tasks.md` files, so this line cannot go stale.

**Hooks** (`.kiro/hooks/`). Four file-edit hooks, each asking the agent to check rather than fix:

- `engine-property-tests`: on edits to `packages/duty-engine/src/**/*.ts`, run the duty-engine Vitest suite, including the fast-check property tests, and report failures with the seed and counterexample.
- `ui-money-literals`: on edits to `apps/web/**/*.tsx`, flag hard-coded currency or percent literals rendered without a provenance record.
- `spec-task-has-test`: on edits to `.kiro/specs/*/tasks.md`, check that every ticked task names a test file that exists.
- `refresh-fixture-index`: on edits to `fixtures/**` or `packages/tariff-data/data/**`, run the tariff-data tests (which build an index from the committed data) and report changes to the fixture list.

`test/kiro-config.test.ts` checks that every hook has the expected shape and that its file patterns match real paths.

**Property-based tests** (fast-check). `packages/duty-engine/src/engine.prop.test.ts` covers the invariants in the duty-calculator spec (R9): duties and fees are never negative, the total equals the sum of its lines and fees with no extra rounding, rounding is half-up to cents exactly once, MPF stays within its fiscal-year minimum and maximum, ad valorem duty never falls as value rises, and every output figure carries valid provenance. `packages/duty-engine/src/rate-text.prop.test.ts` checks that supported rate text parses to the generated values with `raw` kept exactly, and that near-miss strings outside the grammar come back `unsupported` unchanged. `packages/notice-extract` also uses fast-check (`fuzz.test.ts`, `honesty.test.ts`). No failure of theirs is on record; they guard these rules against regressions.

## Specimens

Three fictional notices for tests, the empty-Inbox "Try a specimen" action and the demo: a request for information (Form 28 style), a rate-advance notice of action (Form 29 style) with one wrong line duty, and a courier duty invoice with a wrong MPF. Every page is stamped SPECIMEN; names, addresses and entry numbers are invented, and HTS codes and rate text are real lines from the tariff index.

```sh
bun run --cwd packages/tariff-data data:build   # once: the generator checks the index exists
bun run specimens:generate                      # writes fixtures/specimens/ (needs Playwright Chromium)
```

`fixtures/specimens/` holds, per specimen, a PDF, a PNG of page 1 and a `*.fields.json` ground truth (every figure as stated on the document; the two planted errors carry the engine's figure as `expectedDuty` / `expectedFee`), plus `specimen-2-form29.photo.jpg`, a seeded phone photo of the Form 29. The fields JSON is the stable contract; PDF and image bytes can change between runs or Chromium versions. The files are committed and `bun run test` does not regenerate them. The specimens are MIT (see `fixtures/specimens/LICENSE.txt`); the tariff data they quote is public domain.

## Credits

Fonts: Geist Sans and Geist Mono (Vercel), under the SIL Open Font License 1.1. Model: the vision reader is qwen2.5vl:7b, run locally through Ollama; it is Qwen2.5-VL-7B-Instruct, licensed Apache-2.0 on its [Hugging Face model card](https://huggingface.co/Qwen/Qwen2.5-VL-7B-Instruct). The repo and the hosted demo do not bundle the model: the demo replays its recorded readings of the specimens.

Five landing components come from [Magic UI](https://magicui.design/) (MIT), installed with the shadcn CLI into `apps/web/components/ui/`: `number-ticker` (the specimen's printed and recomputed duty), `border-beam` (the one call-to-action card), `animated-beam` (notice → reader → duty-engine → reply), `blur-fade` (sections below the fold) and `magic-card` (the how-it-works cards). Each was changed so the server renders the final state and nothing moves with reduced motion; the changes are noted at the top of each file. Built on Next.js, Tailwind CSS, Motion, decimal.js, Zod, the MCP TypeScript SDK and Playwright.

## License

MIT, see LICENSE.
