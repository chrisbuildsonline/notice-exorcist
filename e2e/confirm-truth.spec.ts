import { expect, test } from '@playwright/test';
import { desktop, fileStrictNotice, phone, watchErrors } from './helpers';

// F21: the confirm step tells the truth. A flagged amount is asked as its printed number, and a value that is not an
// amount is named on its own field and never sent. Since F31 the hero needs no confirm step on the main server, so
// this runs on the strict server, which flags every field, with line 1's duty left open.

const LINE1 = ['lines[0].dutyStated'] as const;

for (const [vp, size] of [
  ['1440', desktop],
  ['390', phone],
] as const) {
  test(`confirm at ${vp}: the prefill is the printed number, a bad value is refused inline and nothing is sent`, async ({ page }) => {
    const errors = watchErrors(page);
    await page.setViewportSize(size);
    const url = await fileStrictNotice(page, LINE1);
    await page.goto(`${url}?line=1`);
    const form = page.getByRole('complementary', { name: 'Line details' }).getByRole('form', { name: 'Confirm values' });
    const duty = form.getByLabel('Duty amount', { exact: true });

    // the prefill is the printed number
    await expect(duty).toHaveValue('10336.20');
    await expect(duty).toHaveAttribute('inputmode', 'decimal');

    let posts = 0;
    page.on('request', (r) => {
      if (r.method() === 'POST' && r.url().endsWith('/confirm')) posts++;
    });

    for (const bad of ['Cotton towels', '-44.50']) {
      await duty.fill(bad);
      await form.getByRole('button', { name: 'Confirm values' }).click();
      await expect(duty).toHaveAttribute('aria-invalid', 'true');
      await expect(form.getByTestId('field-error')).toHaveText(/Enter an amount like 44\.50/);
    }
    if (vp === '1440') await form.screenshot({ path: 'test-results/f21/confirm-error-1440.png' });
    else await page.screenshot({ path: 'test-results/f21/confirm-error-390.png' });
    expect(posts).toBe(0);

    // typing clears the error; the printed value confirms
    await duty.fill('10336.20');
    await expect(duty).not.toHaveAttribute('aria-invalid', 'true');
    await form.getByRole('button', { name: 'Confirm values' }).click();
    await expect(form).toHaveCount(0);
    expect(posts).toBe(1);
    expect(errors.filter((e) => !e.includes('400'))).toEqual([]);
  });
}

test('the server refuses a non-numeric amount even when the form is skipped', async ({ page }) => {
  const url = await fileStrictNotice(page, LINE1);
  const api = url.replace('/notices/', '/api/notices/');
  for (const value of ['Cotton towels', '-44.50', 'NaN']) {
    const res = await page.request.post(`${api}/confirm`, { data: { values: [{ path: LINE1[0], value }] } });
    expect(res.status()).toBe(400);
    expect(await res.json()).toMatchObject({ path: LINE1[0], error: expect.stringMatching(/amount like 44\.50/) });
  }
  const body = (await (await page.request.get(api)).json()) as { assessment: { lines: { confirm: { path: string }[] }[] } };
  expect(body.assessment.lines[0]!.confirm.map((f) => f.path)).toContain(LINE1[0]);
});
