import { expect, type Page, test } from '@playwright/test';
import { scanScreen } from './a11y';
import { approveBox, desktop, fileConfirmedNotice, inkPills, overflowing, phone, watchErrors } from './helpers';

// F17, DESIGN.md 3.2: while a screen is haunted the room goes dark around the lit document (the séance): deep
// ink-violet canvas, violet glow, denser violet mist, the possessed line and the paper burning brighter. At peace and
// after an approved reply the page is lit again. Read from computed styles. It files its own notices.
test.describe.configure({ mode: 'serial' });

const SEANCE_CANVAS = 'rgb(13, 11, 24)';
const LIT_CANVAS = 'rgb(238, 240, 244)';
const SEANCE_INK = 'rgb(243, 240, 255)';
const INK = 'rgb(20, 22, 28)';
const WHITE = 'rgb(255, 255, 255)';
const EMBER = '232, 89, 12';
const HALO_STILL = `rgb(${EMBER}) 0px 0px 0px 2px, rgba(${EMBER}, 0.42) 0px 0px 28px 4px`;
const AURA_STILL = `rgba(${EMBER}, 0.16) 0px 0px 0px 1px, rgba(${EMBER}, 0.32) 0px 0px 64px 8px`;
const SEANCE_RING = '2px solid rgb(179, 166, 255)';
const LIT_RING = '2px solid rgb(91, 61, 245)';

let noticePath = '';
let peacefulPath = '';

test.beforeAll(async ({ browser, baseURL }) => {
  noticePath = await fileConfirmedNotice(browser, baseURL);
  const page = await browser.newPage({ baseURL });
  // The Form 28 asks for information and states no duty: at peace, so lit.
  expect((await page.request.post('/api/specimens', { form: { specimen: 'specimen-1-form28' }, maxRedirects: 0 })).status()).toBe(303);
  await page.goto('/');
  peacefulPath = (await page.locator('[aria-labelledby=notices-label] li a').first().getAttribute('href'))!;
  await page.close();
});

const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/f17/${name}.png`, fullPage: true, animations: 'disabled' });
const canvas = (page: Page) => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
const inSeance = (page: Page) => page.evaluate(() => document.documentElement.matches(':has(.haunt:not([data-exorcised]))'));
const css = (page: Page, selector: string, prop: string) => page.locator(selector).first().evaluate((el, p) => getComputedStyle(el).getPropertyValue(p), prop);
const animations = (page: Page) => page.evaluate(() => document.getAnimations().map((a) => (a as CSSAnimation).animationName ?? a.constructor.name));

for (const [vp, size] of [
  ['1440', desktop],
  ['390', phone],
] as const) {
  test(`the haunted notice at ${vp} is a séance: dark canvas, lit paper, a burning possessed line`, async ({ page }) => {
    const errors = watchErrors(page);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.setViewportSize(size);
    await page.goto(noticePath);

    expect(await inSeance(page)).toBe(true);
    expect(await canvas(page)).toBe(SEANCE_CANVAS);
    // the violet glow is on the canvas
    expect(await page.evaluate(() => getComputedStyle(document.body).backgroundImage)).toContain('rgba(91, 61, 245, 0.2)');
    // text on the canvas is light; the paper stays a lit white page with ink text
    expect(await css(page, 'main h1', 'color')).toBe(SEANCE_INK);
    expect(await css(page, '[aria-label="The notice, line by line"]', 'background-color')).toBe(WHITE);
    expect(await css(page, '[data-state=disagrees] .text-body', 'color')).toBe(INK);
    expect(await css(page, '[data-testid=summary]', 'background-color')).toBe(WHITE);

    // denser violet mist over the dark
    expect(await css(page, '[data-testid=haunt-fog] .haunt-mist', 'background-color')).toBe('rgba(124, 112, 196, 0.18)');

    // the disagreeing line: the glow class, flickering awake then pulsing with the séance halo
    const bad = page.locator('[data-state=disagrees]');
    await expect(bad).toHaveCount(1);
    await expect(bad).toHaveClass(/\bglow-haunt\b/);
    expect(await css(page, '[data-state=disagrees]', 'animation-name')).toBe('haunt-flicker, pulse-h');
    await expect.poll(() => css(page, '[data-state=disagrees]', 'box-shadow'), { timeout: 5_000 }).toContain(`rgba(${EMBER}, 0.42)`);
    // the paper burns brighter on the dark
    expect(await css(page, '[data-aura=haunt]', 'animation-name')).toBe('aura-h');
    await expect.poll(() => css(page, '[data-aura=haunt]', 'box-shadow')).toContain(`rgba(${EMBER}, 0.32)`);

    // the one near-black pill, with its violet edge so it reads on the dark
    expect(await inkPills(page)).toEqual(['Exorcise this notice']);
    const pill = page.getByRole('link', { name: 'Exorcise this notice' }).filter({ visible: true });
    expect(await pill.evaluate((el) => getComputedStyle(el).boxShadow)).toContain('rgba(179, 166, 255, 0.34)');
    // its label stays white on the ink fill
    expect(await pill.evaluate((el) => [getComputedStyle(el).backgroundColor, getComputedStyle(el).color])).toEqual([INK, WHITE]);
    if (vp === '390') expect(await overflowing(page)).toEqual([]);

    await page.emulateMedia({ reducedMotion: 'reduce' });
    await shot(page, `notice-${vp}`);
    await scanScreen(page, 'seance-notice');
    expect(errors).toEqual([]);
  });
}

test('reduced motion: the séance keeps a static halo and aura, and nothing animates', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize(desktop);
  await page.goto(noticePath);
  expect(await canvas(page)).toBe(SEANCE_CANVAS);
  expect(await animations(page)).toEqual([]);
  expect(await css(page, '[data-state=disagrees]', 'animation-name')).toBe('none');
  expect(await css(page, '[data-state=disagrees]', 'box-shadow')).toBe(HALO_STILL);
  expect(await css(page, '[data-aura=haunt]', 'box-shadow')).toBe(AURA_STILL);
});

for (const [vp, size] of [
  ['1440', desktop],
  ['390', phone],
] as const) {
  test(`the Inbox with haunted notices at ${vp} is a séance, its list a lit surface`, async ({ page }) => {
    const errors = watchErrors(page);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize(size);
    await page.goto('/');
    expect(await canvas(page)).toBe(SEANCE_CANVAS);
    expect(await css(page, 'main h1', 'color')).toBe(SEANCE_INK);
    expect(await css(page, '[aria-labelledby=notices-label]', 'background-color')).toBe(WHITE);
    expect(await css(page, '[aria-labelledby=notices-label] [data-testid=row-title]', 'color')).toBe(INK);
    expect((await inkPills(page)).length).toBeLessThanOrEqual(1);
    if (vp === '390') expect(await overflowing(page)).toEqual([]);
    await shot(page, `inbox-${vp}`);
    await scanScreen(page, 'seance-inbox');
    expect(errors).toEqual([]);
  });
}

test('the focus ring is the séance accent on the canvas and the accent inside a surface', async ({ page }) => {
  await page.setViewportSize(desktop);
  await page.goto(`${noticePath}?line=1`);
  await page.keyboard.press('Tab');
  const back = page.getByRole('link', { name: 'Inbox', exact: true });
  await back.focus();
  await expect(back).toHaveCSS('outline', SEANCE_RING);
  const math = page.getByRole('complementary', { name: 'Line details' }).getByRole('button', { name: 'See the math' });
  await math.focus();
  await expect(math).toHaveCSS('outline', LIT_RING);
});

test('approving the reply lights the room; unticking brings the séance back', async ({ page }) => {
  const errors = watchErrors(page);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.setViewportSize(desktop);
  await page.goto(`${noticePath}/exorcise`);
  expect(await canvas(page)).toBe(SEANCE_CANVAS);
  expect(await css(page, 'main h1', 'color')).toBe(SEANCE_INK);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await shot(page, 'exorcise-draft-1440');
  await scanScreen(page, 'seance-exorcise');
  await page.emulateMedia({ reducedMotion: 'no-preference' });

  await approveBox(page).check();
  await expect(page.getByTestId('draft-state')).toHaveText('✓Approved');
  await expect.poll(() => canvas(page)).toBe(LIT_CANVAS);
  expect(await inSeance(page)).toBe(false);
  expect(await css(page, 'main h1', 'color')).toBe(INK);
  await expect.poll(async () => Number(await css(page, '[data-testid=haunt-fog]', 'opacity')), { timeout: 4_000 }).toBe(0);
  await shot(page, 'exorcise-approved-1440');

  await approveBox(page).uncheck();
  await expect(page.getByTestId('draft-state')).toHaveText('✎Draft');
  await expect.poll(() => canvas(page)).toBe(SEANCE_CANVAS);
  expect(errors).toEqual([]);
});

test('an at-peace notice is lit: no séance', async ({ page }) => {
  await page.setViewportSize(desktop);
  await page.goto(peacefulPath);
  await expect(page.getByTestId('notice-status')).toContainText('At peace');
  expect(await inSeance(page)).toBe(false);
  expect(await canvas(page)).toBe(LIT_CANVAS);
  expect(await css(page, 'main h1', 'color')).toBe(INK);
});
