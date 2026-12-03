import { expect, test } from '@playwright/test';
import { desktop, emptyStore } from './helpers';

// The courier example in one click: its confirm step is pre-filled with what the specimen prints (the importer the
// reader took for the courier, and the title it read as nothing), so one press of Confirm fields enables Exorcise.
test('the courier example: one press of Confirm fields, then Exorcise this notice is a link', async ({ page }) => {
  emptyStore();
  await page.setViewportSize(desktop);
  await page.goto('/');
  await page.getByRole('button', { name: 'the courier invoice' }).click();
  await expect(page).toHaveURL(/\/notices\/[\w-]+$/);

  const form = page.getByRole('form', { name: 'Confirm fields' });
  await expect(form.getByLabel('Importer name')).toHaveValue('Marigold Thimble Studio');
  await expect(form.getByLabel('Notice type')).toHaveValue('Duty and Tax Invoice');
  await expect(page.getByRole('button', { name: 'Exorcise this notice' }).first()).toHaveAttribute('aria-disabled', 'true');

  await form.getByRole('button', { name: 'Confirm fields' }).click();
  await expect(page.getByRole('link', { name: 'Exorcise this notice' }).first()).toBeVisible();
  await expect(page.getByRole('form', { name: 'Confirm fields' })).toHaveCount(0);
});
