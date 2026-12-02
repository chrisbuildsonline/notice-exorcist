import { type BrowserContext, expect, type Page, test } from '@playwright/test';
import { desktop, watchErrors } from './helpers';

// F29 (.kiro/specs/visitor-inbox) task 6: two browsers, two inboxes. playwright.config.ts gives every context one
// shared visitor cookie; this spec clears it, so each context below starts as a new visitor and gets its own id from
// the proxy. It runs on the main server, where other specs have filed notices under the shared cookie and an email
// notice may be listed in every inbox, so it never expects an inbox to be empty.

test.use({ storageState: { cookies: [], origins: [] } });

const V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const FORM29 = 'Courier duty invoice'; // F32: Try a specimen files the courier invoice

const visitorCookie = async (ctx: BrowserContext) => (await ctx.cookies()).find((c) => c.name === 'nx_visitor');

/** The hrefs of the notice row links in the inbox, unique and sorted. */
async function inboxHrefs(page: Page): Promise<string[]> {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
  const hrefs = await page.locator('[aria-labelledby=notices-label] li a[href^="/notices/"]').evaluateAll((els) => els.map((el) => el.getAttribute('href')!));
  return [...new Set(hrefs)].sort();
}

/**
 * Presses Try a specimen on the inbox and returns the notice it gave: the notice page it landed on, or else the one
 * row link that was not in the inbox before.
 */
async function trySpecimen(page: Page, before: string[]): Promise<string> {
  await page.goto('/');
  const navigated = page.waitForEvent('framenavigated', (f) => f === page.mainFrame());
  await page.getByRole('button', { name: 'Try a specimen' }).filter({ visible: true }).first().click();
  await navigated;
  await page.waitForLoadState('domcontentloaded');
  const path = new URL(page.url()).pathname;
  if (/^\/notices\/[\w-]+$/.test(path)) return path;
  expect(path).toBe('/');
  const added = (await inboxHrefs(page)).filter((h) => !before.includes(h));
  expect(added, 'one new row in the inbox').toHaveLength(1);
  return added[0]!;
}

const listed = (page: Page, href: string) => page.locator(`[aria-labelledby=notices-label] li a[href="${href}"]`);

test('two visitors: each gets an httpOnly id, lists only its own notices, and reuses only its own specimen copy', async ({ browser, baseURL }) => {
  test.setTimeout(120_000);
  const ctxA = await browser.newContext({ baseURL, viewport: desktop });
  const ctxB = await browser.newContext({ baseURL, viewport: desktop });
  try {
    expect(await ctxA.cookies()).toEqual([]);
    expect(await ctxB.cookies()).toEqual([]);
    const pageA = await ctxA.newPage();
    const pageB = await ctxB.newPage();
    const errorsA = watchErrors(pageA);
    const errorsB = watchErrors(pageB);

    // the first visit sets the cookie: a v4 id, httpOnly, Lax, path /, and no script can read it
    const beforeA = await inboxHrefs(pageA);
    const cookieA = await visitorCookie(ctxA);
    expect(cookieA?.value).toMatch(V4);
    expect(cookieA).toMatchObject({ httpOnly: true, sameSite: 'Lax', path: '/' });
    expect(await pageA.evaluate(() => document.cookie)).not.toContain('nx_visitor');

    const beforeB = await inboxHrefs(pageB);
    const cookieB = await visitorCookie(ctxB);
    expect(cookieB?.value).toMatch(V4);
    expect(cookieB!.value).not.toBe(cookieA!.value);

    // A files a specimen; B's inbox does not list it
    const noticeA = await trySpecimen(pageA, beforeA);
    expect(beforeA).not.toContain(noticeA);
    await inboxHrefs(pageB);
    await expect(listed(pageB, noticeA)).toHaveCount(0);

    // B files its own; each inbox lists its own and not the other's
    const noticeB = await trySpecimen(pageB, await inboxHrefs(pageB));
    expect(noticeB).not.toBe(noticeA);
    const nowB = await inboxHrefs(pageB);
    expect(nowB).toContain(noticeB);
    expect(nowB).not.toContain(noticeA);

    const nowA = await inboxHrefs(pageA);
    expect(nowA).toContain(noticeA);
    expect(nowA).not.toContain(noticeB);
    expect(nowA).toEqual([...new Set([...beforeA, noticeA])].sort());
    expect(beforeB).not.toContain(noticeA);

    // A's second press reopens A's copy, not B's
    await pageA.goto('/');
    await pageA.getByRole('button', { name: 'Try a specimen' }).filter({ visible: true }).first().click();
    await pageA.waitForURL((u) => u.pathname === noticeA);
    expect(new URL(pageA.url()).pathname).not.toBe(noticeB);

    // a notice's own page stays reachable by its link from another browser, and is still not in that inbox
    await pageB.goto(noticeA);
    await expect(pageB.getByRole('heading', { level: 1, name: FORM29 })).toBeVisible();
    await inboxHrefs(pageB);
    await expect(listed(pageB, noticeA)).toHaveCount(0);

    expect(errorsA).toEqual([]);
    expect(errorsB).toEqual([]);
  } finally {
    await ctxA.close();
    await ctxB.close();
  }
});
