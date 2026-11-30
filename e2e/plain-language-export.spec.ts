import { readFileSync } from 'node:fs';
import { expect, type Page, test } from '@playwright/test';
import { scanScreen } from './a11y';
import { approveBox, desktop, draftIdOf, exportPill, inkPills, overflowing, phone, watchErrors } from './helpers';

// F20 (.kiro/specs/plain-language-export): the demo Form 29 from a fresh copy to the exported PDF. The confirm form
// says what each value is in plain words, only rulings about the goods are listed and cited, and the Exorcise screen
// says when the PDF was exported (DESIGN.md 4 Confirm form, 5.4 After export). It files its own notices.

const WRONG_RULING = /N362359|exfoliating/i;
const FILE = /^notice-reply-[0-9a-f]{8}\.pdf$/;

/** Files a fresh copy of the Form 29 specimen and opens it at its confirm step. The newest notice is listed first. */
async function openFreshForm29(page: Page) {
  expect((await page.request.post('/api/specimens', { form: { specimen: 'specimen-2-form29' }, maxRedirects: 0 })).status()).toBe(303);
  await page.goto('/');
  await page.getByRole('link', { name: 'CBP Form 29 · Notice of Action' }).first().click();
  await expect(page).toHaveURL(/\/notices\/[\w-]+$/);
}

/** The export status line on screen now: the header one on desktop, the sticky bar one on phone. */
const status = (page: Page) => page.getByRole('status').filter({ hasText: 'Approved and exported' }).filter({ visible: true });

for (const [vp, size] of [
  ['1440', desktop],
  ['390', phone],
] as const) {
  test(`demo Form 29 at ${vp}: plain confirm labels, relevant rulings, and a visible "Approved and exported"`, async ({ page }) => {
    test.setTimeout(90_000);
    const errors = watchErrors(page);
    await page.setViewportSize(size);
    await openFreshForm29(page);

    await test.step('the confirm form names each value as it reads on the paper', async () => {
      const form = page.getByRole('form', { name: 'Confirm fields' });
      // F21: the repeated total line is asked once, as its printed number; its printed name is the description
      const printed = form.getByRole('textbox', { name: 'Printed total', exact: true });
      await expect(form.getByRole('textbox')).toHaveCount(1);
      await expect(printed).toHaveValue('44.50');
      // where it was read is the description, not part of the name
      await expect(printed).toHaveAccessibleDescription('Printed as “Merchandise Processing Fee” · read from page 1');
      await expect(form.getByText('Name of printed total')).toHaveCount(0);
      for (const label of await form.locator('label').all()) expect(await label.evaluate((el) => getComputedStyle(el).textTransform)).toBe('none');
      // the submit is a secondary pill: no near-black pill while the Exorcise pill waits for the confirm
      expect(await inkPills(page)).toEqual([]);
      expect(await overflowing(page)).toEqual([]);
      await form.screenshot({ path: `test-results/f20/confirm-form-${vp}.png` });
      await scanScreen(page, 'f20-confirm-form');
      await form.getByRole('button', { name: 'Confirm fields' }).click();
      await expect(form).toHaveCount(0);
      expect(await inkPills(page)).toEqual(['Exorcise this notice']);
    });

    await test.step('line 1, kitchen towels, lists towel rulings and never the exfoliating cloth', async () => {
      if (vp === '390') await page.getByRole('link', { name: /^Line 1 · / }).click();
      const panel = page.getByRole('complementary', { name: 'Line details' });
      await expect(panel.getByRole('heading', { name: 'Line 1' })).toBeVisible();
      const rulings = panel.getByTestId('ruling');
      await expect(rulings.first()).toBeVisible();
      expect(await rulings.allInnerTexts()).not.toContainEqual(expect.stringMatching(WRONG_RULING));
      for (const text of await rulings.allInnerTexts()) expect(text).toMatch(/towel/i);
      if (vp === '390') await panel.getByRole('link', { name: 'All lines' }).click();
    });

    await test.step('the reply draft cites a towel ruling, not the exfoliating cloth', async () => {
      const exorcise = vp === '390' ? page.getByTestId('thumb-bar').getByRole('link', { name: 'Exorcise this notice' }) : page.getByRole('link', { name: 'Exorcise this notice' }).first();
      await exorcise.click();
      await expect(page).toHaveURL(/\/notices\/[\w-]+\/exorcise$/);
      await expect(page.getByRole('heading', { level: 1, name: 'Exorcise the notice' })).toBeVisible();
      const main = await page.locator('main').innerText();
      expect(main).not.toMatch(WRONG_RULING);
      expect(main).toContain('N352117');
    });

    await test.step('export is gated, then the screen says the PDF was exported', async () => {
      await expect(exportPill(page).filter({ visible: true })).toHaveAttribute('aria-disabled', 'true');
      expect((await page.request.post(`/api/drafts/${await draftIdOf(page)}/export`)).status()).toBe(403);
      await expect(status(page)).toHaveCount(0);

      await (vp === '390' ? page.getByTestId('thumb-bar') : page).getByRole('checkbox', { name: 'I approve this exact draft' }).check();
      await expect(page.getByTestId('draft-state')).toHaveText('✓Approved');
      expect(await inkPills(page)).toEqual(['Export PDF']);

      const downloading = page.waitForEvent('download');
      await exportPill(page).filter({ visible: true }).click();
      const file = await downloading;
      expect(file.suggestedFilename()).toMatch(FILE);
      expect(new TextDecoder().decode(readFileSync((await file.path())!).subarray(0, 5))).toBe('%PDF-');

      await expect(status(page)).toHaveCount(1);
      // F23: with the time it was exported, in the reader's local time
      await expect(status(page)).toHaveText(new RegExp(`^✓ Approved and exported \\d.* · ${file.suggestedFilename().replace('.', '\\.')}$`));
      // the status sits under the visible pill: the header on desktop, the sticky bar on phone
      const where = vp === '390' ? page.getByTestId('thumb-bar') : page.locator('main');
      await expect(where.getByRole('status').filter({ hasText: 'Approved and exported' }).filter({ visible: true })).toHaveCount(1);
      // the pill is still the one near-black pill and can export again (pointer off it, so no hover shade)
      await page.mouse.move(0, 0);
      await expect.poll(() => inkPills(page)).toEqual(['Export PDF']);
      await expect(exportPill(page).filter({ visible: true })).not.toHaveAttribute('aria-disabled', 'true');
      expect(await overflowing(page)).toEqual([]);
      await page.screenshot({ path: `test-results/f20/exported-${vp}.png`, animations: 'disabled' });
      await scanScreen(page, 'f20-exported');
    });

    await test.step('an edit clears the approval, and the status with it', async () => {
      const first = page.getByTestId('draft-block').first();
      await first.click();
      await page.keyboard.press('End');
      await page.keyboard.type(' Thank you.');
      await expect(approveBox(page).filter({ visible: true })).not.toBeChecked();
      await expect(status(page)).toHaveCount(0);
      await expect(exportPill(page).filter({ visible: true })).toHaveAttribute('aria-disabled', 'true');
    });

    expect(errors).toEqual([]);
  });
}
