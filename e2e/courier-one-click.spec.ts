import { expect, test } from '@playwright/test';
import { desktop, emptyStore } from './helpers';

// The courier example: the confirm step pre-fills only what the reader read (juror 8). The importer it took from the
// courier and the title it read as nothing start empty, labelled not read; typed in from the scan, one press of
// Confirm fields enables Exorcise.
test('the courier example: unread fields start empty and labelled; typed in, one press enables Exorcise', async ({ page }) => {
  emptyStore();
  await page.setViewportSize(desktop);
  await page.goto('/');
  await page.getByRole('button', { name: 'the courier invoice' }).click();
  await expect(page).toHaveURL(/\/notices\/[\w-]+$/);

  const form = page.getByRole('form', { name: 'Confirm fields' });
  await expect(form.getByLabel(/Importer name/)).toHaveValue('');
  await expect(form.getByLabel(/Notice type/)).toHaveValue('');
  await expect(form.getByText('· not read')).toHaveCount(3);
  await expect(page.getByRole('button', { name: 'Exorcise this notice' }).first()).toHaveAttribute('aria-disabled', 'true');

  await form.getByLabel(/Importer name/).fill('Marigold Thimble Studio');
  await form.getByLabel(/Importer address/).fill('9 Wrenfield Court, Portland, OR 97214');
  await form.getByLabel(/Notice type/).fill('Duty and Tax Invoice');
  await form.getByRole('button', { name: 'Confirm fields' }).click();
  await expect(page.getByRole('link', { name: 'Exorcise this notice' }).first()).toBeVisible();
  await expect(page.getByRole('form', { name: 'Confirm fields' })).toHaveCount(0);
});
