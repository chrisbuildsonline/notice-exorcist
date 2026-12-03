import { expect, type Locator, type Page, test } from '@playwright/test';
import { scanScreen } from './a11y';
import { approveBox, desktop, fileConfirmedNotice, overflowing, phone, watchErrors } from './helpers';

// F22 (.kiro/specs/exorcism-moment, DESIGN.md 3.3): approving the reply plays the exorcism on the notice itself. Lines
// verify one by one, each disagreeing line gets a red wax seal with its difference, a paper ghost peels out of the
// notice carrying the total and floats off, and the room lights as it leaves. It files its own notices.

const SEANCE_CANVAS = 'rgb(13, 11, 24)';
const LIT_CANVAS = 'rgb(238, 240, 244)';
const canvas = (page: Page) => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
const inSeance = (page: Page) => page.evaluate(() => document.documentElement.matches(':has(.haunt:not([data-exorcised]))'));
const ritual = (page: Page) => page.getByTestId('ritual');
const seals = (page: Page) => ritual(page).getByTestId('seal');

/** How many lines of the notice disagree with the engine, from the API (not from the screen). */
async function disagreeing(page: Page, noticePath: string) {
  const body = (await (await page.request.get(noticePath.replace('/notices/', '/api/notices/'))).json()) as { assessment: { lines: { state: string }[] } };
  return body.assessment.lines.filter((l) => l.state === 'disagrees').length;
}

const boxes = (l: Locator) => l.evaluateAll((els) => els.map((e) => e.getBoundingClientRect()).map((r) => ({ x: r.x, y: r.y, w: r.width, h: r.height })));
type Box = { x: number; y: number; w: number; h: number };
const meet = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** No seal (at rest) overlaps a figure on the card: each sits in its own slot. */
async function sealsClearOfFigures(page: Page) {
  const figs = await boxes(ritual(page).locator('.num'));
  const marks = await boxes(ritual(page).locator('.ritual-slot'));
  expect(figs.length).toBeGreaterThan(0);
  for (const m of marks) for (const f of figs) expect(meet(m, f), JSON.stringify({ m, f })).toBe(false);
}

async function shot(page: Page, name: string) {
  await page.screenshot({ path: `test-results/exorcism/${name}.png` });
}

for (const [vp, size] of [
  ['1440', desktop],
  ['390', phone],
] as const) {
  test(`the exorcism at ${vp}: lines verify, seals stamp, the ghost leaves and the room lights`, async ({ page, browser, baseURL }) => {
    test.setTimeout(60_000);
    const noticePath = await fileConfirmedNotice(browser, baseURL);
    const errors = watchErrors(page);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.setViewportSize(size);
    await page.goto(`${noticePath}/exorcise`);
    const expected = await disagreeing(page, noticePath);
    expect(expected).toBeGreaterThan(0);

    // before: the notice opens the main column, above the draft, haunted under fog, in the séance
    await expect(ritual(page)).toHaveAttribute('data-ritual', 'haunted');
    const [card, draft] = await Promise.all([ritual(page).boundingBox(), page.getByRole('region', { name: 'Reply draft' }).boundingBox()]);
    expect(card!.y + card!.height).toBeLessThanOrEqual(draft!.y);
    await expect(ritual(page).locator('.ritual-fog')).toHaveCount(await ritual(page).locator('li').count());
    await expect(seals(page)).toHaveCount(0);
    await expect(ritual(page).getByTestId('ritual-pill')).toHaveText(`!Haunted · ${expected}`);
    expect(await canvas(page)).toBe(SEANCE_CANVAS);
    await shot(page, `before-${vp}`);

    // the tick (on phone from the approval bar after reading down the draft): the ritual plays while the room stays dark
    if (vp === '390') await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await approveBox(page).check();
    await expect(ritual(page)).toHaveAttribute('data-ritual', 'playing');
    // phone: the sticky approve bar steps aside while the moment plays, and the first seal is brought into view
    if (vp === '390') {
      await expect(page.getByTestId('thumb-bar')).toBeHidden();
      await expect(ritual(page).locator('[data-seal]').first()).toBeInViewport();
    }
    expect(await inSeance(page)).toBe(true);
    await expect(seals(page)).toHaveCount(expected);
    await expect(ritual(page).getByTestId('ghost')).toHaveCount(1);
    expect(await overflowing(page)).toEqual([]);
    // the card is on screen for it, even on a phone scrolled down to the approval bar
    await expect(ritual(page)).toBeInViewport({ ratio: 0.5 });
    await page.waitForTimeout(1200);
    expect(await overflowing(page)).toEqual([]);
    await shot(page, `mid-${vp}`);

    // the ghost lets go of the paper: the room lights as it floats away
    await expect(ritual(page)).toHaveAttribute('data-ritual', 'leaving', { timeout: 5_000 });
    expect(await inSeance(page)).toBe(false);
    await expect(ritual(page).getByTestId('ritual-pill')).toHaveText('✓Reply approved');
    expect(await overflowing(page)).toEqual([]);
    await shot(page, `leaving-${vp}`);

    // settled: the ghost is gone, the seals stay clear of every figure, the summary says what happened
    await expect(ritual(page)).toHaveAttribute('data-ritual', 'settled', { timeout: 5_000 });
    // phone: once settled, "Total off by" is on screen, above the bar that comes back
    if (vp === '390') await expect(ritual(page).getByRole('status')).toBeInViewport();
    await expect(ritual(page).getByTestId('ghost')).toHaveCount(0);
    await expect(seals(page)).toHaveCount(expected);
    await expect(ritual(page).getByRole('status')).toContainText(`${expected === 1 ? '1 line' : `${expected} lines`} sealed into your reply.`);
    await expect(ritual(page).getByRole('status')).toContainText(/Total off by\s*\$367\.37/);
    expect(await ritual(page).innerText()).not.toMatch(/refund|credit|recovered/i);
    await expect.poll(() => canvas(page)).toBe(LIT_CANVAS);
    await sealsClearOfFigures(page);
    expect(await overflowing(page)).toEqual([]);
    await ritual(page).scrollIntoViewIfNeeded();
    await shot(page, `settled-${vp}`);
    await scanScreen(page, 'exorcism-settled');
    expect(errors).toEqual([]);
  });
}

test('untick mid-ritual brings the séance back; the next tick replays it; a reload is settled at once; an edit haunts it again', async ({ page, browser, baseURL }) => {
  test.setTimeout(60_000);
  const noticePath = await fileConfirmedNotice(browser, baseURL);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.setViewportSize(desktop);
  await page.goto(`${noticePath}/exorcise`);

  await approveBox(page).check();
  await expect(ritual(page)).toHaveAttribute('data-ritual', 'playing');
  await approveBox(page).uncheck();
  await expect(ritual(page)).toHaveAttribute('data-ritual', 'haunted');
  await expect(seals(page)).toHaveCount(0);
  expect(await inSeance(page)).toBe(true);
  // the cancelled timers never light the room later
  await page.waitForTimeout(3_500);
  expect(await inSeance(page)).toBe(true);
  await expect(ritual(page)).toHaveAttribute('data-ritual', 'haunted');

  await approveBox(page).check();
  await expect(ritual(page)).toHaveAttribute('data-ritual', 'playing');
  await expect(ritual(page)).toHaveAttribute('data-ritual', 'settled', { timeout: 8_000 });

  await page.reload();
  await expect(ritual(page)).toHaveAttribute('data-ritual', 'settled');
  await expect(ritual(page).getByTestId('ghost')).toHaveCount(0);
  await expect(seals(page)).toHaveCount(await disagreeing(page, noticePath));
  expect(await inSeance(page)).toBe(false);

  const p1 = page.getByRole('textbox', { name: 'Paragraph 1', exact: true });
  await p1.click();
  await page.keyboard.press('End');
  await page.keyboard.type(' ');
  await expect(ritual(page)).toHaveAttribute('data-ritual', 'haunted');
  await expect.poll(() => inSeance(page)).toBe(true);
});

for (const [vp, size] of [
  ['1440', desktop],
  ['390', phone],
] as const) {
  test(`reduced motion at ${vp}: approval goes straight to the still end state, nothing animates`, async ({ page, browser, baseURL }) => {
    const noticePath = await fileConfirmedNotice(browser, baseURL);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize(size);
    await page.goto(`${noticePath}/exorcise`);
    await expect(ritual(page)).toHaveAttribute('data-ritual', 'haunted');
    expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
    await approveBox(page).check();
    await expect(ritual(page)).toHaveAttribute('data-ritual', 'settled');
    await expect(ritual(page).getByTestId('ghost')).toHaveCount(0);
    await expect(seals(page)).toHaveCount(await disagreeing(page, noticePath));
    await expect(ritual(page).getByRole('status')).toContainText('sealed into your reply.');
    expect(await canvas(page)).toBe(LIT_CANVAS);
    expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
    await sealsClearOfFigures(page);
    await ritual(page).scrollIntoViewIfNeeded();
    await shot(page, `reduced-${vp}`);
  });
}

for (const [vp, size] of [
  ['1440', desktop],
  ['390', phone],
] as const) {
  test(`axe at ${vp} before, during and after the ritual; the line states are read out, the seal and ghost are not`, async ({ page, browser, baseURL }) => {
    test.setTimeout(60_000);
    const noticePath = await fileConfirmedNotice(browser, baseURL);
    await page.setViewportSize(size);
    await page.goto(`${noticePath}/exorcise`);
    await scanScreen(page, 'exorcism-before');
    await page.emulateMedia({ reducedMotion: 'no-preference' });

    await approveBox(page).check();
    await expect(ritual(page)).toHaveAttribute('data-ritual', 'playing');
    await scanScreen(page, 'exorcism-mid');
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    expect(await ritual(page).getAttribute('data-ritual')).toMatch(/playing|leaving|settled/);

    const tree = await ritual(page).ariaSnapshot();
    expect(tree).toContain('Mismatch: the notice states $367.37 more than the engine computes.');
    expect(tree).not.toMatch(/exorcised|UNDER|under \$/);
    await expect(ritual(page)).toHaveAttribute('data-ritual', 'settled', { timeout: 8_000 });
    await scanScreen(page, 'exorcism-settled');
  });
}
