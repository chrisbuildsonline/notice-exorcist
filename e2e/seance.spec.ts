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
// F18: the surfaces go dark too, with a violet glow edge; status tints go dark with a light word.
const SEANCE_SURFACE = 'rgb(23, 19, 43)';
const SURFACE_EDGE = 'rgba(179, 166, 255, 0.16) 0px 0px 0px 1px';
const SURFACE_GLOW = 'rgba(91, 61, 245, 0.24)';
const SEANCE_MUTED = 'rgb(33, 28, 54)';
const SEANCE_SECONDARY = 'rgb(207, 202, 230)';
const SEANCE_HAUNT = ['rgb(58, 29, 36)', 'rgb(255, 177, 143)'];
const SEANCE_CHIP = ['rgb(43, 35, 80)', 'rgb(179, 166, 255)'];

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

/**
 * A whole-page screenshot as a scrolled browser sees it. A full-page capture draws fixed layers (the canvas glows,
 * the mist) in its first viewport only, so the viewport is stretched to the page height for the shot (DESIGN.md 3.2).
 */
async function shot(page: Page, name: string) {
  const size = page.viewportSize()!;
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  await page.setViewportSize({ width: size.width, height: Math.max(size.height, height) });
  await page.screenshot({ path: `test-results/f18/${name}.png`, animations: 'disabled' });
  await page.setViewportSize(size);
}
const canvas = (page: Page) => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
const inSeance = (page: Page) => page.evaluate(() => document.documentElement.matches(':has(.haunt:not([data-exorcised]))'));
const css = (page: Page, selector: string, prop: string) => page.locator(selector).first().evaluate((el, p) => getComputedStyle(el).getPropertyValue(p), prop);
const animations = (page: Page) => page.evaluate(() => document.getAnimations().map((a) => (a as CSSAnimation).animationName ?? a.constructor.name));

for (const [vp, size] of [
  ['1440', desktop],
  ['390', phone],
] as const) {
  test(`the haunted notice at ${vp} is a séance: dark canvas, ink surfaces, a burning possessed line`, async ({ page }) => {
    const errors = watchErrors(page);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.setViewportSize(size);
    await page.goto(noticePath);

    expect(await inSeance(page)).toBe(true);
    expect(await canvas(page)).toBe(SEANCE_CANVAS);
    // the violet glow is on the canvas
    expect(await page.evaluate(() => getComputedStyle(document.body).backgroundImage)).toContain('rgba(91, 61, 245, 0.2)');
    // text on the canvas is light; F18: the paper and the summary are ink surfaces with light text and a violet edge
    expect(await css(page, 'main h1', 'color')).toBe(SEANCE_INK);
    expect(await css(page, '[aria-label="The notice, line by line"]', 'background-color')).toBe(SEANCE_SURFACE);
    expect(await css(page, '[data-state=disagrees] .text-body', 'color')).toBe(SEANCE_INK);
    expect(await css(page, '[data-testid=summary]', 'background-color')).toBe(SEANCE_SURFACE);
    const summaryShadow = await css(page, '[data-testid=summary]', 'box-shadow');
    expect(summaryShadow).toContain(SURFACE_EDGE);
    expect(summaryShadow).toContain(SURFACE_GLOW);
    // figures stay legible: light digits, a dark provenance chip with light text
    expect(await css(page, '[data-testid=notice-says] .num', 'color')).toBe(SEANCE_INK);
    const chip = page.getByTestId('summary').getByRole('button', { name: /^stated: / }).first();
    expect(await chip.evaluate((el) => [getComputedStyle(el).backgroundColor, getComputedStyle(el).color])).toEqual([SEANCE_MUTED, SEANCE_SECONDARY]);
    // the possessed row's tint and its pill go dark with a light word; the ember edge stays
    await expect.poll(() => css(page, '[data-state=disagrees]', 'background-color'), { timeout: 5_000 }).toBe(SEANCE_HAUNT[0]);
    const linePill = page.locator('[data-state=disagrees] .rounded-full').filter({ hasText: 'Disagrees' });
    expect(await linePill.evaluate((el) => [getComputedStyle(el).backgroundColor, getComputedStyle(el).color])).toEqual(SEANCE_HAUNT);
    expect(await page.locator('[data-state=disagrees]').evaluate((el) => getComputedStyle(el, '::before').backgroundColor)).toBe(`rgb(${EMBER})`);
    if (vp === '1440') {
      const panel = page.getByRole('complementary', { name: 'Line details' });
      expect(await panel.evaluate((el) => [getComputedStyle(el).backgroundColor, getComputedStyle(el).color])).toEqual([SEANCE_SURFACE, SEANCE_INK]);
      expect(await panel.evaluate((el) => getComputedStyle(el).boxShadow)).toContain(SURFACE_EDGE);
    }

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
  test(`the Inbox with haunted notices at ${vp} is a séance, its list an ink surface`, async ({ page }) => {
    const errors = watchErrors(page);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize(size);
    await page.goto('/');
    expect(await canvas(page)).toBe(SEANCE_CANVAS);
    expect(await css(page, 'main h1', 'color')).toBe(SEANCE_INK);
    expect(await css(page, '[aria-labelledby=notices-label]', 'background-color')).toBe(SEANCE_SURFACE);
    expect(await css(page, '[aria-labelledby=notices-label]', 'box-shadow')).toContain(SURFACE_EDGE);
    expect(await css(page, '[aria-labelledby=add-label]', 'background-color')).toBe(SEANCE_SURFACE);
    expect(await css(page, '[aria-labelledby=notices-label] [data-testid=row-title]', 'color')).toBe(SEANCE_INK);
    // a haunted notice's pill goes dark with a light word
    const pill = page.locator('[aria-labelledby=notices-label] .pill-haunted').first();
    expect(await pill.evaluate((el) => [getComputedStyle(el).backgroundColor, getComputedStyle(el).color])).toEqual(SEANCE_HAUNT);
    expect((await inkPills(page)).length).toBeLessThanOrEqual(1);
    if (vp === '390') expect(await overflowing(page)).toEqual([]);
    await shot(page, `inbox-${vp}`);
    await scanScreen(page, 'seance-inbox');
    expect(errors).toEqual([]);
  });
}

test('the focus ring is the séance accent on the canvas and inside an ink surface', async ({ page }) => {
  await page.setViewportSize(desktop);
  await page.goto(`${noticePath}?line=1`);
  await page.keyboard.press('Tab');
  const back = page.getByRole('link', { name: 'Inbox', exact: true });
  await back.focus();
  await expect(back).toHaveCSS('outline', SEANCE_RING);
  const math = page.getByRole('complementary', { name: 'Line details' }).getByRole('button', { name: 'See the math' });
  await math.focus();
  await expect(math).toHaveCSS('outline', SEANCE_RING);
});

test('approving the reply lights the room; unticking brings the séance back', async ({ page }) => {
  const errors = watchErrors(page);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.setViewportSize(desktop);
  await page.goto(`${noticePath}/exorcise`);
  expect(await canvas(page)).toBe(SEANCE_CANVAS);
  expect(await css(page, 'main h1', 'color')).toBe(SEANCE_INK);
  // F18: the reply draft and the approval card are ink surfaces with a violet edge, not white boxes
  for (const name of ['Reply draft', 'Approve']) {
    const card = page.getByRole('region', { name, exact: true });
    expect(await card.evaluate((el) => getComputedStyle(el).backgroundColor), name).toBe(SEANCE_SURFACE);
    expect(await card.evaluate((el) => getComputedStyle(el).boxShadow), name).toContain(SURFACE_EDGE);
  }
  expect(await css(page, '[data-testid=draft-block]', 'color')).toBe(SEANCE_INK);
  const cite = page.locator('[data-token^="cite:"]').first();
  expect(await cite.evaluate((el) => [getComputedStyle(el).backgroundColor, getComputedStyle(el).color])).toEqual(SEANCE_CHIP);
  // a letter figure is its amount alone (F36 R4), in the paragraph's séance ink
  const fig = page.locator('[data-token^="fig:"]').first();
  expect(await fig.evaluate((el) => getComputedStyle(el).color)).toBe(SEANCE_INK);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await shot(page, 'exorcise-draft-1440');
  await scanScreen(page, 'seance-exorcise');
  await page.emulateMedia({ reducedMotion: 'no-preference' });

  await approveBox(page).check();
  await expect(page.getByTestId('draft-state')).toHaveText('✓Approved');
  // F22 (DESIGN.md 3.3): the room stays dark while the ritual plays on the notice, and lights as its ghost leaves
  expect(await inSeance(page)).toBe(true);
  await expect(page.getByTestId('ritual')).toHaveAttribute('data-ritual', 'leaving', { timeout: 6_000 });
  expect(await inSeance(page)).toBe(false);
  // the fog lifts and the room comes back to calm over 900ms: the tokens fade on the root, no white flash
  const fades = await page.evaluate(() =>
    document.getAnimations().filter((a) => a instanceof CSSTransition && (a.effect as KeyframeEffect | null)?.target === document.documentElement).map((a) => (a as CSSTransition).transitionProperty),
  );
  expect(fades).toEqual(expect.arrayContaining(['--color-canvas', '--color-surface', '--color-ink', '--canvas-glow']));
  // halfway through, the room is between dark and lit (sampled by seeking the fade, not by sleeping)
  const halfway = await page.evaluate(() => {
    const fadesNow = document.getAnimations().filter((a) => a instanceof CSSTransition && a.transitionProperty.startsWith('--color-'));
    for (const a of fadesNow) {
      a.pause();
      a.currentTime = 450;
    }
    const bg = getComputedStyle(document.body).backgroundColor;
    for (const a of fadesNow) a.finish();
    return bg;
  });
  expect([SEANCE_CANVAS, LIT_CANVAS]).not.toContain(halfway);
  // the one ink pill does not fade in from light: it is ink from the first frame
  await expect.poll(() => inkPills(page)).toEqual(['Export PDF']);
  await expect.poll(() => canvas(page)).toBe(LIT_CANVAS);
  await expect.poll(() => css(page, 'main h1', 'color')).toBe(INK);
  await expect.poll(() => page.getByRole('region', { name: 'Reply draft' }).evaluate((el) => getComputedStyle(el).backgroundColor)).toBe(WHITE);
  await expect.poll(async () => Number(await css(page, '[data-testid=haunt-fog]', 'opacity')), { timeout: 4_000 }).toBe(0);
  await shot(page, 'exorcise-approved-1440');

  await approveBox(page).uncheck();
  await expect(page.getByTestId('draft-state')).toHaveText('✎Draft');
  await expect.poll(() => canvas(page)).toBe(SEANCE_CANVAS);
  await expect.poll(() => page.getByRole('region', { name: 'Reply draft' }).evaluate((el) => getComputedStyle(el).backgroundColor)).toBe(SEANCE_SURFACE);
  expect(errors).toEqual([]);
});

test('reduced motion: approval lights the room at once, with nothing animating', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize(desktop);
  await page.goto(`${noticePath}/exorcise`);
  expect(await canvas(page)).toBe(SEANCE_CANVAS);
  await approveBox(page).check();
  await expect(page.getByTestId('draft-state')).toHaveText('✓Approved');
  expect(await animations(page)).toEqual([]);
  expect(await canvas(page)).toBe(LIT_CANVAS);
  expect(await page.getByRole('region', { name: 'Reply draft' }).evaluate((el) => getComputedStyle(el).backgroundColor)).toBe(WHITE);
  expect(await css(page, '[data-testid=haunt-fog]', 'opacity')).toBe('0');
  await approveBox(page).uncheck();
  await expect(page.getByTestId('draft-state')).toHaveText('✎Draft');
  expect(await canvas(page)).toBe(SEANCE_CANVAS);
});

test('the Exorcise screen at 390 is a séance with ink surfaces, and its end scrolls clear of the thumb bar', async ({ page }) => {
  const errors = watchErrors(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize(phone);
  await page.goto(`${noticePath}/exorcise`);
  expect(await canvas(page)).toBe(SEANCE_CANVAS);
  expect(await page.getByRole('region', { name: 'Reply draft' }).evaluate((el) => getComputedStyle(el).backgroundColor)).toBe(SEANCE_SURFACE);
  expect(await page.getByTestId('thumb-bar').locator('label').evaluate((el) => getComputedStyle(el).backgroundColor)).toBe(SEANCE_SURFACE);
  expect(await overflowing(page)).toEqual([]);
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  const bar = (await page.getByTestId('thumb-bar').boundingBox())!;
  const card = (await page.getByRole('region', { name: 'Approve', exact: true }).boundingBox())!;
  expect(card.y + card.height).toBeLessThanOrEqual(bar.y);
  await shot(page, 'exorcise-draft-390');
  await scanScreen(page, 'seance-exorcise');
  expect(errors).toEqual([]);
});

/** Mean colour of a strip at the left edge of the viewport, from a real (not full-page) screenshot. */
async function gutter(page: Page) {
  const png = await page.screenshot({ animations: 'disabled' });
  return page.evaluate(async (b64) => {
    const img = new Image();
    img.src = `data:image/png;base64,${b64}`;
    await img.decode();
    const c = Object.assign(document.createElement('canvas'), { width: img.width, height: img.height });
    const ctx = c.getContext('2d')!;
    ctx.drawImage(img, 0, 0);
    const d = ctx.getImageData(0, 0, 40, img.height).data;
    const sum = [0, 0, 0];
    for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) sum[k]! += d[i + k]!;
    return sum.map((s) => s / (d.length / 4));
  }, png.toString('base64'));
}

test('in a scrolled browser the séance glow and mist reach the bottom of a tall page', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize(desktop);
  await page.goto(noticePath);
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  expect(height).toBeGreaterThan(desktop.height + 200);
  const top = await gutter(page);
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(200);
  const bottom = await gutter(page);
  // plain seance-canvas is rgb(13, 11, 24): the glow and the violet mist lift the blue well above it at both ends
  expect(top[2]!).toBeGreaterThan(24 + 6);
  expect(bottom[2]!).toBeGreaterThan(24 + 6);
  await page.screenshot({ path: 'test-results/f18/notice-scrolled-bottom-1440.png', animations: 'disabled' });
});

test('at 390 line 1 sits above the sticky Exorcise pill on first load, and the last line scrolls clear of it', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize(phone);
  await page.goto(noticePath);
  const lines = page.getByRole('region', { name: 'The notice, line by line' }).locator('li.line');
  const pill = page.getByTestId('thumb-bar').getByRole('link', { name: 'Exorcise this notice' });
  const first = (await lines.first().boundingBox())!;
  const pillBox = (await pill.boundingBox())!;
  expect(first.y + first.height).toBeLessThanOrEqual(pillBox.y);
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  const last = (await lines.last().boundingBox())!;
  const bar = (await page.getByTestId('thumb-bar').boundingBox())!;
  expect(last.y + last.height).toBeLessThanOrEqual(bar.y);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: 'test-results/f18/notice-first-screen-390.png', animations: 'disabled' });
});

test('an at-peace notice is lit: no séance', async ({ page }) => {
  await page.setViewportSize(desktop);
  await page.goto(peacefulPath);
  await expect(page.getByTestId('notice-status')).toContainText('All figures match');
  expect(await inSeance(page)).toBe(false);
  expect(await canvas(page)).toBe(LIT_CANVAS);
  expect(await css(page, 'main h1', 'color')).toBe(INK);
});
