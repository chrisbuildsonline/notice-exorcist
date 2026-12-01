# Requirements: honest-reading

App: `apps/web`. Feature F27. Every reading says where it came from. A new file is read live when a local model is reachable. A notice that cannot be read always offers a next step, and the user can type the notice in by hand.

## Status: planned
Today a specimen replays a recorded model reply and nothing on screen says so. Any other upload fails with "No recorded reading for this file" unless the server was started with `EXTRACT_MODE=live`. A judge called this dishonest. This spec changes how a notice is read when `EXTRACT_MODE` is unset, adds a label for the source of every reading, rewrites two failure messages, and adds a manual entry page with its API.

This spec changes no duty or fee figure, no engine rule, no extraction schema, no draft rule and no approval rule. `packages/notice-extract` is not changed.

## Terms
- Recording: a recorded model reply in `packages/notice-extract/fixtures/`, keyed by the sha256 of the input file (`readFixture`).
- Replay: `extractNotice` with mode `fixture`. Its result has `meta.provider` `fixture`.
- Live reading: `extractNotice` with mode `live`. Its result has `meta.provider` `ollama` or `bedrock`.
- Manual reading: a notice built from values the user typed (R7, R8). Its stored meta has `provider` `manual` and `model` `none`.
- Config: `readConfig()` from `@notice-exorcist/notice-extract`: `EXTRACT_PROVIDER`, `EXTRACT_MODE`, `EXTRACT_BASE_URL`, `EXTRACT_MODEL`.
- Mode unset: `EXTRACT_MODE` is missing or the empty string (as `readConfig` treats it).
- Probe: one `GET {EXTRACT_BASE_URL}/models` request (R2).
- Reachable: the probe answered 200 within 1500 ms, and its `data[].id` list contains `EXTRACT_MODEL`.
- Reading: `{ kind: 'recorded' | 'live' | 'manual', label: string, detail: string }`, from `readingOf(meta)` (R3).
- Reading chip: the small pill that shows a reading (R4).
- Failure card: the section on the notice page shown when a reading failed.
- Enter page: `/notices/[id]/enter` (R6).
- Viewport pair: 1440×900 and 390×844.
- Serious violation: an axe-core result with impact `serious` or `critical`.

## Requirements

### R1. The reading path
1. WHEN a specimen is filed, THE app SHALL replay its recording, whatever `EXTRACT_MODE` says, and SHALL NOT probe. A specimen with no recording fails with `no_fixture`.
2. WHEN an uploaded or forwarded notice is read with mode unset, THE app SHALL read it in this order:
   1. IF a recording exists for the file's sha256, THEN replay it.
   2. ELSE IF the provider is local and the model is reachable, THEN read it live.
   3. ELSE IF the provider is local, THEN store a failure with reason `model_unreachable`.
3. WHEN `EXTRACT_PROVIDER=bedrock` and mode is unset, THE app SHALL skip the probe and, when no recording exists, read the file live with Bedrock.
4. WHEN `EXTRACT_MODE=fixture`, THE app SHALL replay recordings only, store `no_fixture` when there is none, and SHALL NOT probe.
5. WHEN `EXTRACT_MODE` is `live` or `record`, THE app SHALL read as it does today: no replay first and no probe.
6. A failed replay for any reason other than `no_fixture` (for example a recording that fails the schema) SHALL be stored as that failure. THE app SHALL NOT go on to a live reading after it.
7. A live reading that fails (`timeout`, `not_json`, `schema_invalid`, `unrecognized_document`, `model_unreachable`) SHALL be stored with its own reason.
8. THE app SHALL probe on every reading that reaches step 2.2, with no cache.
9. "Try reading again" SHALL follow the same path as a first reading, from the stored original file.
10. THE stored failure SHALL keep the file's sha256 in `hash`, as today.
11. THE path SHALL be built in `apps/web` by calling `extractNotice` with mode `fixture`, then probing on `no_fixture`, then calling `extractNotice` again with mode `live` when reachable.

### R2. The probe
1. `modelReachable(config)` in `apps/web/lib/reading.ts` SHALL send `GET {baseUrl}/models`, with one trailing slash of `baseUrl` removed, and return a boolean.
2. IT SHALL return `true` only when the status is 200, the body is JSON with an array `data`, and some entry of `data` has `id` equal to `config.model`.
3. IT SHALL return `false` for any other status, a body that is not JSON, a missing or wrong `data`, a model not in the list, a refused connection, a DNS failure and a timeout. IT SHALL NOT throw.
4. THE whole probe, headers and body, SHALL end within 1500 ms. A server that never answers gives `false` within 2 s.
5. THE probe SHALL NOT follow a redirect, so it never leaves the configured host.
6. THE probe SHALL send no notice content, no file and no hash, and SHALL NOT log.

### R3. The reading label
1. `readingOf(meta)` in `apps/web/lib/reading.ts` SHALL map the stored `meta.provider`, with `{model}` the stored `meta.model`:
   - `fixture`: kind `recorded`, label `Recorded reading (demo)`, detail `A saved reply from {model}, replayed for this exact file. No model ran just now.`
   - `ollama`: kind `live`, label `Read live by a local model`, detail `{model} read this file on this machine.`
   - `bedrock`: kind `live`, label `Read live by a cloud model`, detail `{model} on Amazon Bedrock read this file.`
   - `manual`: kind `manual`, label `Typed in by you`, detail `No model read this notice. Every value is as you typed it.`
2. FOR any other provider value, `readingOf` SHALL return `null`. THE app never shows a source it cannot name.
3. `noticeView` SHALL add `reading` to the view of every read notice (status `ready`), from its stored meta.
4. `noticeView` SHALL leave `reading` out for a notice that is reading or failed.
5. THE reading SHALL come only from the stored meta, never from the notice values or the model reply.
6. THE reading SHALL be in the JSON of `GET /api/notices/[id]`, since that route returns the notice view.

### R4. The reading chip
1. `ReadingChip` (`apps/web/components/ReadingChip.tsx`) SHALL show the label as a small pill with `data-reading` set to the reading's kind (`recorded`, `live` or `manual`).
2. THE chip SHALL carry the detail as text a screen reader reads with the label. Sighted users see the label.
3. THE notice page SHALL show the chip next to the status pill in the header, for every read notice.
4. EACH inbox row (`InboxRow.tsx`) of a read notice SHALL show the chip next to its status pill.
5. A notice that is reading or failed SHALL show no chip, on the notice page or in the inbox.
6. THE chip SHALL use only `design/DESIGN.md` tokens. It SHALL use no status token (`haunt`, `unverified`, `calm`, `confirm`, `unsupported`, `draft`), no status glyph (`✓`, `!`, `⊘`, `◐`) and no accent.
7. THE chip text SHALL have a contrast of at least 4.5:1 on its fill on the light canvas and on the dark séance cards. Its fill SHALL be opaque, so fog and mist cannot lower it.
8. THE chip is a label, not a control: it takes no focus and has no hover state. It shows no money, rate or other figure.
9. THE chip SHALL NOT cause horizontal overflow at 390 wide, in the header or in an inbox row.

### R5. No dead end
1. `noticeView` SHALL show these failure messages:
   - `model_unreachable`: `No recorded reading for this file, and no local model is running to read it.`
   - `no_fixture`: `No recorded reading for this file, and this server only replays recordings.`
   The other failure messages stay as they are.
2. THE failure card SHALL offer, for every failure reason:
   - a primary link `Type it in yourself` to `/notices/{id}/enter`;
   - the existing `Try reading again` form as the secondary action;
   - the line `To read it with a model, start Ollama with qwen2.5vl:7b on this machine, then press Try reading again.`
3. `Type it in yourself` SHALL be the one near-black pill on the screen. `Try reading again` keeps the secondary pill style.
4. BOTH actions SHALL be at least 44px tall and work by keyboard.
5. THE failure card SHALL still show no figure (no `$`, no summary tiles), as today.

### R6. The manual entry page
1. THE page `/notices/[id]/enter` (`apps/web/app/notices/[id]/enter/page.tsx`) SHALL be a server page. FOR an unknown id it SHALL show the not-found page. FOR a notice that is not failed it SHALL redirect to `/notices/{id}`.
2. THE page SHALL show the title `Type in the notice`, then the line `No model read this file. Type the values exactly as they are printed; the duty engine recomputes every duty and fee from them.`
3. THE page SHALL render `ManualEntryForm` (`apps/web/components/ManualEntryForm.tsx`, a client component) with the notice id.
4. THE form SHALL have these fields:
   - notice kind, as two radios: `CBP Form 29, Notice of Action` and `Courier duty invoice`, none chosen at first (required);
   - entry number (required text);
   - lines, from 1 to 10. Each line has: description (required text), HTS code (required, `1234.56.78` or `1234.56.78.90`), value of the goods (required amount), duty rate as printed (required text, for example `16.5%`) and duty amount as printed (required amount);
   - fees as printed: MPF amount and HMF amount, both optional amounts.
5. THE form SHALL start with one line. `Add a line` SHALL add an empty line and move focus to its description. AT 10 lines it SHALL be disabled, with helper text that says 10 is the most.
6. EVERY line after the first SHALL have a `Remove line N` button, with N the line's number. Removing a line SHALL renumber the lines after it and move focus to the description of the line before it.
7. AMOUNTS SHALL be checked with `checkConfirmValue('money', ...)` from `apps/web/lib/confirm-value.ts`. Text fields SHALL be checked with `checkConfirmValue('text', ...)`. The HTS code SHALL match `^\d{4}\.\d{2}\.\d{2}(\.\d{2})?$`. The form and the server SHALL use the same check function from `apps/web/lib/manual-entry.ts`.
8. ON submit with a bad field, THE form SHALL mark every bad field with `aria-invalid="true"`, show its error message under it tied with `aria-describedby`, move focus to the first bad field in page order, and post nothing.
9. WHEN a field is corrected, its error SHALL clear on the next submit or when the field changes.
10. EVERY field SHALL have a visible label. The radios SHALL be in a fieldset with a legend, and each line in a fieldset whose legend is `Line N`.
11. EVERY control SHALL be at least 44px tall. THE form SHALL work at 390 wide with no horizontal overflow.
12. THE submit button `Check these figures` SHALL post the values as JSON to `POST /api/notices/{id}/manual` and, on 200, go to `/notices/{id}`.
13. ON a 400, THE form SHALL show the server's error on the named field and focus it. ON a 409, it SHALL go to `/notices/{id}`. ON any other answer or a network error, it SHALL show a plain message with `role=alert` and keep every typed value.
14. THE submit button SHALL be disabled while a post is in flight, so one press posts once.
15. THE page SHALL show the light canvas: a failed notice is not haunted.

### R7. The manual entry API
`POST /api/notices/[id]/manual` (`apps/web/app/api/notices/[id]/manual/route.ts`).
1. FOR an unknown id, IT SHALL answer 404.
2. FOR a notice that is not failed, IT SHALL answer 409 and change nothing.
3. FOR a body that is not JSON, IT SHALL answer 400 with `{ error: 'invalid', field: 'body' }`. FOR a body over 64 KB, IT SHALL answer 413.
4. FOR bad input, IT SHALL answer 400 with `{ error: 'invalid', field }`, where `field` names the first bad field in the order of R6.4 (`kind`, `entryNumber`, `lines`, `lines[i].description`, `lines[i].hts`, `lines[i].value`, `lines[i].rateText`, `lines[i].duty`, `mpf`, `hmf`, with `i` from 0). An unknown key is bad input, named by the key.
5. THE server check SHALL be the same function the form uses (R6.7). It SHALL reject 0 lines and more than 10 lines with `field: 'lines'`.
6. ON valid input, IT SHALL build the notice with `buildManualNotice` and validate it with `Notice.safeParse` from `@notice-exorcist/notice-extract`. IF validation fails, IT SHALL answer 400 with the first issue's path as `field`, and store nothing.
7. ON success, IT SHALL store `{ ok: true, notice, needsConfirmation: [], honesty: [], meta: { kind, hash, provider: 'manual', model: 'none' } }` as `extracted_json`, set status `ready` and the notice kind, and answer 200 with `{ id }`.
8. THE `hash` SHALL be the one stored with the failure. IF that is empty, IT SHALL be the sha256 of the stored original file.
9. THE check of status and the update SHALL be one statement (`... WHERE id = ? AND status = 'failed'`). A notice that left `failed` between the read and the write gets 409.
10. THE stored original file SHALL NOT change.
11. THE route SHALL NOT log the typed values.

### R8. Building the manual notice
`buildManualNotice(entry)` in `apps/web/lib/manual-entry.ts`.
1. EVERY typed value SHALL become a stated field `{ value, confidence: 1, page: 1, prov: { kind: 'stated', source: 'typed in by you' } }`.
2. TEXT values SHALL be kept as typed, with surrounding spaces trimmed. AMOUNTS SHALL be kept in the two-decimal form `checkConfirmValue('money', ...)` returns (`1,000` becomes `1000.00`). That is a format, not a computation.
3. EVERY field the form does not ask for SHALL be `{ value: null, confidence: 0, page: 1, prov: { kind: 'stated', source: 'typed in by you' } }`: the importer name and address, the port, the three dates, the action type, and for a courier invoice the courier name, invoice number and waybill.
4. `noticeType` SHALL be `CBP Form 29` for kind `cbp_form_29` and `Courier duty invoice` for kind `courier_duty_invoice`, as a stated field at confidence 1.
5. LINE `n` SHALL be 1, 2 and so on, in the order typed. `quantity` and `unit` SHALL be null at confidence 0.
6. A FEE SHALL be added only when typed: `Merchandise Processing Fee` with kind `mpf`, and `Harbor Maintenance Fee` with kind `hmf`, in that order.
7. `courier` SHALL be null for a Form 29. FOR a courier invoice it SHALL be an object whose three fields are null at confidence 0.
8. `informationRequested` and `statedTotals` SHALL be empty.
9. NO field SHALL carry `needs_confirmation`. The user typed every value, so there is nothing to confirm.
10. `manual-entry.ts` SHALL compute no figure: no sum, no total, no rate arithmetic. It SHALL NOT import `decimal.js` or use `Number(`, `parseFloat` or arithmetic on amounts. The duty engine recomputes later, from the stated values (`no-model-math.md`).
11. `manual-entry.ts` SHALL import no `node:` module, so the client form can import its check.

### R9. What the manual notice shows
1. AFTER a manual entry, THE notice page SHALL show the chip `Typed in by you` and the engine's recomputed figures beside the typed ones, as for any read notice.
2. A typed figure SHALL keep `stated` provenance with source `typed in by you`. It SHALL NOT be relabelled as computed.
3. A mismatch between a typed figure and the engine SHALL be a flag, never an overwrite. A Form 29 line typed as HTS `6109.10.00.12`, value `1000.00`, rate `16.5%`, duty `150.00` SHALL disagree, with the engine's `165.00` shown beside it (hand-worked: 1000.00 × 16.5% = 165.00).
4. THE manual notice SHALL go through the same draft, approval and export flow as any other notice. The approval gate is unchanged.

### R10. Boundaries
1. `packages/notice-extract` SHALL NOT change. The new path, the probe and the manual notice live in `apps/web`.
2. THE code SHALL change only these files: `apps/web/lib/reading.ts`, `apps/web/lib/manual-entry.ts`, `apps/web/lib/intake.ts`, `apps/web/lib/notice-view.ts`, `apps/web/components/ReadingChip.tsx`, `apps/web/components/ManualEntryForm.tsx`, `apps/web/components/InboxRow.tsx`, `apps/web/app/api/notices/[id]/manual/route.ts`, `apps/web/app/notices/[id]/page.tsx` and `apps/web/app/notices/[id]/enter/page.tsx`.
3. THE local-only mode SHALL stay local. The local server runs with `EXTRACT_MODE=fixture` and never probes, so `e2e/local-mode.spec.ts` stays green.
4. AN unreachable local model SHALL never switch the reading to Bedrock.
5. NOTHING in this feature files, sends or approves anything.
6. NO test SHALL reach a real Ollama. Tests point `EXTRACT_BASE_URL` at a fake model or a closed port.

### R11. Tests and wiring
1. EVERY task writes its named test first and sees it fail.
2. THE e2e test SHALL run at both viewports of the viewport pair, save screenshots into `test-results/honest-reading/`, and fail on any console error other than a deliberate 4xx.
3. THE axe scan (WCAG 2.0, 2.1, 2.2 A and AA) SHALL find no serious violation on the failure card, on the enter page (empty and with errors shown), and on a notice page with the chip, in the séance and in the light theme.
4. THE main e2e server (port 3210) SHALL run with `EXTRACT_BASE_URL=http://127.0.0.1:3219/v1`. `playwright.config.ts` is outside the agents' allowlists, so a human adds it (task 13).
5. EXISTING tests whose expectations F27 changes SHALL be updated by a human (task 13). No agent edits an existing test.
6. `bun run test`, `bun run typecheck` and `bun run e2e` SHALL pass once task 13 is done.

## Out of scope
- An in-app notice that a document goes to a cloud model (still not built, as the README says).
- Recording a live reading as a new fixture from the web app.
- Typing in a Form 28, quantities, units, dates, the importer, courier details or printed totals.
- Editing a manual notice after it is stored. The user confirms or disputes it through the normal flow.
- Showing the original file beside the form.
- A settings screen for the model URL or name.

## Open questions
- With `EXTRACT_PROVIDER=bedrock` and mode unset, an unrecorded upload now goes to the cloud with no extra step (R1.3). Before F27 it needed `EXTRACT_MODE=live` too. Assumed acceptable because `EXTRACT_PROVIDER=bedrock` is itself an explicit opt-in, but the cloud notice is still missing.
- The `model_unreachable` message says "No recorded reading for this file", which is not checked under `EXTRACT_MODE=live` and does not fit a Bedrock failure. Assumed acceptable for now; a later change could key the message on the mode.
- Whether sighted users should see the detail text on the notice page, not only the label. Assumed no; the label says enough and the detail is for screen readers.
