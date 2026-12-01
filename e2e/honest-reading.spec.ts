import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, type Page, test } from '@playwright/test';
import { scanScreen } from './a11y';
import { FAKE_MODEL_NAME, FAKE_MODEL_URL, type FakeModel, recordedForm29Raw, startFakeModel } from './fake-model';
import { desktop, fileConfirmedNotice, inkPills, overflowing, phone, smallTargets, watchErrors } from './helpers';

// F27 (honest-reading): every reading says where it came from, an unrecorded upload is read live when a local model
// is reachable, and a notice that cannot be read always offers a next step, typing it in by hand. The live model is
// the fake on 127.0.0.1:3219 (e2e/fake-model.ts), which the main server is pointed at (playwright.config.ts). It is
// down unless a test starts it, and afterAll stops it, so later specs see no model. It files its own notices.

const UNREACHABLE = 'No recorded reading for this file, and no local model is running to read it.';
const HINT = 'To read it with a model, start Ollama with qwen2.5vl:7b on this machine, then press Try reading again.';
const LEDE = 'No model read this file. Type the values exactly as they are printed; the duty engine recomputes every duty and fee from them.';
const LIT_CANVAS = 'rgb(238, 240, 244)';

let fake: FakeModel | null = null;
async function up(): Promise<FakeModel> {
  fake ??= await startFakeModel();
  return fake;
}
async function down() {
  await fake?.stop();
  fake = null;
}
test.afterAll(down);

const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/honest-reading/${name}.png`, fullPage: true, animations: 'disabled' });
/** The browser logs a deliberate 4xx as a failed resource load; nothing else may error. */
const unexpected = (errors: string[], allow?: RegExp) => errors.filter((e) => !/status of 4\d\d/.test(e) && !(allow && allow.test(e)));
const canvas = (page: Page) => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
const inSeance = (page: Page) => page.evaluate(() => document.documentElement.matches(':has(.haunt:not([data-exorcised]))'));

type NoticeBody = {
  status: string;
  failure?: { reason: string };
  reading?: { kind: string; label: string };
  assessment?: { lines: { state: string; stated: { value: string; prov: string; source: string } | null; computed: { value: string; prov: string } | null }[] };
};
const api = async (page: Page, id: string) => (await (await page.request.get(`/api/notices/${id}`)).json()) as NoticeBody;

const PNG = readFileSync(resolve('fixtures/specimens/specimen-2-form29.png'));

/** Uploads the Form 29 PNG with a marker appended (so no recording matches) and waits until its reading settles. */
async function upload(page: Page, marker: string): Promise<string> {
  const tag = `${marker}-${Date.now()}`;
  const res = await page.request.post('/api/notices', {
    multipart: { file: { name: `scan-${tag}.png`, mimeType: 'image/png', buffer: Buffer.concat([PNG, Buffer.from(`\n${tag}\n`)]) } },
  });
  expect(res.status()).toBe(201);
  const { id } = (await res.json()) as { id: string };
  await expect.poll(async () => (await api(page, id)).status, { timeout: 30_000 }).not.toBe('reading');
  return id;
}

/** An unrecorded upload with the fake model down: it fails as model_unreachable. */
async function failedNotice(page: Page, marker: string): Promise<string> {
  await down();
  const id = await upload(page, marker);
  const body = await api(page, id);
  expect(body.status).toBe('failed');
  expect(body.failure?.reason).toBe('model_unreachable');
  return id;
}

/** The newest notice in the inbox (listed first). */
const newest = async (page: Page) => {
  await page.goto('/');
  return (await page.locator('[aria-labelledby=notices-label] li a').first().getAttribute('href'))!.split('/').pop()!;
};

const rowOf = (page: Page, id: string) => page.locator('li', { has: page.locator(`a[href="/notices/${id}"]`) });
/** The chip in the notice header, in the row of the title and the status pill. */
const headerChip = (page: Page) => page.locator('div:has(> h1)').getByTestId('reading-chip');

const line = (page: Page, n: number) => page.getByRole('group', { name: `Line ${n}`, exact: true });
const lineGroups = (page: Page) => page.getByRole('group', { name: /^Line \d+$/ });
const field = {
  description: (page: Page, n: number) => line(page, n).getByLabel(/description/i),
  hts: (page: Page, n: number) => line(page, n).getByLabel(/hts/i),
  value: (page: Page, n: number) => line(page, n).getByLabel(/value/i),
  rateText: (page: Page, n: number) => line(page, n).getByLabel(/rate/i),
  duty: (page: Page, n: number) => line(page, n).getByLabel(/duty amount/i),
};
const form29Radio = (page: Page) => page.getByRole('radio', { name: 'CBP Form 29, Notice of Action' });
const courierRadio = (page: Page) => page.getByRole('radio', { name: 'Courier duty invoice' });
const entryNumber = (page: Page) => page.getByLabel(/entry number/i);
const submit = (page: Page) => page.getByRole('button', { name: 'Check these figures' });

const LINE = { description: 'Cotton T-shirts', hts: '6109.10.00.12', value: '1000.00', rateText: '16.5%', duty: '150.00' };
type LineIn = typeof LINE;

async function fillForm29(page: Page, l: LineIn = LINE) {
  await form29Radio(page).check();
  await entryNumber(page).fill('ABC-1234567-8');
  for (const k of Object.keys(field) as (keyof LineIn)[]) await field[k](page, 1).fill(l[k]);
}

async function openEnter(page: Page, id: string) {
  await page.goto(`/notices/${id}`);
  await page.getByRole('link', { name: 'Type it in yourself' }).click();
  await expect(page).toHaveURL(new RegExp(`/notices/${id}/enter$`));
  await expect(page.getByRole('heading', { level: 1, name: 'Type in the notice' })).toBeVisible();
}

test('the fake model lists qwen2.5vl:7b, answers with the Form 29 recording, and closes its port when stopped', async () => {
  const f = await up();
  const models = await fetch(`${FAKE_MODEL_URL}/models`);
  expect(models.status).toBe(200);
  expect(((await models.json()) as { data: { id: string }[] }).data.map((m) => m.id)).toContain(FAKE_MODEL_NAME);
  const chat = await fetch(`${FAKE_MODEL_URL}/chat/completions`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ model: FAKE_MODEL_NAME, messages: [{ role: 'user', content: 'read this' }] }),
  });
  expect(chat.status).toBe(200);
  expect(chat.headers.get('content-type')).toContain('application/json');
  expect(((await chat.json()) as { choices: { message: { content: string } }[] }).choices[0]!.message.content).toBe(recordedForm29Raw());
  expect((await fetch(`${FAKE_MODEL_URL}/embeddings`)).status).toBe(404);
  expect(f.calls()).toEqual({ models: 1, chat: 1 });
  await down();
  await expect(fetch(`${FAKE_MODEL_URL}/models`)).rejects.toThrow();
});

let hauntedPath = '';
let peacefulPath = '';

test.beforeAll(async ({ browser, baseURL }) => {
  // the confirmed Form 29 is haunted (the séance); the Form 28 states no duty, so it is at peace (light)
  hauntedPath = await fileConfirmedNotice(browser, baseURL);
  const page = await browser.newPage({ baseURL });
  expect((await page.request.post('/api/specimens', { form: { specimen: 'specimen-1-form28' }, maxRedirects: 0 })).status()).toBe(303);
  peacefulPath = `/notices/${await newest(page)}`;
  await page.close();
});

for (const [vp, size] of [
  ['1440', desktop],
  ['390', phone],
] as const) {
  test(`the reading chip at ${vp}: recorded for a specimen, live for an upload the local model reads`, async ({ page }) => {
    const errors = watchErrors(page);
    await page.setViewportSize(size);
    await down();

    // Try a specimen: replayed from its recording
    expect((await page.request.post('/api/specimens', { form: { specimen: 'specimen-2-form29' }, maxRedirects: 0 })).status()).toBe(303);
    const specimenId = await newest(page);
    await page.goto(`/notices/${specimenId}`);
    const chip = headerChip(page);
    await expect(chip).toHaveCount(1);
    await expect(chip).toContainText('Recorded reading (demo)');
    await expect(chip).toHaveAttribute('data-reading', 'recorded');
    // the detail is in the chip's text for screen readers
    await expect(chip).toContainText('No model ran just now.');
    await expect(page.locator('div:has(> h1)').getByTestId('notice-status')).toHaveCount(1);
    expect(await overflowing(page)).toEqual([]);
    await shot(page, `recorded-header-${vp}`);

    await page.goto('/');
    const specimenChip = rowOf(page, specimenId).getByTestId('reading-chip');
    await expect(specimenChip).toContainText('Recorded reading (demo)');
    await expect(specimenChip).toHaveAttribute('data-reading', 'recorded');

    // an upload with no recording, read live by the fake model
    const f = await up();
    const liveId = await upload(page, `live-${vp}`);
    expect((await api(page, liveId)).status).toBe('ready');
    expect(f.calls().models).toBeGreaterThanOrEqual(1);
    expect(f.calls().chat).toBeGreaterThanOrEqual(1);
    await down();

    await page.goto('/');
    const liveRowChip = rowOf(page, liveId).getByTestId('reading-chip');
    await expect(liveRowChip).toContainText('Read live by a local model');
    await expect(liveRowChip).toHaveAttribute('data-reading', 'live');
    expect(await overflowing(page)).toEqual([]);
    await shot(page, `inbox-${vp}`);

    await page.goto(`/notices/${liveId}`);
    await expect(headerChip(page)).toContainText('Read live by a local model');
    await expect(headerChip(page)).toHaveAttribute('data-reading', 'live');
    await expect(headerChip(page)).toContainText(`${FAKE_MODEL_NAME} read this file on this machine.`);
    expect(await overflowing(page)).toEqual([]);
    await shot(page, `live-header-${vp}`);
    expect(unexpected(errors)).toEqual([]);
  });

  test(`the failure card at ${vp} offers Type it in yourself, Try reading again and the hint, with no figure`, async ({ page }) => {
    const errors = watchErrors(page);
    await page.setViewportSize(size);
    const id = await failedNotice(page, `failed-${vp}`);
    expect('reading' in (await api(page, id))).toBe(false);

    await page.goto('/');
    const row = rowOf(page, id);
    await expect(row.getByText('Couldn’t read')).toBeVisible();
    await expect(row.getByTestId('reading-chip')).toHaveCount(0);

    await page.goto(`/notices/${id}`);
    await expect(page.getByRole('heading', { name: 'This notice could not be read' })).toBeVisible();
    await expect(page.getByText(UNREACHABLE, { exact: true })).toBeVisible();
    await expect(page.getByText(HINT, { exact: true })).toBeVisible();
    await expect(page.getByTestId('reading-chip')).toHaveCount(0);

    const enter = page.getByRole('link', { name: 'Type it in yourself' });
    const retry = page.getByRole('button', { name: 'Try reading again' });
    await expect(enter).toHaveAttribute('href', `/notices/${id}/enter`);
    await expect(retry).toBeVisible();
    for (const target of [enter, retry]) expect((await target.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    // the one near-black pill on the screen
    expect(await inkPills(page)).toEqual(['Type it in yourself']);
    // no figure on a failed reading
    await expect(page.getByTestId('summary')).toHaveCount(0);
    await expect(page.locator('main')).not.toContainText('$');

    // both are reached by Tab, the primary first
    const reached: string[] = [];
    for (let i = 0; i < 40 && !(reached.includes('Type it in yourself') && reached.includes('Try reading again')); i++) {
      await page.keyboard.press('Tab');
      reached.push(await page.evaluate(() => document.activeElement?.textContent?.trim() ?? ''));
    }
    expect(reached).toContain('Type it in yourself');
    expect(reached).toContain('Try reading again');
    expect(reached.indexOf('Type it in yourself')).toBeLessThan(reached.indexOf('Try reading again'));

    expect(await overflowing(page)).toEqual([]);
    await shot(page, `failure-card-${vp}`);
    await scanScreen(page, 'honest-failure-card');
    expect(unexpected(errors)).toEqual([]);
  });

  test(`the enter page at ${vp}: light, refuses an empty submit, adds and removes lines, names a bad field`, async ({ page }) => {
    const errors = watchErrors(page);
    await page.setViewportSize(size);
    const id = await failedNotice(page, `enter-${vp}`);
    let posts = 0;
    page.on('request', (r) => {
      if (r.method() === 'POST' && new URL(r.url()).pathname === `/api/notices/${id}/manual`) posts++;
    });
    await openEnter(page, id);
    await expect(page.getByText(LEDE, { exact: true })).toBeVisible();
    // a failed notice is not haunted
    expect(await inSeance(page)).toBe(false);
    expect(await canvas(page)).toBe(LIT_CANVAS);
    await expect(page.getByRole('group', { name: 'Notice kind' })).toBeVisible();
    await expect(form29Radio(page)).not.toBeChecked();
    await expect(courierRadio(page)).not.toBeChecked();
    await expect(lineGroups(page)).toHaveCount(1);
    expect(await smallTargets(page)).toEqual([]);
    expect(await overflowing(page)).toEqual([]);
    await shot(page, `enter-empty-${vp}`);
    await scanScreen(page, 'honest-enter-empty');

    // an empty submit marks every required field, focuses the first, and posts nothing
    await submit(page).click();
    await expect(page).toHaveURL(new RegExp(`/notices/${id}/enter$`));
    await expect(form29Radio(page)).toBeFocused();
    const required = [form29Radio(page), courierRadio(page), entryNumber(page), ...Object.values(field).map((f) => f(page, 1))];
    for (const control of required) {
      await expect(control).toHaveAttribute('aria-invalid', 'true');
      await expect(control).toHaveAccessibleDescription(/\S/);
    }
    // each error is shown, under its field, by the id the control names
    for (const control of required) {
      for (const ref of ((await control.getAttribute('aria-describedby')) ?? '').split(/\s+/).filter(Boolean)) {
        await expect(page.locator(`[id="${ref}"]`)).toBeVisible();
      }
    }
    for (const fee of [/mpf/i, /hmf/i]) await expect(page.getByLabel(fee)).not.toHaveAttribute('aria-invalid', 'true');
    expect(posts).toBe(0);
    expect(await smallTargets(page)).toEqual([]);
    expect(await overflowing(page)).toEqual([]);
    await shot(page, `enter-errors-${vp}`);
    await scanScreen(page, 'honest-enter-errors');

    // a field's error clears when it changes
    await form29Radio(page).check();
    await expect(form29Radio(page)).not.toHaveAttribute('aria-invalid', 'true');
    await entryNumber(page).fill('ABC-1234567-8');
    await expect(entryNumber(page)).not.toHaveAttribute('aria-invalid', 'true');

    // Add a line moves focus to the new line; Remove line N renumbers and moves focus to the line before
    const add = page.getByRole('button', { name: 'Add a line' });
    await add.click();
    await expect(lineGroups(page)).toHaveCount(2);
    await expect(field.description(page, 2)).toBeFocused();
    await add.click();
    await field.description(page, 3).fill('Third line');
    await expect(page.getByRole('button', { name: 'Remove line 1' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Remove line 2' }).click();
    await expect(lineGroups(page)).toHaveCount(2);
    await expect(field.description(page, 2)).toHaveValue('Third line');
    await expect(field.description(page, 1)).toBeFocused();
    await expect(page.getByRole('button', { name: 'Remove line 3' })).toHaveCount(0);

    // 10 lines is the most
    for (let n = 3; n <= 10; n++) await add.click();
    await expect(lineGroups(page)).toHaveCount(10);
    await expect(add).toBeDisabled();
    await expect(page.getByText(/\b10\b[^.]*\bmost\b|\bmost\b[^.]*\b10\b/i)).toBeVisible();
    expect(await overflowing(page)).toEqual([]);
    for (let n = 10; n >= 2; n--) await page.getByRole('button', { name: `Remove line ${n}`, exact: true }).click();
    await expect(lineGroups(page)).toHaveCount(1);
    await expect(add).toBeEnabled();

    // a bad HTS code alone: that field is marked and focused, the rest are not, and nothing is posted
    await fillForm29(page, { ...LINE, hts: '6109.10' });
    await submit(page).click();
    await expect(field.hts(page, 1)).toBeFocused();
    await expect(field.hts(page, 1)).toHaveAttribute('aria-invalid', 'true');
    for (const ok of [entryNumber(page), field.description(page, 1), field.value(page, 1), field.rateText(page, 1), field.duty(page, 1)]) {
      await expect(ok).not.toHaveAttribute('aria-invalid', 'true');
    }
    expect(posts).toBe(0);
    await field.hts(page, 1).fill('6109.10.00.12');
    await expect(field.hts(page, 1)).not.toHaveAttribute('aria-invalid', 'true');
    expect(posts).toBe(0);
    expect(unexpected(errors)).toEqual([]);
  });

  test(`the enter form at ${vp} posts the typed values once and handles each server answer`, async ({ page }) => {
    const errors = watchErrors(page);
    await page.setViewportSize(size);
    const id = await failedNotice(page, `answers-${vp}`);
    const url = `**/api/notices/${id}/manual`;
    await openEnter(page, id);
    await fillForm29(page);

    // 400: the server's error is shown on the field it names, and that field gets focus
    await page.route(url, (r) => r.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ error: 'invalid', field: 'lines[0].hts' }) }));
    await submit(page).click();
    await expect(field.hts(page, 1)).toHaveAttribute('aria-invalid', 'true');
    await expect(field.hts(page, 1)).toBeFocused();
    await expect(field.hts(page, 1)).toHaveAccessibleDescription(/\S/);
    await expect(page).toHaveURL(new RegExp(`/notices/${id}/enter$`));
    await page.unroute(url);

    // a network error: a plain alert, and every typed value is kept
    await page.route(url, (r) => r.abort('failed'));
    await submit(page).click();
    await expect(page.getByRole('alert').filter({ hasText: /could not save/i })).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`/notices/${id}/enter$`));
    await expect(form29Radio(page)).toBeChecked();
    await expect(entryNumber(page)).toHaveValue('ABC-1234567-8');
    for (const k of Object.keys(field) as (keyof LineIn)[]) await expect(field[k](page, 1)).toHaveValue(LINE[k]);
    await page.unroute(url);

    // one press posts once, exactly the typed values as JSON, with the button disabled in flight; 409 opens the notice
    const posted: { json: unknown; type: string | undefined }[] = [];
    let release!: () => void;
    const held = new Promise<void>((r) => {
      release = () => r();
    });
    await page.route(url, async (r) => {
      posted.push({ json: r.request().postDataJSON(), type: r.request().headers()['content-type'] });
      await held;
      await r.fulfill({ status: 409, contentType: 'application/json', body: JSON.stringify({ error: 'not_failed' }) });
    });
    await submit(page).click();
    await expect(submit(page)).toBeDisabled();
    release();
    await expect(page).toHaveURL(new RegExp(`/notices/${id}$`));
    expect(posted).toEqual([
      {
        json: { kind: 'cbp_form_29', entryNumber: 'ABC-1234567-8', lines: [LINE], mpf: null, hmf: null },
        type: expect.stringContaining('application/json'),
      },
    ]);
    await page.unroute(url);
    // the notice is still failed (the 409 was staged), so the enter page still opens
    await expect(page.getByRole('heading', { name: 'This notice could not be read' })).toBeVisible();
    expect(unexpected(errors, /net::ERR_FAILED/)).toEqual([]);
  });

  test(`typing in a Form 29 at ${vp} leads to the notice, Typed in by you, with the engine's 165.00 beside the typed 150.00`, async ({ page }) => {
    const errors = watchErrors(page);
    await page.setViewportSize(size);
    const id = await failedNotice(page, `manual-${vp}`);
    await openEnter(page, id);
    await fillForm29(page);
    await submit(page).click();

    await expect(page).toHaveURL(new RegExp(`/notices/${id}$`));
    await expect(headerChip(page)).toContainText('Typed in by you');
    await expect(headerChip(page)).toHaveAttribute('data-reading', 'manual');
    const bad = page.locator('li[data-state=disagrees]');
    await expect(bad).toHaveCount(1);
    await expect(bad).toContainText('150.00');
    await expect(bad).toContainText('165.00');
    expect(await overflowing(page)).toEqual([]);
    await shot(page, `manual-header-${vp}`);

    const body = await api(page, id);
    expect(body.reading).toMatchObject({ kind: 'manual', label: 'Typed in by you' });
    expect(body.assessment!.lines[0]).toMatchObject({
      state: 'disagrees',
      // plain decimals in the API (assess figJson), so 150.00 comes back as '150'
      stated: { value: '150', prov: 'stated', source: 'typed in by you' },
      computed: { value: '165', prov: 'computed' },
    });

    // the enter page is only for a failed notice; an unknown id is not found
    await page.goto(`/notices/${id}/enter`);
    await expect(page).toHaveURL(new RegExp(`/notices/${id}$`));
    expect((await page.goto('/notices/no-such-notice/enter'))?.status()).toBe(404);
    expect(unexpected(errors)).toEqual([]);
  });

  test(`the chip passes axe at ${vp} in the séance and in the light`, async ({ page }) => {
    const errors = watchErrors(page);
    await page.setViewportSize(size);
    await page.goto(hauntedPath);
    await expect(headerChip(page)).toContainText('Recorded reading (demo)');
    expect(await inSeance(page)).toBe(true);
    await shot(page, `chip-seance-${vp}`);
    await scanScreen(page, 'honest-chip-seance');

    await page.goto(peacefulPath);
    await expect(page.getByRole('heading', { level: 1, name: 'CBP Form 28 · Request for information' })).toBeVisible();
    await expect(headerChip(page)).toContainText('Recorded reading (demo)');
    expect(await inSeance(page)).toBe(false);
    expect(await canvas(page)).toBe(LIT_CANVAS);
    await shot(page, `chip-light-${vp}`);
    await scanScreen(page, 'honest-chip-light');
    expect(unexpected(errors)).toEqual([]);
  });
}
