import { expect, type Page, test } from '@playwright/test';
import { confirmAsRead, desktop, emptyStore, phone } from './helpers';

// F20 R5: the README screenshots, taken from the running app on the three specimens into test-results/readme/.
// They are copied to docs/screenshots/ by hand. A full-page capture draws fixed layers (the canvas glows, the mist)
// in its first viewport only, so each page shot is taken with the viewport stretched to the page height
// (DESIGN.md 3.2 Full height), which shows the ink cards and the whole séance glow. Each haunted screen is checked
// to be in the séance first. It empties the store, as demo.spec.ts does: every other spec files its own notices.
test.describe.configure({ mode: 'serial' });

const SEANCE_CANVAS = 'rgb(13, 11, 24)';
const SEANCE_SURFACE = 'rgb(23, 19, 43)';
const OUT = 'test-results/readme';

let noticePath = '';

test.beforeAll(async ({ browser, baseURL }) => {
  emptyStore();
  const page = await browser.newPage({ baseURL });
  // filed oldest first: the Inbox lists the newest first, so the haunted Form 29 leads
  for (const specimen of ['specimen-1-form28', 'specimen-3-courier', 'specimen-2-form29'])
    expect((await page.request.post('/api/specimens', { form: { specimen }, maxRedirects: 0 })).status()).toBe(303);
  await page.goto('/');
  noticePath = (await page.getByRole('link', { name: 'CBP Form 29 · Notice of Action' }).first().getAttribute('href'))!;
  await confirmAsRead(page.request, noticePath);
  await page.close();
});

/** The screen is a séance: the dark canvas, and every card an ink surface (DESIGN.md 3.2, F18). */
async function expectSeance(page: Page, surfaces: string) {
  expect(await page.evaluate(() => document.documentElement.matches(':has(.haunt:not([data-exorcised]))'))).toBe(true);
  expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe(SEANCE_CANVAS);
  const cards = page.locator(surfaces);
  expect(await cards.count()).toBeGreaterThan(0);
  for (const bg of await cards.evaluateAll((els) => els.map((el) => getComputedStyle(el).backgroundColor))) expect(bg).toBe(SEANCE_SURFACE);
}

/** The whole page at the viewport width, with the viewport stretched to the page height for the shot. */
async function pageShot(page: Page, name: string) {
  const size = page.viewportSize()!;
  // A taller viewport can grow the page (the sticky side panel is as tall as the viewport allows), so stretch until
  // the whole page fits. The shot is the viewport, so the fixed glow and mist reach its bottom edge.
  for (let i = 0; i < 5; i++) {
    const [page_, view] = await page.evaluate(() => [document.documentElement.scrollHeight, window.innerHeight]);
    if (page_! <= view!) break;
    await page.setViewportSize({ width: size.width, height: page_! });
  }
  const [full, view] = await page.evaluate(() => [document.documentElement.scrollHeight, window.innerHeight]);
  expect(full, `${name}: the page fits the stretched viewport`).toBeLessThanOrEqual(view!);
  await page.screenshot({ path: `${OUT}/${name}.png`, animations: 'disabled' });
  await page.setViewportSize(size);
}

async function open(page: Page, path: string, size: { width: number; height: number }) {
  // still glows: the haunt layer at its resting state, nothing caught mid-pulse (DESIGN.md 3.1 Reduced motion)
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize(size);
  await page.goto(path);
  await page.waitForFunction(() => document.fonts.status === 'loaded');
}

for (const [suffix, size] of [
  ['', desktop],
  ['-390', phone],
] as const) {
  test(`README shots${suffix || ' at 1440'}: the haunted Inbox and Form 29 in the séance`, async ({ page }) => {
    await open(page, '/', size);
    await expect(page.getByRole('listitem').filter({ hasText: 'CBP Form 29 · Notice of Action' }).getByText(/Haunted/)).toBeVisible();
    await expectSeance(page, '[aria-labelledby=notices-label]');
    await pageShot(page, `inbox${suffix}`);

    await open(page, noticePath, size);
    await expect(page.locator('[data-state=disagrees]')).toHaveCount(1);
    await expectSeance(page, '[data-testid=summary], [aria-label="The notice, line by line"]');
    await pageShot(page, `notice${suffix}`);
  });
}

test('README shots at 1440: the calculation drawer and the Exorcise draft', async ({ page }) => {
  // line 1, the towels: the panel opens on the disagreeing MPF row unless a line is chosen
  await open(page, `${noticePath}?line=1`, desktop);
  await page.getByRole('complementary', { name: 'Line details' }).getByRole('button', { name: 'See the math' }).click();
  const dialog = page.getByRole('dialog', { name: 'How line 1 was computed' });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByTestId('formula')).toContainText('$10,336.20');
  await expectSeance(page, 'dialog[open] [data-testid=calc-panel]');
  // an overlay on the viewport: shot at 1440×900, as the user sees it
  await page.screenshot({ path: `${OUT}/drawer.png`, animations: 'disabled' });

  await open(page, `${noticePath}/exorcise`, desktop);
  await expect(page.getByRole('heading', { level: 1, name: 'Exorcise the notice' })).toBeVisible();
  await expect(page.getByTestId('draft-state')).toHaveText('✎Draft');
  await expectSeance(page, 'section[aria-label=Approve]');
  await pageShot(page, 'exorcise');

  // F22: after the tick, the end state of the exorcism (reduced motion goes straight to it): seals, checks, the lit room
  await page.getByRole('checkbox', { name: 'I approve this exact draft' }).check();
  await expect(page.getByTestId('ritual')).toHaveAttribute('data-ritual', 'settled');
  await expect(page.getByTestId('ritual').getByTestId('seal')).toHaveCount(1);
  await pageShot(page, 'exorcised');
});
