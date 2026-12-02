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

    await test.step('the hero has nothing to confirm: no confirm form, and Exorcise is the one ink pill (F31)', async () => {
      await expect(page.getByRole('form', { name: 'Confirm fields' })).toHaveCount(0);
      expect(await inkPills(page)).toEqual(['Exorcise this notice']);
      // the pointer is parked away from the figures: a hover tooltip under it is not layout
      await page.mouse.move(1, 1);
      expect(await overflowing(page)).toEqual([]);
    });

    await test.step('line 1, kitchen towels, lists towel rulings and never the exfoliating cloth', async () => {
      // the panel opens on the haunted line, the MPF; line 1 is chosen on both widths
      await page.getByRole('link', { name: /^Line 1 · / }).click();
      const panel = page.getByRole('complementary', { name: 'Line details' });
      await expect(panel.getByRole('heading', { name: 'Line 1' })).toBeVisible();
      const rulings = panel.getByTestId('ruling');
      await expect(rulings.first()).toBeVisible();
      expect(await rulings.allInnerTexts()).not.toContainEqual(expect.stringMatching(WRONG_RULING));
      for (const text of await rulings.allInnerTexts()) expect(text).toMatch(/towel/i);
      if (vp === '390') await panel.getByRole('link', { name: 'All lines' }).click();
    });

    await test.step('the reply draft cites the fee table and 19 CFR, and never the exfoliating cloth', async () => {
      const exorcise = vp === '390' ? page.getByTestId('thumb-bar').getByRole('link', { name: 'Exorcise this notice' }) : page.getByRole('link', { name: 'Exorcise this notice' }).first();
      await exorcise.click();
      await expect(page).toHaveURL(/\/notices\/[\w-]+\/exorcise$/);
      await expect(page.getByRole('heading', { level: 1, name: 'Exorcise the notice' })).toBeVisible();
      const main = await page.locator('main').innerText();
      expect(main).not.toMatch(WRONG_RULING);
      // the dispute is the MPF over its cap: its sources are the fee table and the protest rule, not a ruling
      expect(main).toContain('CBP Dec. 26-14');
      expect(main).toContain('19 CFR 174.12');
    });

    await test.step('export is gated, then the screen says the PDF was exported', async () => {
      await expect(exportPill(page).filter({ visible: true })).toHaveAttribute('aria-disabled', 'true');
      expect((await page.request.post(`/api/drafts/${await draftIdOf(page)}/export`)).status()).toBe(403);
      await expect(status(page)).toHaveCount(0);

      // phone: the bar offers the approval once the draft has been in view
      if (vp === '390') await page.getByRole('region', { name: 'Reply draft' }).scrollIntoViewIfNeeded();
      await (vp === '390' ? page.getByTestId('thumb-bar') : page).getByRole('checkbox', { name: 'I approve this exact draft' }).check();
      await expect(page.getByTestId('draft-state')).toHaveText('✓Approved');
      await expect.poll(() => inkPills(page)).toEqual(['Export PDF']);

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
