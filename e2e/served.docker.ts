import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { approveBox, exportPill } from './helpers';

// Run by `bun run docker:check` against the app container (playwright.docker.config.ts), not by `bun run e2e`.
// Try a specimen on the empty inbox opens the notice it files (F28); on a populated inbox it files a copy and goes back
// to the inbox, or opens a copy filed earlier that is not confirmed yet. Either way the copy starts at the confirm step.
test('the container serves the inbox and the specimen flow to a PDF, with no key', async ({ page }) => {
  await page.goto('/');
  const rows = page.getByRole('link', { name: 'CBP Form 29 · Notice of Action' });
  const before = await rows.count();
  const answer = page.waitForResponse((r) => new URL(r.url()).pathname === '/api/specimens');
  await page.getByRole('button', { name: 'Try a specimen' }).filter({ visible: true }).click();
  if ((await answer).headers().location === '/') {
    // filed: the newest row is the copy just filed
    await expect(rows).toHaveCount(before + 1);
    await rows.first().click();
  }
  await expect(page).toHaveURL(/\/notices\/[\w-]+$/);
  await expect(page.locator('[data-state=disagrees]')).toHaveCount(1);
  // F26: the image has bun, so the line panel's lists came from tariff-mcp over MCP
  await expect(page.getByRole('complementary', { name: 'Line details' }).locator('[data-testid=source-chip][data-via=tariff-mcp]').first()).toBeAttached();

  const form = page.getByRole('form', { name: 'Confirm fields' });
  await form.getByRole('button', { name: 'Confirm fields' }).click();
  await expect(form).toHaveCount(0);
  await expect(page.getByTestId('difference')).toContainText('$331.20');
  await page.getByRole('link', { name: 'Exorcise this notice' }).first().click();
  await expect(page).toHaveURL(/\/notices\/[\w-]+\/exorcise$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Exorcise the notice' })).toBeVisible();
  await expect(page.getByTestId('draft-block').first()).toBeVisible();

  // the image's Chromium prints the export
  await approveBox(page).check();
  const downloading = page.waitForEvent('download');
  await exportPill(page).click();
  const bytes = readFileSync((await (await downloading).path())!);
  expect(bytes.subarray(0, 5).toString()).toBe('%PDF-');
});
