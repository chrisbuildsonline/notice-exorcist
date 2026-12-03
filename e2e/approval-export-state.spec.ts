import { expect, type Page, test } from '@playwright/test';
import { approveBox, desktop, draftIdOf, exportPill, fileConfirmedNotice, phone, watchErrors } from './helpers';

// F23: the approval and export state is the server's and survives a reload, stale toasts go, a double click or a
// tick during a save never races, and the Inbox says what it is and what its figure is. It files its own notices.

const status = (page: Page) => page.getByRole('status').filter({ hasText: 'Approved and exported' }).filter({ visible: true });
const toast = (page: Page) => page.locator('.toast-in');
const box = (page: Page) => approveBox(page).filter({ visible: true });

/** The draft as the server has it now. */
async function serverDraft(page: Page) {
  return (await (await page.request.get(`/api/drafts/${await draftIdOf(page)}`)).json()) as { state: string; hash: string; paragraphs: string[]; exported: unknown };
}

async function openExorcise(page: Page, browser: import('@playwright/test').Browser, baseURL: string | undefined, size = desktop) {
  const noticePath = await fileConfirmedNotice(browser, baseURL);
  // the ritual is F22's; these checks are about state, so it is skipped (reduced motion goes straight to the end)
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize(size);
  await page.goto(`${noticePath}/exorcise`);
  await expect(page.getByTestId('draft-state')).toHaveText('✎Draft');
  return noticePath;
}

for (const [vp, size] of [
  ['1440', desktop],
  ['390', phone],
] as const) {
  test(`at ${vp}: "Approved and exported <time>" survives a reload, and an untick forgets it`, async ({ page, browser, baseURL }) => {
    const errors = watchErrors(page);
    await openExorcise(page, browser, baseURL, size);
    await box(page).check();
    await expect(page.getByTestId('draft-state')).toHaveText('✓Approved');
    const downloading = page.waitForEvent('download');
    await exportPill(page).filter({ visible: true }).click();
    const file = (await downloading).suggestedFilename();
    const shown = new RegExp(`^✓ Approved and exported \\d.* · ${file.replace('.', '\\.')}$`);
    await expect(status(page)).toHaveText(shown);
    await page.screenshot({ path: `test-results/f23/exported-${vp}.png` });

    await page.reload();
    await expect(page.getByTestId('draft-state')).toHaveText('✓Approved');
    await expect(box(page)).toBeChecked();
    await expect(status(page)).toHaveText(shown);
    expect(await serverDraft(page)).toMatchObject({ state: 'approved', exported: { file } });
    await page.screenshot({ path: `test-results/f23/exported-reloaded-${vp}.png` });

    await box(page).uncheck();
    await expect(status(page)).toHaveCount(0);
    await page.reload();
    await expect(page.getByTestId('draft-state')).toHaveText('✎Draft');
    await expect(status(page)).toHaveCount(0);
    expect(errors).toEqual([]);
  });
}

test('a double click on the box approves once: no withdraw races the approval', async ({ page, browser, baseURL }) => {
  const errors = watchErrors(page);
  await openExorcise(page, browser, baseURL);
  const calls: string[] = [];
  page.on('request', (r) => {
    if (/\/approve$/.test(r.url())) calls.push(r.method());
  });
  // slow the approval down, so the second click lands while the first is on its way
  await page.route('**/approve', async (route) => {
    await new Promise((r) => setTimeout(r, 400));
    await route.continue();
  });
  await box(page).dblclick();
  await expect(page.getByTestId('draft-state')).toHaveText('✓Approved');
  await expect(box(page)).toBeChecked();
  expect(calls).toEqual(['POST']);
  expect((await serverDraft(page)).state).toBe('approved');
  await expect(toast(page)).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('a tick while an edit is saving waits for the save and approves the saved text: no 409, no stale toast', async ({ page, browser, baseURL }) => {
  const errors = watchErrors(page);
  await openExorcise(page, browser, baseURL);
  const statuses: number[] = [];
  page.on('response', (r) => {
    if (/\/approve$/.test(r.url())) statuses.push(r.status());
  });
  // the save is slow, so the tick lands while it is in flight
  await page.route(/\/api\/drafts\/[^/]+$/, async (route) => {
    if (route.request().method() === 'PUT') await new Promise((r) => setTimeout(r, 600));
    await route.continue();
  });
  const first = page.getByRole('textbox', { name: 'Paragraph 1', exact: true });
  await first.click();
  await page.keyboard.press('End');
  await page.keyboard.type(' Thank you.');
  // clicking the box blurs the paragraph, which starts the save
  await box(page).check();
  await expect(page.getByTestId('draft-state')).toHaveText('✓Approved');
  expect(statuses).toEqual([200]);
  const server = await serverDraft(page);
  expect(server.state).toBe('approved');
  expect(server.paragraphs[0]).toContain('Thank you.');
  await expect(toast(page)).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('an older error toast goes once the approval lands', async ({ page, browser, baseURL }) => {
  await openExorcise(page, browser, baseURL);
  await box(page).check();
  await expect(page.getByTestId('draft-state')).toHaveText('✓Approved');
  // an edit clears the approval and says so; the toast stays until something newer answers it
  const first = page.getByRole('textbox', { name: 'Paragraph 1', exact: true });
  await first.click();
  await page.keyboard.press('End');
  await page.keyboard.type(' Thanks.');
  await expect(toast(page)).toContainText('Approval cleared');
  await page.getByRole('heading', { level: 1 }).click();
  await expect(page.getByText('Saved', { exact: true })).toBeVisible();
  await box(page).check();
  await expect(page.getByTestId('draft-state')).toHaveText('✓Approved');
  await expect(toast(page)).toHaveCount(0);
});

test('a double click on Export PDF makes one PDF', async ({ page, browser, baseURL }) => {
  await openExorcise(page, browser, baseURL);
  await box(page).check();
  await expect(page.getByTestId('draft-state')).toHaveText('✓Approved');
  let exports = 0;
  page.on('request', (r) => {
    if (/\/export$/.test(r.url())) exports++;
  });
  await page.route('**/export', async (route) => {
    await new Promise((r) => setTimeout(r, 300));
    await route.continue();
  });
  const downloading = page.waitForEvent('download');
  await exportPill(page).filter({ visible: true }).dblclick();
  await downloading;
  await expect(status(page)).toHaveCount(1);
  expect(exports).toBe(1);
});

test('the Inbox says what it does, labels its figure as the recomputed total, and counts an unreadable notice apart', async ({ page }) => {
  const errors = watchErrors(page);
  await page.setViewportSize(desktop);
  // a notice with no recording: it fails to read
  const res = await page.request.post('/api/notices', {
    multipart: { file: { name: 'unknown.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n') } },
  });
  expect(res.status()).toBeLessThan(400);
  await page.goto('/');
  await expect(page.getByTestId('inbox-hero')).toHaveText(
    'Forward or upload a customs notice. Every duty and fee is recomputed in code, and every reply is a cited draft you approve.',
  );
  // the label is 'Overcharge found' once an earlier spec's overcharging specimen sits in this shared inbox
  const total = page.getByRole('group', { name: /^(Recomputed duty and fees|Overcharge found)$/ });
  await expect(total).toBeVisible();
  await expect(total.getByRole('button', { name: /^computed:/ })).toBeVisible();
  await expect.poll(async () => (await page.reload(), await page.getByText(/^recomputed across \d+ notices: /).innerText()), { timeout: 15_000 }).toMatch(/· \d+ couldn’t read$/);
  const caption = await page.getByText(/^recomputed across \d+ notices: /).innerText();
  const haunted = Number(/(\d+) haunted/.exec(caption)?.[1] ?? 0);
  // the haunted count is the rows whose pill says Haunted: an unreadable notice is never one of them
  await expect(page.getByRole('listitem').filter({ hasText: /Haunted · \d/ })).toHaveCount(haunted);
  await page.screenshot({ path: 'test-results/f23/inbox-1440.png' });
  await page.setViewportSize(phone);
  await page.screenshot({ path: 'test-results/f23/inbox-390.png' });
  expect(errors.filter((e) => !/Failed to load resource/.test(e))).toEqual([]);
});
