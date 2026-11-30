import { expect, type Page, test } from '@playwright/test';
import { desktop, emptyStore, inkPills, overflowing, phone, smallTargets, watchErrors } from './helpers';

// F19 (exorcism-flow R1.1, R1.7 to R1.9): in an Inbox with notices `Try a specimen` is the one near-black pill, in the
// header on desktop and the thumb bar on a phone, with `Upload a notice` beside it as secondary (DESIGN.md 5.1). The
// button reopens a copy of the specimen nobody has confirmed yet, so presses never pile up copies, and it never lands on
// a copy whose values were confirmed: that one is the user's work, so the next press files a fresh copy, which starts
// at the confirm step like any new notice.
test.describe.configure({ mode: 'serial' });

/** A review shot of the whole page. The séance's fixed layers draw in the first viewport only, so it stretches the viewport. */
async function f19(page: Page, name: string) {
  const size = page.viewportSize()!;
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  await page.setViewportSize({ width: size.width, height: Math.max(size.height, height) });
  await page.screenshot({ path: `test-results/f19/${name}.png`, animations: 'disabled' });
  await page.setViewportSize(size);
}

const tryIt = (page: Page) => page.getByRole('button', { name: /^Try a specimen/ }).filter({ visible: true });
const form29s = (page: Page) => page.getByRole('link', { name: 'CBP Form 29 · Notice of Action' });
const confirmForm = (page: Page) => page.getByRole('form', { name: 'Confirm fields' });

/** Presses Try a specimen and returns where the server sent the browser (`/` after filing, the notice when reused). */
async function press(page: Page): Promise<string> {
  const answer = page.waitForResponse((r) => new URL(r.url()).pathname === '/api/specimens');
  await tryIt(page).click();
  const res = await answer;
  expect(res.status()).toBe(303);
  const to = res.headers().location!;
  await page.waitForURL((u) => u.pathname === to);
  return to;
}

test.beforeAll(async ({ browser, baseURL }) => {
  // One untouched Form 29 copy and nothing else, so the presses below have one outcome each. Every other spec files
  // its own notices, so emptying the store here is safe (as demo.spec.ts does).
  emptyStore();
  const page = await browser.newPage({ baseURL });
  expect((await page.request.post('/api/specimens', { form: { specimen: 'specimen-2-form29' }, maxRedirects: 0 })).status()).toBe(303);
  await page.close();
});

test('populated inbox at 1440: Try a specimen is the one ink pill in the header, Upload a notice the secondary', async ({ page }) => {
  const errors = watchErrors(page);
  await page.setViewportSize(desktop);
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Exorcise your customs notice' })).toHaveCount(0);
  await expect(form29s(page).first()).toBeVisible();

  expect(await inkPills(page)).toEqual(['Try a specimen']);
  // one specimen control on the screen, not a second link in the Add a notice card
  await expect(page.getByRole('button', { name: /Try a specimen/ })).toHaveCount(1);
  const pill = tryIt(page);
  const upload = page.getByRole('button', { name: 'Upload a notice' }).filter({ visible: true });
  await expect(upload).toHaveCount(1);

  // both in the header row with the title, the pill top-right (DESIGN.md 4), level with Upload
  const title = (await page.getByRole('heading', { level: 1, name: 'Inbox' }).boundingBox())!;
  const p = (await pill.boundingBox())!;
  const u = (await upload.boundingBox())!;
  const list = (await page.locator('[aria-labelledby=notices-label]').boundingBox())!;
  expect(p.y + p.height).toBeLessThan(list.y);
  expect(p.height).toBe(52);
  expect(u.y).toBe(p.y);
  expect(u.x + u.width).toBeLessThan(p.x);
  expect(p.x).toBeGreaterThan(title.x + 600);

  // a haunted inbox is a séance: the ink pill keeps its fill and gets the violet edge; Upload is an ink surface
  expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe('rgb(13, 11, 24)');
  expect(await pill.evaluate((el) => [getComputedStyle(el).backgroundColor, getComputedStyle(el).color])).toEqual(['rgb(20, 22, 28)', 'rgb(255, 255, 255)']);
  expect(await pill.evaluate((el) => getComputedStyle(el).boxShadow)).toContain('rgba(179, 166, 255, 0.34)');
  expect(await upload.evaluate((el) => [getComputedStyle(el).backgroundColor, getComputedStyle(el).color])).toEqual(['rgb(23, 19, 43)', 'rgb(207, 202, 230)']);

  await f19(page, 'inbox-1440');
  expect(errors).toEqual([]);
});

test('populated inbox at 390: Try a specimen is the one ink pill, in the sticky thumb bar', async ({ page }) => {
  const errors = watchErrors(page);
  await page.setViewportSize(phone);
  await page.goto('/');
  await expect(form29s(page).first()).toBeVisible();

  expect(await inkPills(page)).toEqual(['Try a specimen']);
  const bar = page.getByTestId('thumb-bar');
  await expect(bar).toHaveCount(1);
  const pill = bar.getByRole('button', { name: 'Try a specimen' });
  await expect(pill).toBeInViewport();
  expect(await bar.evaluate((el) => getComputedStyle(el).position)).toBe('fixed');
  const b = (await bar.boundingBox())!;
  expect(Math.abs(b.y + b.height - phone.height)).toBeLessThanOrEqual(1);
  const p = (await pill.boundingBox())!;
  expect(p.height).toBe(56);
  expect(p.y).toBeGreaterThan(phone.height * (2 / 3));
  // upload stays on the phone, in the Add a notice card
  await expect(page.getByText('Drop a PDF or photo')).toBeAttached();
  expect(await overflowing(page)).toEqual([]);
  expect(await smallTargets(page)).toEqual([]);

  // Tab reaches the pill with the header, right after the amount at stake's source tag and before any row
  const stops: (string | undefined)[] = [];
  for (let i = 0; i < 3; i++) {
    await page.keyboard.press('Tab');
    stops.push(await page.evaluate(() => document.activeElement?.textContent?.trim()));
  }
  expect(stops).toEqual(['Skip to main content', 'computed', 'Try a specimen']);

  await page.screenshot({ path: 'test-results/f19/inbox-390.png', animations: 'disabled' });
  expect(errors).toEqual([]);
});

test('after the review, a second press files a fresh copy at the confirm step; pressing again reopens it, no new row', async ({ page }) => {
  const errors = watchErrors(page);
  await page.setViewportSize(desktop);
  await page.goto('/');

  // the first press opens the untouched copy, at its confirm step
  const first = await press(page);
  expect(first).toMatch(/^\/notices\/[\w-]+$/);
  await expect(page.getByRole('heading', { level: 1, name: 'CBP Form 29 · Notice of Action' })).toBeVisible();
  await expect(confirmForm(page)).toBeVisible();
  await expect(page.locator('#exorcise-why')).toHaveText('Confirm the flagged values first');

  // the review: confirm the flagged values
  await confirmForm(page).getByRole('button', { name: 'Confirm fields' }).click();
  await expect(confirmForm(page)).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Exorcise this notice' }).first()).toBeVisible();

  // pressed again: not the confirmed copy, but a fresh one, back in the inbox
  await page.goto('/');
  await expect(form29s(page)).toHaveCount(1);
  expect(await press(page), 'a second press must not reopen the copy already confirmed').toBe('/');
  await expect(form29s(page)).toHaveCount(2);
  await f19(page, 'inbox-fresh-copy-1440');

  // pressed once more: that fresh copy opens, still to be confirmed, and no third copy is filed
  const second = await press(page);
  expect(second).toMatch(/^\/notices\/[\w-]+$/);
  expect(second).not.toBe(first);
  await expect(confirmForm(page)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Exorcise this notice' }).first()).toHaveAttribute('aria-disabled', 'true');
  await f19(page, 'fresh-copy-confirm-1440');
  await page.goto('/');
  await expect(form29s(page)).toHaveCount(2);
  expect(errors).toEqual([]);
});
