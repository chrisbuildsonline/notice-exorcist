import { expect, type Page, test } from '@playwright/test';
import { scanScreen } from './a11y';
import { desktop, overflowing, phone, watchErrors } from './helpers';

// F26 (.kiro/specs/mcp-stitch): the Next server looks up each line's HTS candidates and CROSS rulings through the
// tariff-mcp server over MCP, and the line panel says so with a small chip (DESIGN.md 4 Source chip). It files its
// own notice.

/** Files a fresh copy of the Form 29 specimen and returns its path. The newest notice is listed first. */
async function freshForm29(page: Page) {
  expect((await page.request.post('/api/specimens', { form: { specimen: 'specimen-2-form29' }, maxRedirects: 0 })).status()).toBe(303);
  await page.goto('/');
  await page.getByRole('link', { name: 'CBP Form 29 · Notice of Action' }).first().click();
  await expect(page).toHaveURL(/\/notices\/[\w-]+$/);
  return new URL(page.url()).pathname;
}

for (const [vp, size] of [
  ['1440', desktop],
  ['390', phone],
] as const) {
  test(`the line panel says its HTS codes and rulings came via tariff-mcp at ${vp}`, async ({ page }) => {
    const errors = watchErrors(page);
    await page.setViewportSize(size);
    const path = await freshForm29(page);
    await page.goto(`${path}?line=1`);

    const panel = page.getByRole('complementary', { name: 'Line details' });
    await expect(panel.getByRole('heading', { name: 'Line 1' })).toBeVisible();
    // one chip beside each list: HTS candidates, then CROSS rulings
    const chips = panel.getByTestId('source-chip');
    await expect(chips).toHaveCount(2);
    for (const [i, what] of ['HTS candidates', 'CROSS rulings'].entries()) {
      const c = chips.nth(i);
      await c.scrollIntoViewIfNeeded();
      await expect(c).toBeVisible();
      await expect(c).toHaveAttribute('data-via', 'tariff-mcp');
      await expect(c.locator('[aria-hidden="true"]')).toHaveText('via tariff-mcp');
      await expect(c.locator('.sr-only')).toHaveText(`${what} looked up via tariff-mcp`);
    }
    const chip = chips.first();
    await chip.scrollIntoViewIfNeeded();
    // what the server answered is on screen under it
    await expect(panel.getByTestId('hts-candidate').first()).toContainText('6302.91.00');
    await expect(panel.getByTestId('ruling').first()).toBeVisible();

    // the chip is the accent tint of the theme on screen (the séance here: the notice is haunted)
    const look = await chip.evaluate((el) => {
      const root = getComputedStyle(document.documentElement);
      const s = getComputedStyle(el);
      const box = el.getBoundingClientRect();
      return {
        bg: s.backgroundColor,
        fg: s.color,
        accent50: root.getPropertyValue('--color-accent-50').trim(),
        accent: root.getPropertyValue('--color-accent').trim(),
        radius: parseFloat(s.borderTopLeftRadius),
        height: box.height,
        right: box.right,
      };
    });
    expect(look.bg).toBe(look.accent50);
    expect(look.fg).toBe(look.accent);
    expect(look.radius).toBeGreaterThanOrEqual(look.height / 2);
    expect(look.right).toBeLessThanOrEqual(size.width);
    expect(await overflowing(page)).toEqual([]);

    await panel.screenshot({ path: `test-results/mcp-stitch/line-panel-${vp}.png`, animations: 'disabled' });
    await page.screenshot({ path: `test-results/mcp-stitch/notice-${vp}.png`, animations: 'disabled' });
    await scanScreen(page, `f26-line-panel-${vp}`);
    expect(errors).toEqual([]);
  });
}
