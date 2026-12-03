import { expect, type Page, test } from '@playwright/test';
import { scanScreen } from './a11y';
import { desktop, emptyStore, inkPills, phone, watchErrors } from './helpers';

// R4 on the empty store: it runs in the `empty-inbox` project, before any spec files a notice, and leaves the
// store empty again for inbox.spec.ts.
test.describe.configure({ mode: 'serial' });

const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/a11y/${name}.png`, fullPage: true, animations: 'disabled' });

/** The focused element as `tag:text`. */
const focused = (page: Page) =>
  page.evaluate(() => {
    const el = document.activeElement!;
    return `${el.tagName.toLowerCase()}:${(el.textContent ?? '').trim()}`;
  });

for (const [vp, size] of [
  ['1440', desktop],
  ['390', phone],
] as const) {
  test(`empty inbox at ${vp}: one pill, no figure, decorative card, keyboard and axe`, async ({ page }) => {
    const errors = watchErrors(page);
    await page.setViewportSize(size);
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Exorcise your customs notice' })).toBeVisible();
    await expect(page.getByTestId('empty-line')).toHaveCount(1);

    // one primary pill; Upload a notice is there, in the secondary style
    expect(await inkPills(page)).toEqual(['Try a specimen']);
    await expect(page.getByRole('button', { name: 'Try a specimen' })).toHaveCount(1);
    await expect(page.getByRole('button', { name: 'Upload a notice' })).toBeVisible();
    if (vp === '390') await expect(page.getByTestId('thumb-bar').getByRole('button', { name: 'Try a specimen' })).toBeInViewport();

    // nothing was computed, so the header carries no money figure (not even $0.00)
    await expect(page.getByTestId('at-stake')).toHaveCount(0);
    const header = page.locator('main h1').locator('xpath=..');
    await expect(header).toContainText('No notices yet');
    expect(await header.textContent()).not.toContain('$');

    // the specimen card is decorative: out of the accessibility tree and the tab order
    const card = page.getByTestId('specimen-card');
    await expect(card.locator('xpath=..')).toHaveAttribute('aria-hidden', 'true');
    await expect(card.locator('xpath=..')).toHaveAttribute('inert', '');
    await expect(page.getByRole('button', { name: /^(stated|computed):/ })).toHaveCount(0);

    // keyboard: the skip link, the sound toggle in the header (F28), then the pill
    await page.keyboard.press('Tab');
    expect(await focused(page)).toBe('a:Skip to main content');
    await page.keyboard.press('Tab');
    expect(await focused(page)).toBe('button:Ritual sound');
    await page.keyboard.press('Tab');
    expect(await focused(page)).toBe('button:Try a specimen');

    await shot(page, `inbox-empty-${vp}`);
    await scanScreen(page, 'inbox-empty');
    expect(errors).toEqual([]);
  });

  test(`landing at ${vp} (first 10 seconds): the stake is on the first screen, true still and counting, one click to its notice`, async ({ page }) => {
    const errors = watchErrors(page);
    await page.setViewportSize(size);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    const stated = page.getByTestId('stake-stated');
    const computed = page.getByTestId('stake-computed');
    const pill = page.getByRole('button', { name: 'Try a specimen' });
    for (const el of [stated, computed, page.getByTestId('stake-why')]) await expect(el).toBeInViewport({ ratio: 1 });
    await expect(pill).toBeInViewport({ ratio: 1 });
    // still: the server's final figures, nothing moving, no border beam
    const still = [(await stated.textContent())!, (await computed.textContent())!];
    expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
    await expect(page.getByTestId('border-beam')).toHaveCount(0);
    // the stake comes before the call to action and nothing overlaps on the first screen
    const box = async (id: string) => (await page.getByTestId(id).boundingBox())!;
    const [stake, cta, card] = [await box('stake'), await box('cta-card'), await box('specimen-card')];
    expect(stake.y + stake.height).toBeLessThanOrEqual(cta.y);
    if (vp === '1440') {
      expect(cta.x + cta.width).toBeLessThan(card.x);
      expect(cta.y + cta.height).toBeLessThanOrEqual(size.height);
    }
    await page.screenshot({ path: `test-results/landing/landing-${vp}.png`, animations: 'disabled' });

    // motion allowed: the figures count once, then read exactly what the still page read; the CTA card gets its beam
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.reload();
    await expect(page.getByTestId('border-beam')).toHaveCount(1);
    await expect(stated).toHaveText(still[0]!, { timeout: 5_000 });
    await expect(computed).toHaveText(still[1]!, { timeout: 5_000 });

    // one click opens the notice, and its own figures are the landing's
    await page.getByRole('button', { name: 'Try a specimen' }).filter({ visible: true }).click();
    await expect(page).toHaveURL(/\/notices\/[\w-]+$/);
    const body = (await (await page.request.get(page.url().replace('/notices/', '/api/notices/'))).json()) as {
      assessment: { totals: { statedTotal: { value: string }; computedTotal: { value: string } } };
    };
    const dollars = (v: string) => `$${Number(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    expect(still[0]).toContain(dollars(body.assessment.totals.statedTotal.value));
    expect(still[1]).toContain(dollars(body.assessment.totals.computedTotal.value));
    emptyStore();
    expect(errors).toEqual([]);
  });

  test(`empty inbox hero at ${vp} is a séance (F17): dark canvas, no card under the hero, glowing ghost and burning specimen`, async ({ page }) => {
    const errors = watchErrors(page);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.setViewportSize(size);
    await page.goto('/');
    const style = (selector: string, prop: string) => page.locator(selector).first().evaluate((el, p) => getComputedStyle(el).getPropertyValue(p), prop);
    expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe('rgb(13, 11, 24)');
    // the hero sits straight on the canvas; Add a notice is an ink surface with a violet edge (F18)
    expect(await style('[aria-labelledby=notices-label]', 'background-color')).toBe('rgba(0, 0, 0, 0)');
    expect(await style('[aria-labelledby=add-label]', 'background-color')).toBe('rgb(23, 19, 43)');
    expect(await style('[aria-labelledby=add-label]', 'box-shadow')).toContain('rgba(179, 166, 255, 0.16) 0px 0px 0px 1px');
    expect(await page.getByRole('heading', { name: 'Exorcise your customs notice' }).evaluate((el) => getComputedStyle(el).color)).toBe('rgb(243, 240, 255)');
    expect(await style('main .ghost-glyph', 'filter')).toContain('drop-shadow');
    // the specimen paper is an ink surface and burns on the dark; its possessed line pulses
    expect(await style('[data-testid=specimen-card]', 'background-color')).toBe('rgb(23, 19, 43)');
    await expect.poll(() => style('[data-testid=specimen-card]', 'box-shadow')).toContain('rgba(232, 89, 12, 0.32)');
    await expect(page.getByTestId('specimen-card').locator('[data-state=disagrees].glow-haunt')).toHaveCount(1);
    // the one ink pill keeps its fill and gets a violet edge
    expect(await inkPills(page)).toEqual(['Try a specimen']);
    const pill = page.getByRole('button', { name: 'Try a specimen' });
    expect(await pill.evaluate((el) => getComputedStyle(el).boxShadow)).toContain('rgba(179, 166, 255, 0.34)');
    // the labels keep their own colours: white on the ink pill, séance text-secondary on the ink-surface secondary pill
    expect(await pill.evaluate((el) => [getComputedStyle(el).backgroundColor, getComputedStyle(el).color])).toEqual(['rgb(20, 22, 28)', 'rgb(255, 255, 255)']);
    const upload = page.getByRole('button', { name: 'Upload a notice' }).filter({ visible: true });
    expect(await upload.evaluate((el) => [getComputedStyle(el).backgroundColor, getComputedStyle(el).color])).toEqual(['rgb(23, 19, 43)', 'rgb(207, 202, 230)']);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
    await page.screenshot({ path: `test-results/f17/inbox-empty-${vp}.png`, fullPage: true, animations: 'disabled' });
    expect(errors).toEqual([]);
  });
}

test('removing the last notice returns to the empty state without an error', async ({ page }) => {
  const errors = watchErrors(page);
  await page.setViewportSize(desktop);
  expect((await page.request.post('/api/specimens', { form: { specimen: 'specimen-2-form29' }, maxRedirects: 0 })).status()).toBe(303);
  await page.goto('/');
  await expect(page.getByRole('link', { name: 'CBP Form 29 · Notice of Action' })).toHaveCount(1);
  await expect(page.getByTestId('at-stake')).toContainText('$');

  emptyStore();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Exorcise your customs notice' })).toBeVisible();
  await expect(page.getByTestId('at-stake')).toHaveCount(0);
  expect(await inkPills(page)).toEqual(['Try a specimen']);
  expect(errors).toEqual([]);
});

test('at 390 the landing never scrolls sideways while the border beam travels round the call-to-action card', async ({ page }) => {
  emptyStore();
  await page.setViewportSize(phone);
  await page.goto('/');
  await expect(page.getByTestId('border-beam')).toBeAttached();
  // the beam's square went 4 to 10 px past a 390 px page as it rounded the card's right edge (juror 8)
  for (let i = 0; i < 16; i++) {
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    await page.waitForTimeout(250);
  }
});
