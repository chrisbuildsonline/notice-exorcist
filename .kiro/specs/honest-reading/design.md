# Design: honest-reading

## Layout
```
apps/web/
  lib/reading.ts                         new: readingOf, modelReachable, Reading, StoredMeta
  lib/reading.test.ts                    new [unit]
  lib/intake.ts                          read() follows the new path (extractFor); extractConfig unchanged
  lib/notice-view.ts                     reading on the view; two failure messages
  lib/manual-entry.ts                    new: checkManualEntry, manualErrors, buildManualNotice, types
  lib/manual-entry.test.ts               new [unit]
  components/ReadingChip.tsx             new
  components/ReadingChip.test.tsx        new [component]
  components/ManualEntryForm.tsx         new, client component
  components/ManualEntryForm.test.tsx    new [component]
  components/InboxRow.tsx                chip next to the status pill
  app/notices/[id]/page.tsx              chip in the header; failure card with three parts
  app/notices/[id]/enter/page.tsx        new, server page
  app/api/notices/[id]/manual/route.ts   new
  app/api/notices/[id]/manual/manual.test.ts  new [integration]
e2e/
  fake-model.ts                          new: fake OpenAI-compatible model on 127.0.0.1:3219
  honest-reading.spec.ts                 new [e2e] [a11y]
```
The code agent writes only the non-test files above. The test agent writes only the seven test files. Everything else is a human step (section 8 and task 13).

## Why this shape
`extractNotice` already has the two modes the path needs: `fixture` reads a recording and returns `no_fixture` on a miss without touching the network or a browser, and `live` calls the provider. The new path is a small strategy in the web app around two calls, so `packages/notice-extract` needs no change and its tests and eval stay as they are. The probe is a separate step because a live call to a dead Ollama would first rasterize a PDF in Chromium and then fail; the probe fails in milliseconds on a closed port.

## 1. The reading path (`intake.ts`)
`read()` changes one line: `extractNotice(..., { config: extractConfig(source), ... })` becomes `extractFor(bytes, source)`. `extractConfig` stays exported and unchanged, since `lib/inbox.ts` calls `extractConfig('specimen')`.

```ts
async function extractFor(bytes: Uint8Array, source: Source): Promise<ExtractResult> {
  const c = readConfig();
  const deps = { fixturesDir: fixturesDir(), threshold: confirmBelow() };
  const run = (mode: Config['mode']) => extractNotice({ bytes }, { ...deps, config: { ...c, mode } });
  if (source === 'specimen') return run('fixture');               // R1.1
  if (process.env.EXTRACT_MODE) return run(c.mode);              // R1.4, R1.5: fixture, live, record as set
  const replay = await run('fixture');                            // R1.2.1
  if (replay.ok || replay.reason !== 'no_fixture') return replay; // R1.6
  if (c.provider === 'bedrock') return run('live');               // R1.3: no probe
  if (!(await modelReachable(c))) return { ok: false, reason: 'model_unreachable', hash: replay.hash }; // R1.2.3
  return run('live');                                             // R1.2.2
}
```
- `!process.env.EXTRACT_MODE` treats the empty string as unset, as `readConfig` does. `playwright.config.ts` sets `EXTRACT_MODE: ''` for the main server, so it takes the new path.
- The hash of a probe failure comes from the replay result, which hashed the bytes (R1.10). The existing `catch` in `read()` still turns a thrown error into `model_unreachable` with `hash: ''`; the manual route handles the empty hash (section 5).
- `rereadNotice` calls `read()`, so "Try reading again" takes the same path (R1.9).
- The raw reply is still never stored; `read()` keeps its `stored` line.
- No cache of the probe result (R1.8). The cost is one local GET per unrecorded upload.

## 2. The probe and the label (`reading.ts`)
```ts
export type ReadingKind = 'recorded' | 'live' | 'manual';
export type Reading = { kind: ReadingKind; label: string; detail: string };
export type StoredMeta = { provider: string; model: string };

export function readingOf(meta: StoredMeta): Reading | null;
export async function modelReachable(c: { baseUrl: string; model: string }, opts?: { timeoutMs?: number }): Promise<boolean>;
```
- `readingOf` is a `switch` on `meta.provider` with the four cases of R3.1 and `null` otherwise. The strings are constants in this file. `StoredMeta.provider` is `string`, not `ProviderName`, because stored JSON can hold `manual`, which `ExtractMeta` does not allow.
- `modelReachable`:
  ```ts
  const url = `${c.baseUrl.replace(/\/$/, '')}/models`;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(opts?.timeoutMs ?? 1500), redirect: 'manual' });
    if (res.status !== 200) return false;
    const body = (await res.json()) as { data?: unknown };
    return Array.isArray(body.data) && body.data.some((m) => (m as { id?: unknown })?.id === c.model);
  } catch { return false; }
  ```
  The signal covers the body read too, so a server that sends headers and then stalls also ends at 1500 ms. `redirect: 'manual'` keeps the probe on the configured host (R2.5). Nothing is logged (R2.6).
- `reading.ts` imports nothing from `intake.ts`, so there is no import cycle: `intake.ts` imports `modelReachable` from it.

## 3. The view (`notice-view.ts`)
- `NoticeView` gains `reading?: Reading`.
- For an `ok` reading: `reading: readingOf(read.meta) ?? undefined`. The stored JSON is typed `ExtractResult`; the meta is read through `StoredMeta`, so `manual` type-checks.
- A reading or failed notice gets no `reading` key (R3.4).
- `FAILURES.no_fixture` and `FAILURES.model_unreachable` take the R5.1 text. The others stay.

## 4. The chip and where it sits
```tsx
export function ReadingChip({ reading }: { reading: Reading }) {
  return (
    <span data-testid="reading-chip" data-reading={reading.kind}
      className="inline-flex items-center whitespace-nowrap rounded-xs bg-surface-muted px-1.5 text-[11px] leading-4 font-semibold text-text-secondary ring-1 ring-line">
      {reading.label}
      <span className="sr-only">. {reading.detail}</span>
    </span>
  );
}
```
(Shown to fix the structure and the tokens; the build writes the final code.)
- Tokens: `surface-muted` fill, `text-secondary` text and a 1px `line` ring. These are the provenance-chip tokens. The séance already swaps all three (`seance-surface-muted`, `seance-text-secondary`, `seance-line`; `design/DESIGN.md` 3.2), so the chip needs no `seance:` class.
- Contrast from DESIGN.md 2.1: `text-secondary` is 8.1:1 on white and 7.1:1 on `canvas`, and `surface-muted` lies between the two, so the chip is above 7:1; in the séance `seance-text-secondary` on `seance-surface-muted` is 10.3:1. Both pass 4.5:1. The fill is opaque, so mist and fog sit behind it.
- The ring keeps the chip visible on an inbox row's hover fill, which is also `surface-muted`.
- It is not a status: no status token, no glyph, and the `rounded-xs` shape of the provenance chips, not the `rounded-full` status pill. The accent stays reserved for links and citations.
- Screen readers hear "Recorded reading (demo). A saved reply from qwen2.5vl:7b, replayed for this exact file. No model ran just now." The label and detail come from the same `Reading`, so they cannot disagree.
- Notice page header: inside the existing `flex flex-wrap` beside `<span data-testid="notice-status">`, rendered only when `v.reading` is set.
- `InboxRow`: in the figure, pill and time row, right after `<StatusPill>`, only when `v.reading` is set. The row's link overlay covers it, which is fine for a non-interactive label. At 390 the row already wraps (`flex-wrap`), so the chip moves to the next line rather than overflowing.

## 5. Manual entry
### Shared check (`manual-entry.ts`)
```ts
export type ManualKind = 'cbp_form_29' | 'courier_duty_invoice';
export type ManualLineInput = { description: string; hts: string; value: string; rateText: string; duty: string };
export type ManualInput = { kind: string | null; entryNumber: string; lines: ManualLineInput[]; mpf: string | null; hmf: string | null };
export type ManualEntry = { kind: ManualKind; entryNumber: string; lines: ManualLineInput[]; mpf: string | null; hmf: string | null }; // checked, normalized
export type FieldError = { field: string; error: string };

export function manualErrors(input: unknown): FieldError[];           // every bad field, in page order
export function checkManualEntry(input: unknown): { ok: true; entry: ManualEntry } | ({ ok: false } & FieldError);
export function buildManualNotice(entry: ManualEntry): unknown;        // validated by the caller with Notice
export const MAX_LINES = 10;
export const HTS_PATTERN = /^\d{4}\.\d{2}\.\d{2}(\.\d{2})?$/;
```
- Field names: `kind`, `entryNumber`, `lines`, `lines[i].description`, `lines[i].hts`, `lines[i].value`, `lines[i].rateText`, `lines[i].duty`, `mpf`, `hmf`. Page order is that order, line by line.
- Text: `checkConfirmValue('text', ...)` (non-empty, at most 200 characters, trimmed). Amounts: `checkConfirmValue('money', ...)`. Optional fees: `null` or an empty string is "not typed"; anything else must pass the money check.
- Shape: the input must be an object with exactly the keys of `ManualInput`, and each line exactly the keys of `ManualLineInput`, all strings (fees may be `null`). An unknown key is an error named by the key.
- `checkManualEntry` returns the first of `manualErrors`, so the form and the server agree on which field comes first.
- The HTS pattern repeats `HtsCode` from `notice-extract` (`schema/common.ts`), which the package does not export on its own. `Notice.safeParse` in the route catches any drift, and `manual-entry.test.ts` checks the pattern against the same examples the schema accepts and rejects.
- The file imports `checkConfirmValue` and types only. No `node:` import, no `decimal.js`, no `Number(` (R8.10, R8.11).

### `buildManualNotice`
```ts
const PROV = { kind: 'stated', source: 'typed in by you' } as const;
const typed = <T>(value: T) => ({ value, confidence: 1, page: 1, prov: PROV });
const blank = () => ({ value: null, confidence: 0, page: 1, prov: PROV });
```
Form 29:
```ts
{ kind: 'cbp_form_29', noticeType: typed('CBP Form 29'), entryNumber: typed(e.entryNumber),
  importer: { name: blank(), address: blank() }, port: blank(), actionType: blank(),
  dates: { entry: blank(), notice: blank(), responseDeadline: blank() }, courier: null,
  informationRequested: [], lines: e.lines.map((l, i) => ({ n: typed(i + 1), description: typed(l.description),
  hts: typed(l.hts), value: typed(l.value), quantity: blank(), unit: blank(), rateText: typed(l.rateText),
  dutyStated: typed(l.duty) })), fees: [...mpf, ...hmf], statedTotals: [] }
```
The courier invoice is the same with `kind: 'courier_duty_invoice'`, `noticeType: typed('Courier duty invoice')` and `courier: { name: blank(), invoiceNumber: blank(), waybill: blank() }`. A fee is `{ name: typed('Merchandise Processing Fee'), kind: typed('mpf'), stated: typed(e.mpf) }`, and the same for `hmf`.

The schema allows every blank: `Stated` accepts `null` at confidence 0 for a required leaf, and `port`, `quantity`, `unit`, `responseDeadline` and the courier `actionType` are nullable. `i + 1` is a line number, not money. No `needs_confirmation` is set, so `assess` raises no flag (it flags only `needs_confirmation === true`).

### The route
```ts
export async function POST(req, { params }) {
  const { id } = await params;
  const row = db.prepare('SELECT status, extracted_json, file_path FROM notices WHERE id = ?').get(id);
  if (!row) return 404;
  if (row.status !== 'failed') return 409;
  // body: read at most 64 KB (cappedRequest-style), else 413; JSON.parse, else 400 { field: 'body' }
  const c = checkManualEntry(body); if (!c.ok) return 400 { error: 'invalid', field: c.field };
  const parsed = Notice.safeParse(buildManualNotice(c.entry)); if (!parsed.success) return 400 { field: path of issue 0 };
  const hash = (JSON.parse(row.extracted_json ?? '{}').hash as string) || sha256(readFileSync(row.file_path));
  const stored = { ok: true, notice: parsed.data, needsConfirmation: [], honesty: [], meta: { kind: c.entry.kind, hash, provider: 'manual', model: 'none' } };
  const r = db.prepare("UPDATE notices SET status = 'ready', kind = ?, extracted_json = ? WHERE id = ? AND status = 'failed'").run(c.entry.kind, JSON.stringify(stored), id);
  if (r.changes === 0) return 409;   // R7.9: left failed in between
  return 200 { id };
}
```
- `getDb()` and the row shape come from `lib/db.ts` and `lib/intake.ts`. `sha256` is `node:crypto` in the route, not in `manual-entry.ts`.
- Body cap: read the stream and stop past 64 KB, the same pattern as `cappedRequest`. Ten lines of 200-character fields are well under it.
- No logging of the body (R7.11).

### The enter page and the form
- `enter/page.tsx`: `getNotice(id)`; `notFound()` when missing; `redirect('/notices/{id}')` when `status !== 'failed'`. It renders the header and `← Notice` back link like the notice page, the title, the R6.2 line, the file name (the failed view's title) as a caption, and `<ManualEntryForm noticeId={id} />`. `Haunt level={0}`, so the page is light. `dynamic = 'force-dynamic'`.
- `ManualEntryForm` holds `{ kind, entryNumber, lines, mpf, hmf }` as strings, and one `key` per line from a counter, so React keeps focus right when a line is removed.
- On submit: `manualErrors(values)`. With errors, set them, render each under its field with `id="err-{field}"`, set `aria-invalid` and `aria-describedby` on the control, and focus the first in page order (refs by field name). With none, `fetch('/api/notices/{id}/manual', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(values) })`.
- The posted JSON is the raw values: `{ kind, entryNumber, lines: [{ description, hts, value, rateText, duty }], mpf, hmf }`, with `mpf` and `hmf` `null` when left empty. The server normalizes; the client never formats an amount.
- Responses: 200 goes to `/notices/{id}` with `router.push` and `router.refresh`. 400 sets the named field's error and focuses it. 409 goes to `/notices/{id}`. Anything else shows `Could not save. Check the connection and press Check these figures again.` with `role=alert`.
- Layout: one column at 390; at `md` the line fields sit in a two-column grid. Inputs are `h-11` or more. The submit is the one near-black pill (`bg-ink text-white`), `Add a line` and `Remove line N` are secondary pills. On this page there is no other primary pill.
- Kind radios: a fieldset with legend `Notice kind`. On error, each radio gets `aria-invalid` and the fieldset's error has `id="err-kind"`, referenced by both radios; focus goes to the first radio.
- Money fields use `inputMode="decimal"` and `autoComplete="off"`. No field formats or computes anything as the user types.

## 6. The failure card (`page.tsx`)
The `!a` branch keeps its section. For a failed notice it renders, in order: the heading, the message, the R5.2 line in `text-caption text-text-muted`, then an action row:
```tsx
<div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center">
  <Link href={`/notices/${v.id}/enter`} className={`${PILL} inline-flex h-11 bg-ink text-white shadow-pill ...`}>Type it in yourself</Link>
  <form method="post" action={`/api/notices/${v.id}/read`}>... Try reading again (unchanged) ...</form>
</div>
```
The disabled `Exorcise this notice` button stays as it is. It uses `disabled-bg`, not `ink`, so `Type it in yourself` is the one near-black pill (R5.3).

## 7. Test doubles
### `e2e/fake-model.ts`
```ts
export async function startFakeModel(): Promise<{ stop(): Promise<void>; calls: () => { models: number; chat: number } }>;
```
- `node:http` on `127.0.0.1:3219`. Rejects with a clear message if the port is taken.
- `GET /v1/models`: 200, `application/json`, `{ object: 'list', data: [{ id: 'qwen2.5vl:7b', object: 'model' }] }`.
- `POST /v1/chat/completions`: reads the body and drops it, then 200, `application/json`, `{ choices: [{ message: { content: raw } }] }`, where `raw` is the `raw` field of the Form 29 specimen's recording. The recording is found by the sha256 of `fixtures/specimens/specimen-2-form29.pdf`, the file the app replays for that specimen.
- Any other path: 404.
- The Ollama provider reads a non-streamed reply when the content type is not `text/event-stream` (`messageContent` in `providers/ollama.ts`), so `application/json` works.

### `reading.test.ts`
The same kind of fake, inline, on port 0, and a closed port found by listening on port 0 and closing. A server that accepts and never answers tests the timeout. The env is saved and restored around each case (`EXTRACT_MODE`, `EXTRACT_BASE_URL`, `EXTRACT_MODEL`, `EXTRACT_PROVIDER`).

The unrecorded file for the live path is `fixtures/specimens/specimen-2-form29.png` with bytes appended. `checkUpload` and `sniff` read only the header, and `prepareForModel` resizes only above 4096 px, so the file goes to the fake as it is, with no browser. The fake answers with the Form 29 recording, so the live reading validates.

## 8. Changes outside the allowlists (human, task 13)
- `playwright.config.ts`: add `EXTRACT_BASE_URL: 'http://127.0.0.1:3219/v1'` to `webServer.env`. The strict server (3211) inherits it and takes the new path too; the local server (3212) runs with `EXTRACT_MODE=fixture` and never probes.
- `e2e/upload-edge.spec.ts`: the check `getByText('No recorded reading for this file.')` no longer matches; the message is now the `model_unreachable` text (the fake model is down outside `honest-reading.spec.ts`). Change it to `No recorded reading for this file, and no local model is running to read it.`
- `apps/web/app/api/notices/[id]/notice-api.test.ts`, case "a file with no recorded reading": with `EXTRACT_MODE` deleted the PNG now probes `localhost:11434`. Set `EXTRACT_MODE=fixture` in that case (it then still expects `no_fixture`), or point `EXTRACT_BASE_URL` at a closed port and expect `model_unreachable`. Either way it must never reach a real Ollama.
- `apps/web/app/api/notices/[id]/read/read.test.ts`: files an unrecorded file with `EXTRACT_MODE` unset and expects `failed`. On a machine with Ollama and `qwen2.5vl:7b` it would now read live. Pin `EXTRACT_BASE_URL` to a closed port or set `EXTRACT_MODE=fixture`.
- Any other test that files an unrecorded file with `EXTRACT_MODE` unset gets the same fix. Specimens and recorded uploads are not affected.
- `README.md`, `docs/DEVPOST.md`: the reading label, the new path (replay, then a live read when a local model is reachable, then manual entry), `/notices/[id]/enter`, and the Run it notes ("A file without a recording shows No recorded reading" is no longer true). Add `honest-reading` to the spec list. The spec count and the ticked and open task counts change, so `test/writeup.test.ts` fails until the README numbers are updated.
- `design/DESIGN.md` section 4: a "Reading chip" entry (tokens, contrast, not a status), the failure card's action row, and the enter page form. Section 6 "Not done if": a read notice with no chip, a chip on a failed notice, a failure card with no next step.
- Optional: `apps/web/app/a11y-contrast.test.ts` could add the chip pairs; the e2e axe scan already covers them.

## 9. Decisions and open points
1. Replay before live, even with a model up. A recording is the exact reply already reviewed for that file, so replaying it is faster and gives the same notice each time. The label says it is a recording, so this is honest.
2. A probe, not a try-and-fail. A live call to a dead model on a PDF first starts Chromium to rasterize. The probe costs one local GET.
3. No probe cache. A user who starts Ollama and presses Try reading again gets a live reading at once.
4. Bedrock skips the probe. A `GET /models` means nothing for Bedrock, and `EXTRACT_PROVIDER=bedrock` is an explicit choice. See the open question in requirements on the missing cloud notice.
5. Manual readings are stated. The typed values are what is printed, entered by the user, so they keep `stated` provenance with a source that says who entered them. The engine recomputes from them as from any reading.
6. Manual meta reuses the extraction result shape, so `noticeView`, `assess`, drafts and export need no new branch. Only `readingOf` knows `manual`.
7. The draft and PDF cite stated figures by their source. For a manual notice that source is `typed in by you`, which is true. No change to the draft builder.
8. The hint line names `qwen2.5vl:7b` even when `EXTRACT_MODEL` differs. It matches the default and the README. Keying it on config is a later change.

## Testing
- `[unit]` `apps/web/lib/reading.test.ts`: `readingOf` for `fixture`, `ollama`, `bedrock`, `manual` (kind, label, detail with the model), and `null` for an unknown provider. `modelReachable` against a `node:http` server on port 0: 200 with the model listed is true; 200 without it, 200 with a body that is not JSON, 500, a closed port, and a server that never answers are false, the last within 2 s. The reading path through `fileNotice` with `freshDataDir()` and mode unset: a recorded upload replays (provider `fixture`) and the fake sees no request; an unrecorded file with the fake up is read live (provider `ollama`, model `qwen2.5vl:7b`); no model gives `model_unreachable` with the file's hash; `EXTRACT_MODE=fixture` gives `no_fixture` and the fake sees no request; a specimen with a model up still replays. `noticeView` has `reading` for a ready notice and none for a failed one, and the two new failure messages.
- `[unit]` `apps/web/lib/manual-entry.test.ts`: `buildManualNotice` passes `Notice.safeParse` for both kinds, with and without fees; typed values kept as given (text trimmed, amounts in two-decimal form), with source `typed in by you` and confidence 1; untyped fields null at confidence 0; lines numbered 1..n; fees named and ordered; no `needs_confirmation`. The check rejects a bad HTS code, a bad amount, 0 lines, 11 lines, an empty description, a missing kind and an unknown key, each naming the field; `manualErrors` lists every bad field in page order. A source scan finds no `node:`, `decimal.js`, `Number(` or `parseFloat` in `manual-entry.ts`.
- `[component]` `apps/web/components/ReadingChip.test.tsx`: label text; the detail is in the accessible name or description; `data-reading` per kind; no status glyph; the chip is not focusable.
- `[component]` `apps/web/components/ManualEntryForm.test.tsx`: add a line (focus on its description) and remove one (renumbered, focus moved); `Add a line` disabled at 10; inline errors with `aria-invalid` and `aria-describedby`; focus on the first bad field; `fetch` not called when invalid; the exact JSON posted when valid; a 400 from the server marks the named field; navigation on 200 and 409; an alert on a network error with values kept.
- `[integration]` `apps/web/app/api/notices/[id]/manual/manual.test.ts`: 404; 409 for a ready notice; 400 naming the field (bad HTS, 11 lines, not JSON as `body`); 200 with `{ id }`; after a 200 the stored meta, the kept hash, status `ready` and kind; `noticeView` has reading kind `manual`; the line HTS `6109.10.00.12`, value `1000.00`, rate `16.5%`, duty `150.00` disagrees, with computed `165.00`; a second POST gives 409. Failed notices are made by filing an unrecorded file with `EXTRACT_BASE_URL` at a closed port.
- `[e2e]` `[a11y]` `e2e/honest-reading.spec.ts`, at 1440 and 390: the Form 29 specimen shows `Recorded reading (demo)` in the header and its inbox row; with the fake model up, the Form 29 PNG with bytes appended shows `Read live by a local model`; with the fake down, another unrecorded upload shows the `model_unreachable` message, the hint line and `Type it in yourself`; the enter page refuses an empty submit with focus on the first field; filling it leads to the notice with `Typed in by you` and the recomputed `165.00`; axe on the failure card, the enter page (empty and with errors) and a notice page with the chip in the séance (Form 29) and in the light theme (Form 28); no horizontal overflow at 390; screenshots into `test-results/honest-reading/`. The fake is stopped in `afterAll`, so later specs see no model.
