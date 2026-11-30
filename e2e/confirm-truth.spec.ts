import { expect, type Page, test } from '@playwright/test';
import { desktop, phone, watchErrors } from './helpers';

// F21: the confirm step tells the truth. The demo Form 29's repeated total line is asked as its printed number, and a
// value that is not an amount is named on its own field and never sent. It files its own notices.

async function openFreshForm29(page: Page) {
  expect((await page.request.post('/api/specimens', { form: { specimen: 'specimen-2-form29' }, maxRedirects: 0 })).status()).toBe(303);
  await page.goto('/');
  await page.getByRole('link', { name: 'CBP Form 29 · Notice of Action' }).first().click();
  await expect(page).toHaveURL(/\/notices\/[\w-]+$/);
}

for (const [vp, size] of [
  ['1440', desktop],
  ['390', phone],
] as const) {
  test(`confirm at ${vp}: the specimen prefill is a number, a bad value is refused inline and nothing is sent`, async ({ page }) => {
    const errors = watchErrors(page);
    await page.setViewportSize(size);
    await openFreshForm29(page);
    const form = page.getByRole('form', { name: 'Confirm fields' });
    const printed = form.getByRole('textbox', { name: 'Printed total', exact: true });

    // the prefill is the printed number, not the line's name
    await expect(printed).toHaveValue('44.50');
    await expect(printed).toHaveAttribute('inputmode', 'decimal');
    expect(Number((await printed.inputValue()).replace(/,/g, ''))).not.toBeNaN();

    let posts = 0;
    page.on('request', (r) => {
      if (r.method() === 'POST' && r.url().endsWith('/confirm')) posts++;
    });

    for (const bad of ['Merchandise Processing Fee', '-44.50', '']) {
      await printed.fill(bad);
      await form.getByRole('button', { name: 'Confirm fields' }).click();
      await expect(printed).toHaveAttribute('aria-invalid', 'true');
      await expect(printed).toBeFocused();
      await expect(printed).toHaveAccessibleDescription(/Enter an amount like 44\.50/);
      await expect(form.getByTestId('field-error')).toHaveText(/Enter an amount like 44\.50/);
    }
    if (vp === '1440') await form.screenshot({ path: 'test-results/f21/confirm-error-1440.png' });
    else await page.screenshot({ path: 'test-results/f21/confirm-error-390.png' });
    expect(posts).toBe(0);
    await expect(form).toBeVisible();

    // typing clears the error; a good value confirms
    await printed.fill('44.5');
    await expect(printed).not.toHaveAttribute('aria-invalid', 'true');
    await expect(form.getByTestId('field-error')).toHaveCount(0);
    await form.getByRole('button', { name: 'Confirm fields' }).click();
    await expect(form).toHaveCount(0);
    expect(posts).toBe(1);
    expect(errors).toEqual([]);
  });
}

test('the server refuses a non-numeric amount even when the form is skipped', async ({ page }) => {
  await openFreshForm29(page);
  const api = new URL(page.url()).pathname.replace('/notices/', '/api/notices/');
  for (const value of ['Merchandise Processing Fee', '-44.50', 'NaN']) {
    const res = await page.request.post(`${api}/confirm`, { data: { values: [{ path: 'statedTotals[2].stated', value }] } });
    expect(res.status()).toBe(400);
    expect(await res.json()).toMatchObject({ path: 'statedTotals[2].stated', error: expect.stringMatching(/amount like 44\.50/) });
  }
  const body = (await (await page.request.get(api)).json()) as { assessment: { flags: { path: string }[] } };
  expect(body.assessment.flags.map((f) => f.path)).toEqual(['statedTotals[2].stated']);
});
