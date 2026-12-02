import { expect, type Page, test } from '@playwright/test';

// Runs after inbox.spec.ts on the same store (workers: 1); each test files the notices it needs.
test.describe.configure({ mode: 'serial' });

const desktop = { width: 1280, height: 900 };
const phone = { width: 390, height: 844 };
const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/f10/${name}.png`, fullPage: true });
/** A second server whose reader confirms nothing below 0.96, so every recorded field (read at 0.95) is flagged. */
const STRICT = 'http://localhost:3211';

function watchErrors(page: Page) {
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(e.message));
  return errors;
}

const inkPills = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('button, a, label')]
      .filter((el) => getComputedStyle(el).backgroundColor === 'rgb(20, 22, 28)' && el.getClientRects().length > 0 && el.offsetParent !== null)
      .map((el) => el.textContent?.trim()),
  );

const overflowing = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('body *')]
      .filter((el) => el.closest('[popover]') === null)
      .filter((el) => el.getBoundingClientRect().right > window.innerWidth + 1)
      // Clipped by an ancestor that hides overflow and itself fits (the haunt mist tiles): it cannot widen the page.
      .filter((el) => {
        for (let a = el.parentElement; a && a !== document.body; a = a.parentElement)
          if (/hidden|clip/.test(getComputedStyle(a).overflowX) && a.getBoundingClientRect().right <= window.innerWidth + 1) return false;
        return true;
      })
      .map((el) => `${el.tagName.toLowerCase()}.${el.className}`.slice(0, 120)),
  );

/** Files the Form 29 specimen on `base` and opens it from the inbox, the way a user would. */
async function openForm29(page: Page, base = '') {
  const res = await page.request.post(`${base}/api/specimens`, { form: { specimen: 'specimen-2-form29' }, maxRedirects: 0 });
  expect(res.status()).toBe(303);
  await page.goto(`${base}/`);
  await page.getByRole('link', { name: 'CBP Form 29 · Notice of Action' }).first().click();
  await expect(page).toHaveURL(/\/notices\/[\w-]+$/);
}

test('notice view at desktop width: summary, haunted paper and the side panel with citations', async ({ page }) => {
  const errors = watchErrors(page);
  await page.setViewportSize(desktop);
  await openForm29(page);

  await expect(page.getByRole('heading', { level: 1, name: 'CBP Form 29 · Notice of Action' })).toBeVisible();
  await expect(page.getByTestId('notice-status')).toHaveText(/Haunted · 1/);
  // the planted error is said to be planted, with no claim about how often it happens in the wild
  await expect(page.getByTestId('planted-note')).toHaveText('A synthetic specimen: its error is planted to show what the engine checks.');
  // a favicon at the exact path browsers ask for
  const icon = await page.request.get('/favicon.ico');
  expect([icon.status(), icon.headers()['content-type']]).toEqual([200, 'image/x-icon']);
  await expect(page.getByText('Entry ZZ9-0423518-7')).toBeVisible();

  const summary = page.getByTestId('summary');
  await expect(summary.getByTestId('notice-says')).toContainText('$17,519.09');
  await expect(summary.getByTestId('notice-says').getByRole('button', { name: /^stated:/ })).toBeVisible();
  await expect(summary.getByTestId('recomputed')).toContainText('$17,151.72');
  await expect(summary.getByTestId('recomputed').getByRole('button', { name: /^computed:/ })).toBeVisible();
  await expect(summary.getByTestId('difference')).toContainText('$367.37');

  // the disagreeing row, the MPF charged with no cap, keeps the stated figure and shows the computed one beside it
  const bad = page.locator('[data-state=disagrees]');
  await expect(bad).toHaveCount(1);
  await expect(bad).toContainText('Disagrees');
  await expect(bad).toContainText('Merchandise Processing Fee');
  const figs = await bad.locator('.num').allTextContents();
  expect(figs).toEqual(['$1,038.23', '$670.86']);
  await expect(bad.getByRole('button', { name: /^stated:/ })).toBeVisible();
  await expect(bad.getByRole('button', { name: /^computed:/ })).toBeVisible();
  await expect(page.locator('[data-state=verified]')).toHaveCount(4);
  await expect(page.getByTestId('fog')).toHaveCount(1);

  // the panel opens on the haunted line, the fee
  const panel = page.getByRole('complementary', { name: 'Line details' });
  await expect(panel.getByRole('heading', { name: /Merchandise Processing Fee/ })).toBeVisible();
  await expect(panel.getByText('What this means')).toBeVisible();
  // a duty line carries its HTS candidates and rulings
  await page.getByRole('link', { name: /^Line 1 · / }).click();
  await expect(page).toHaveURL(/\?line=1$/);
  await expect(panel.getByRole('heading', { name: /Line 1/ })).toBeVisible();
  await expect(panel.getByTestId('explanation')).toContainText('9.2%');
  await expect(panel.getByText('Candidates, not a final classification')).toBeVisible();
  const candidates = panel.getByTestId('hts-candidate');
  await expect(candidates.first()).toContainText('6302.91.00');
  await expect(candidates.first().getByRole('link', { name: /USITC/ })).toHaveAttribute('href', /hts\.usitc\.gov/);
  const rulings = panel.getByTestId('ruling');
  expect(await rulings.count()).toBeGreaterThan(0);
  await expect(rulings.first().getByRole('link')).toHaveAttribute('href', /rulings\.cbp\.gov\/ruling\/[NH]\d+/);

  // nothing to confirm on the hero (F31): the one primary action, Exorcise, is open
  await expect(page.getByRole('link', { name: 'Exorcise this notice' }).first()).toBeVisible();
  expect(await inkPills(page)).toEqual(['Exorcise this notice']);
  await shot(page, 'notice-desktop');

  // selecting another line moves the panel and the accent outline
  await page.getByRole('link', { name: /^Line 2 · / }).click();
  await expect(page).toHaveURL(/\?line=2$/);
  await expect(panel.getByRole('heading', { name: /Line 2/ })).toBeVisible();
  await expect(page.locator('li[aria-current=true]')).toContainText('Line 2');
  expect(errors).toEqual([]);
});

test('reduced motion: nothing pulses and the glow stays static', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize(desktop);
  await page.goto('/');
  await page.getByRole('link', { name: 'CBP Form 29 · Notice of Action' }).first().click();
  const bad = page.locator('[data-state=disagrees]');
  const style = await bad.evaluate((el) => ({ anim: getComputedStyle(el).animationName, shadow: getComputedStyle(el).boxShadow }));
  expect(style.anim).toBe('none');
  expect(style.shadow).not.toBe('none');
});

test('notice view at phone width: one job per screen, line view on tap', async ({ page }) => {
  const errors = watchErrors(page);
  await page.setViewportSize(phone);
  await page.goto('/');
  await page.getByRole('link', { name: 'CBP Form 29 · Notice of Action' }).first().click();
  await expect(page.getByTestId('summary')).toBeVisible();
  await expect(page.getByRole('complementary', { name: 'Line details' })).toBeHidden();
  await expect(page.getByTestId('thumb-bar').getByRole('link', { name: 'Exorcise this notice' })).toBeInViewport();
  // the pointer is parked away from the figures: a hover tooltip under it is not layout (as demo.spec.ts does)
  await page.mouse.move(1, 1);
  expect(await overflowing(page)).toEqual([]);
  await shot(page, 'notice-phone');

  await page.getByRole('link', { name: /^Line 1 · / }).click();
  const panel = page.getByRole('complementary', { name: 'Line details' });
  await expect(panel).toBeVisible();
  await expect(page.getByTestId('summary')).toBeHidden();
  await expect(panel.getByText('Candidates, not a final classification')).toBeVisible();
  expect(await overflowing(page)).toEqual([]);
  await shot(page, 'notice-phone-line');
  await panel.getByRole('link', { name: 'All lines' }).click();
  await expect(page.getByTestId('summary')).toBeVisible();
  expect(errors).toEqual([]);
});

test('a low-confidence line must be confirmed before it is calculated', async ({ page }) => {
  const errors = watchErrors(page);
  await expect.poll(() => page.request.get(STRICT).then((r) => r.status()).catch(() => 0), { timeout: 60_000 }).toBe(200);
  await page.setViewportSize(desktop);
  await openForm29(page, STRICT);

  const line1 = page.locator('li', { has: page.getByRole('link', { name: /^Line 1 · / }) });
  await expect(line1).toHaveAttribute('data-state', 'confirm');
  await expect(line1).toContainText('Confirm');
  await expect(line1.getByRole('button', { name: /^computed:/ })).toHaveCount(0);
  await expect(page.getByTestId('recomputed')).not.toContainText('$');

  await line1.getByRole('link').click();
  const panel = page.getByRole('complementary', { name: 'Line details' });
  const form = panel.getByRole('form', { name: 'Confirm values' });
  await expect(form.getByLabel('Duty rate', { exact: true })).toHaveValue('9.2%');
  await expect(form.getByLabel('Duty amount', { exact: true })).toHaveValue('10336.20');
  // a malformed correction is refused in plain words and nothing is calculated
  await form.getByLabel('Duty amount', { exact: true }).fill('about 385');
  await form.getByRole('button', { name: 'Confirm values' }).click();
  // F21: checked in the browser, named on its own field, nothing sent
  await expect(form.getByLabel('Duty amount', { exact: true })).toHaveAttribute('aria-invalid', 'true');
  await expect(form.getByTestId('field-error')).toContainText('Enter an amount like 44.50');
  await expect(line1).toHaveAttribute('data-state', 'confirm');

  await form.getByLabel('Duty amount', { exact: true }).fill('10336.20');
  await form.getByRole('button', { name: 'Confirm values' }).click();
  // every line duty on this notice is right: confirmed as printed, line 1 checks out
  await expect(line1).toHaveAttribute('data-state', 'verified');
  await expect(line1).toContainText('$10,336.20');
  await shot(page, 'notice-confirmed');
  // the browser logs the deliberate 400 as a failed resource load; nothing else may error
  expect(errors.filter((e) => !e.includes('400'))).toEqual([]);
});
