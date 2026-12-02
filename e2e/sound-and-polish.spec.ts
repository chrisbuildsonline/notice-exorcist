import { expect, type Page, test } from '@playwright/test';
import { scanScreen } from './a11y';
import { approveBox, desktop, emptyStore, fileConfirmedNotice, inkPills, overflowing, phone, STRICT, watchErrors } from './helpers';

// F28 (.kiro/specs/ritual-sound-polish): the optional ritual sound, and four fixes from the last review (the confirm
// conflict, the skip link in the séance, the phone layout, Try a specimen opening the notice). No test plays sound:
// an init script replaces window.AudioContext with a stub that records what the app asks of it. It files its own
// notices; the Try a specimen and axe cases empty the main store first (as demo.spec.ts and specimen-button.spec.ts do).

const VIEWPORTS = [
  ['1440', desktop],
  ['390', phone],
] as const;

const SEANCE_CANVAS = 'rgb(13, 11, 24)';
const LIT_CANVAS = 'rgb(238, 240, 244)';
const INK = 'rgb(20, 22, 28)';

const shot = (page: Page, name: string, fullPage = false) => page.screenshot({ path: `test-results/f28/${name}.png`, fullPage, animations: 'disabled' });
/** The browser logs a deliberate 4xx (the 409 of a conflict) as a failed resource load; nothing else may error. */
const unexpected = (errors: string[]) => errors.filter((e) => !/status of 4\d\d/.test(e));
const inSeance = (page: Page) => page.evaluate(() => document.documentElement.matches(':has(.haunt:not([data-exorcised]))'));
const canvas = (page: Page) => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
const ritual = (page: Page) => page.getByTestId('ritual');

// ---------------------------------------------------------------------------------------------------------------
// The AudioContext stub. It runs in the page before any app script, so the app only ever sees this one.

type Played = { node: 'oscillator' | 'buffer'; loop: boolean; hz: number; at: number };
type AudioLog = { made: number; resumed: number; closed: number; closedAt: number[]; starts: Played[]; stops: Played[]; mediaPlays: number };

function installAudioStub() {
  const log = { made: 0, resumed: 0, closed: 0, closedAt: [] as number[], starts: [] as unknown[], stops: [] as unknown[], mediaPlays: 0 };
  (window as unknown as { __audio: typeof log }).__audio = log;
  const param = (v: number) => {
    const p = {
      value: v,
      defaultValue: v,
      setValueAtTime(x: number) {
        p.value = x;
        return p;
      },
      linearRampToValueAtTime: () => p,
      exponentialRampToValueAtTime: () => p,
      setTargetAtTime: () => p,
      setValueCurveAtTime: () => p,
      cancelScheduledValues: () => p,
      cancelAndHoldAtTime: () => p,
    };
    return p;
  };
  const node = (ctx: unknown) => ({ context: ctx, connect: (t: unknown) => t, disconnect() {}, addEventListener() {}, removeEventListener() {} });
  const scheduled = (ctx: unknown, kind: 'oscillator' | 'buffer') => {
    const n: Record<string, unknown> & { loop?: boolean; frequency?: { value: number } } = { ...node(ctx), onended: null };
    const rec = () => ({ node: kind, loop: !!n.loop, hz: n.frequency ? n.frequency.value : 0, at: performance.now() });
    n.start = () => void log.starts.push(rec());
    n.stop = () => void log.stops.push(rec());
    return n;
  };
  class FakeAudioContext {
    sampleRate = 48000;
    state = 'running';
    destination = node(this);
    listener = {};
    private t0 = performance.now();
    constructor() {
      log.made++;
    }
    get currentTime() {
      return (performance.now() - this.t0) / 1000;
    }
    createGain() {
      return { ...node(this), gain: param(1) };
    }
    createBiquadFilter() {
      return { ...node(this), type: 'lowpass', frequency: param(350), Q: param(1), gain: param(0), detune: param(0) };
    }
    createOscillator() {
      return Object.assign(scheduled(this, 'oscillator'), { type: 'sine', frequency: param(440), detune: param(0) });
    }
    createBufferSource() {
      return Object.assign(scheduled(this, 'buffer'), { buffer: null, loop: false, playbackRate: param(1), detune: param(0) });
    }
    createBuffer(channels: number, length: number, sampleRate: number) {
      const data = Array.from({ length: channels }, () => new Float32Array(length));
      return {
        numberOfChannels: channels,
        length,
        sampleRate,
        duration: length / sampleRate,
        getChannelData: (c: number) => data[c],
        copyToChannel: (src: Float32Array, c: number) => data[c]!.set(src),
        copyFromChannel() {},
      };
    }
    resume() {
      log.resumed++;
      this.state = 'running';
      return Promise.resolve();
    }
    suspend() {
      this.state = 'suspended';
      return Promise.resolve();
    }
    close() {
      log.closed++;
      log.closedAt.push(performance.now());
      this.state = 'closed';
      return Promise.resolve();
    }
    addEventListener() {}
    removeEventListener() {}
  }
  const w = window as unknown as Record<string, unknown>;
  w.AudioContext = FakeAudioContext;
  w.webkitAudioContext = FakeAudioContext;
  HTMLMediaElement.prototype.play = function play() {
    log.mediaPlays++;
    return Promise.resolve();
  };
}

const audio = (page: Page) => page.evaluate(() => (window as unknown as { __audio: AudioLog }).__audio);
const now = (page: Page) => page.evaluate(() => performance.now());
/** Thuds are oscillators set to an audible pitch; the wind's swell is a 0.08 Hz oscillator. */
const thudsAfter = (a: AudioLog, t: number) => a.starts.filter((s) => s.at > t && s.node === 'oscillator' && s.hz > 20);
const rustlesAfter = (a: AudioLog, t: number) => a.starts.filter((s) => s.at > t && s.node === 'buffer' && !s.loop);
const windStarts = (a: AudioLog) => a.starts.filter((s) => s.node === 'buffer' && s.loop);

// ---------------------------------------------------------------------------------------------------------------
// The toggle.

const toggle = (page: Page) => page.locator('header').getByRole('button', { name: 'Ritual sound', exact: true });
const icon = (page: Page) => toggle(page).locator('svg[data-sound-icon]');
const stored = (page: Page) => page.evaluate(() => localStorage.getItem('ritual-sound'));

async function expectOff(page: Page) {
  await expect(toggle(page)).toHaveCount(1);
  await expect(toggle(page)).toHaveAttribute('aria-pressed', 'false');
  await expect(toggle(page)).toHaveAttribute('title', 'Ritual sound is off');
  await expect(toggle(page)).toHaveText('Ritual sound');
  await expect(icon(page)).toHaveAttribute('data-sound-icon', 'off');
  expect(await toggle(page).getAttribute('aria-label')).toBeNull();
}

async function expectOn(page: Page) {
  await expect(toggle(page)).toHaveCount(1);
  await expect(toggle(page)).toHaveAttribute('aria-pressed', 'true');
  await expect(toggle(page)).toHaveAttribute('title', 'Ritual sound is on');
  // the name does not change with the state (WCAG 2.5.3)
  await expect(toggle(page)).toHaveText('Ritual sound');
  await expect(icon(page)).toHaveAttribute('data-sound-icon', 'on');
  expect(await toggle(page).getAttribute('aria-label')).toBeNull();
}

/** The toggle is the header's last element, at its right end. */
const atHeaderEnd = (page: Page) =>
  page.evaluate(() => {
    const header = document.querySelector('header')!;
    const button = [...header.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Ritual sound');
    if (!button) return 'no toggle in the header';
    if (!header.lastElementChild?.contains(button)) return 'not the last element of the header';
    const gap = header.getBoundingClientRect().right - button.getBoundingClientRect().right;
    return gap <= 1 ? 'ok' : `${Math.round(gap)}px from the right end`;
  });

async function ensureSound(page: Page, on: boolean) {
  if ((await toggle(page).getAttribute('aria-pressed')) !== String(on)) await toggle(page).click();
  if (on) await expectOn(page);
  else await expectOff(page);
}

/** How many lines of a notice disagree with the engine, from the API: one thud each. */
async function disagreeing(page: Page, noticePath: string) {
  const body = (await (await page.request.get(noticePath.replace('/notices/', '/api/notices/'))).json()) as { assessment: { lines: { state: string }[] } };
  return body.assessment.lines.filter((l) => l.state === 'disagrees').length;
}

for (const [vp, size] of VIEWPORTS) {
  test(`the sound toggle at ${vp}: off by default, no context before a press, kept across pages, and the ritual's cues`, async ({ page, browser, baseURL }) => {
    test.setTimeout(120_000);
    const errors = watchErrors(page);
    await page.addInitScript(installAudioStub);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.setViewportSize(size);
    const noticePath = await fileConfirmedNotice(browser, baseURL);

    // off on every page with a header, and nothing is made by loading or scrolling
    for (const path of ['/', noticePath, `${noticePath}/exorcise`]) {
      await page.goto(path);
      await expectOff(page);
      await expect(page.getByRole('button', { name: 'Ritual sound' })).toHaveCount(1);
      expect((await toggle(page).boundingBox())!.height).toBeGreaterThanOrEqual(44);
      expect(await atHeaderEnd(page), path).toBe('ok');
      await page.mouse.wheel(0, 900);
      await page.waitForTimeout(300);
      expect((await audio(page)).made, path).toBe(0);
    }
    await page.goto('/');
    await page.locator('header').screenshot({ path: `test-results/f28/header-off-${vp}.png` });

    // pressed: on, stored, one context made in the gesture, and the wind on the haunted inbox
    expect(await inSeance(page)).toBe(true);
    await toggle(page).click();
    await expectOn(page);
    expect(await stored(page)).toBe('on');
    let a = await audio(page);
    expect(a.made).toBe(1);
    expect(a.resumed).toBeGreaterThanOrEqual(1);
    await expect.poll(async () => windStarts(await audio(page)).length).toBe(1);
    await page.locator('header').screenshot({ path: `test-results/f28/header-on-${vp}.png` });

    // reloaded: shown on, but no context until the first gesture that is not on the toggle
    await page.reload();
    await expectOn(page);
    await page.waitForTimeout(500);
    expect((await audio(page)).made).toBe(0);
    await page.getByRole('heading', { level: 1, name: 'Inbox' }).click();
    await expect.poll(async () => (await audio(page)).made).toBe(1);

    // reloaded again, the toggle pressed first: that turns sound off and makes nothing, then or later
    await page.reload();
    await expectOn(page);
    await toggle(page).click();
    await expectOff(page);
    expect(await stored(page)).toBeNull();
    await page.getByRole('heading', { level: 1, name: 'Inbox' }).click();
    await page.keyboard.press('Shift');
    await page.waitForTimeout(500);
    expect((await audio(page)).made).toBe(0);

    // on again, then through the app by links: the one engine and its context survive client navigation
    await toggle(page).click();
    await expectOn(page);
    expect((await audio(page)).made).toBe(1);
    await page.locator(`a[href="${noticePath}"]`).first().click();
    await page.waitForURL((u) => u.pathname === noticePath);
    await expectOn(page);
    await page.getByRole('link', { name: 'Exorcise this notice' }).filter({ visible: true }).first().click();
    await page.waitForURL((u) => u.pathname === `${noticePath}/exorcise`);
    await expectOn(page);
    expect((await audio(page)).made).toBe(1);

    // the ritual: a thud per sealed line, one rustle, and the wind stops once the room lights
    const sealed = await disagreeing(page, noticePath);
    expect(sealed).toBeGreaterThan(0);
    await expect(ritual(page)).toHaveAttribute('data-ritual', 'haunted');
    if (vp === '390') await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    const tick = await now(page);
    await approveBox(page).check();
    await expect(ritual(page)).toHaveAttribute('data-ritual', 'playing');
    await expect(ritual(page)).toHaveAttribute('data-ritual', 'leaving', { timeout: 5_000 });
    await expect(ritual(page)).toHaveAttribute('data-ritual', 'settled', { timeout: 5_000 });
    a = await audio(page);
    expect(thudsAfter(a, tick)).toHaveLength(sealed);
    expect(rustlesAfter(a, tick)).toHaveLength(1);
    expect(a.stops.filter((s) => s.at > tick && s.node === 'buffer' && s.loop).length).toBeGreaterThanOrEqual(1);
    expect(a.made).toBe(1);

    // off: the key is gone and the context is closed within a second
    const pressed = await now(page);
    await toggle(page).click();
    await expectOff(page);
    expect(await stored(page)).toBeNull();
    await expect.poll(async () => (await audio(page)).closedAt.filter((t) => t > pressed).length, { timeout: 1_000 }).toBe(1);
    const closedAt = (await audio(page)).closedAt.find((t) => t > pressed)!;
    expect(closedAt - pressed).toBeLessThanOrEqual(1_000);

    expect((await audio(page)).mediaPlays).toBe(0);
    expect(unexpected(errors)).toEqual([]);
  });

  test(`reduced motion at ${vp} with sound on: no wind, and approving gives one thud and no rustle`, async ({ page, browser, baseURL }) => {
    test.setTimeout(60_000);
    const errors = watchErrors(page);
    await page.addInitScript(installAudioStub);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize(size);
    const noticePath = await fileConfirmedNotice(browser, baseURL);
    await page.goto(`${noticePath}/exorcise`);
    expect(await inSeance(page)).toBe(true);
    await toggle(page).click();
    await expectOn(page);
    expect((await audio(page)).made).toBe(1);
    await page.waitForTimeout(800);
    expect(windStarts(await audio(page))).toEqual([]);

    if (vp === '390') await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    const tick = await now(page);
    await approveBox(page).check();
    await expect(ritual(page)).toHaveAttribute('data-ritual', 'settled');
    await expect.poll(async () => thudsAfter(await audio(page), tick).length).toBe(1);
    await page.waitForTimeout(800);
    const a = await audio(page);
    expect(thudsAfter(a, tick)).toHaveLength(1);
    expect(rustlesAfter(a, tick)).toEqual([]);
    expect(windStarts(a)).toEqual([]);
    expect(a.mediaPlays).toBe(0);
    expect(unexpected(errors)).toEqual([]);
  });
}

// ---------------------------------------------------------------------------------------------------------------
// The confirm conflict, on the strict server, whose reader flags every field.

type Flag = { path: string; label: string; read: string | null };
type NoticeBody = { assessment: { flags: Flag[]; lines: { confirm: Flag[] }[] } };
const MONEY = /^lines\[\d+\]\.(value|dutyStated)$|^(fees|statedTotals)\[\d+\]\.stated$/;

/**
 * Files the Form 29 on the strict server as `fileStrictNotice` does, and confirms every flagged value as read except
 * the first two amounts in `assessment.flags`, which stay for the `Confirm fields` form. (`fileStrictNotice` takes
 * the paths to leave before it files, and they are only known after.)
 */
async function strictWithTwoOpen(page: Page): Promise<{ url: string; api: string; open: [Flag, Flag] }> {
  const request = page.request;
  await expect.poll(() => request.get(STRICT).then((r) => r.status()).catch(() => 0), { timeout: 60_000 }).toBe(200);
  expect((await request.post(`${STRICT}/api/specimens`, { form: { specimen: 'specimen-2-form29' }, maxRedirects: 0 })).status()).toBe(303);
  await page.goto(`${STRICT}/`);
  const url = `${STRICT}${await page.getByRole('link', { name: 'CBP Form 29 · Notice of Action' }).first().getAttribute('href')}`;
  const api = url.replace('/notices/', '/api/notices/');
  const body = (await (await request.get(api)).json()) as NoticeBody;
  const amounts = body.assessment.flags.filter((f) => MONEY.test(f.path));
  expect(amounts.length, 'the strict server flags at least two amounts outside the lines').toBeGreaterThanOrEqual(2);
  const open: [Flag, Flag] = [amounts[0]!, amounts[1]!];
  const values = [...body.assessment.flags, ...body.assessment.lines.flatMap((l) => l.confirm)]
    .filter((f) => !open.some((o) => o.path === f.path))
    .map((f) => ({ path: f.path, value: f.read ?? '' }));
  expect((await request.post(`${api}/confirm`, { data: { values } })).status()).toBe(200);
  return { url, api, open };
}

const confirmForm = (page: Page) => page.getByRole('form', { name: 'Confirm fields' });
const field = (page: Page, f: Flag) => confirmForm(page).locator(`input[name="${f.path}"]`);
const flaggedPaths = async (page: Page, api: string) => ((await (await page.request.get(api)).json()) as NoticeBody).assessment.flags.map((f) => f.path);

/** Tab A has typed both fields; another window confirms the first alone with another amount; tab A presses Confirm. */
async function showConflict(page: Page) {
  const { url, api, open } = await strictWithTwoOpen(page);
  const [first, second] = open;
  await page.goto(url);
  await expect(field(page, first)).toBeVisible();
  await expect(field(page, second)).toBeVisible();
  await field(page, first).fill('11.11');
  await field(page, second).fill('22.22');

  const tabB = await page.context().newPage();
  await tabB.goto(url);
  expect((await tabB.request.post(`${api}/confirm`, { data: { values: [{ path: first.path, value: '33.33' }] } })).status()).toBe(200);
  await tabB.close();

  await confirmForm(page).getByRole('button', { name: 'Confirm fields' }).click();
  const alert = confirmForm(page).getByRole('alert');
  await expect(alert).toContainText(first.label);
  await expect(alert).toContainText('33.33');
  await expect(alert).toContainText('nothing was saved');
  return { api, first, second, alert };
}

for (const [vp, size] of VIEWPORTS) {
  test(`a confirm conflict at ${vp}: named, nothing saved, the typed value kept, then saved on the next press`, async ({ page }) => {
    test.setTimeout(90_000);
    const errors = watchErrors(page);
    await page.setViewportSize(size);
    const { api, first, second, alert } = await showConflict(page);

    // after the refresh: the field confirmed elsewhere is gone, the other keeps what tab A typed, the alert stays
    await expect(field(page, first)).toHaveCount(0);
    await expect(field(page, second)).toHaveValue('22.22');
    await expect(alert).toBeVisible();
    const flagged = await flaggedPaths(page, api);
    expect(flagged).toContain(second.path);
    expect(flagged).not.toContain(first.path);
    await page.waitForTimeout(1_000);
    await expect(alert).toBeVisible();
    await expect(field(page, second)).toHaveValue('22.22');
    await shot(page, `conflict-alert-${vp}`, true);

    // a change to a field clears the alert; the next press saves
    await field(page, second).fill('22.23');
    await expect(confirmForm(page).getByRole('alert')).toHaveCount(0);
    await confirmForm(page).getByRole('button', { name: 'Confirm fields' }).click();
    await expect(confirmForm(page)).toHaveCount(0);
    expect(await flaggedPaths(page, api)).not.toContain(second.path);
    expect(unexpected(errors)).toEqual([]);
  });

  test(`a double submit at ${vp} saves the values and shows no alert`, async ({ page }) => {
    test.setTimeout(90_000);
    const errors = watchErrors(page);
    await page.setViewportSize(size);
    const { url, api, open } = await strictWithTwoOpen(page);
    await page.goto(url);
    await field(page, open[0]).fill('12.34');
    await field(page, open[1]).fill('56.78');
    const statuses: number[] = [];
    page.on('response', (r) => {
      if (r.request().method() === 'POST' && new URL(r.url()).pathname.endsWith('/confirm')) statuses.push(r.status());
    });
    await confirmForm(page).getByRole('button', { name: 'Confirm fields' }).dblclick();
    await expect(confirmForm(page)).toHaveCount(0);
    expect(statuses.length).toBeGreaterThanOrEqual(1);
    expect(statuses.every((s) => s === 200), JSON.stringify(statuses)).toBe(true);
    await expect(page.getByRole('alert').filter({ hasText: /nothing was saved/ })).toHaveCount(0);
    const flagged = await flaggedPaths(page, api);
    for (const f of open) expect(flagged).not.toContain(f.path);
    expect(errors).toEqual([]);
  });
}

// ---------------------------------------------------------------------------------------------------------------
// The phone layout, the ghost glyphs and the paper ghost.

/**
 * Scrolled to the bottom: the top of the visible thumb bar, and the bottom of the last visible text line and the last
 * visible control in `main`, leaving out the bar and anything fixed (the haunt layers, a toast).
 */
async function bottomOfContent(page: Page) {
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await page.waitForTimeout(150);
  return page.evaluate(() => {
    const shown = (el: Element) => {
      const s = getComputedStyle(el);
      return el.getClientRects().length > 0 && s.visibility !== 'hidden' && Number(s.opacity) > 0;
    };
    const outOfFlow = (el: Element | null) => {
      for (let a = el; a; a = a.parentElement) {
        if (a instanceof HTMLElement && a.dataset.testid === 'thumb-bar') return true;
        if (getComputedStyle(a).position === 'fixed') return true;
      }
      return false;
    };
    const bars = [...document.querySelectorAll('[data-testid=thumb-bar]')].filter(shown);
    const barTop = bars.length ? Math.min(...bars.map((b) => b.getBoundingClientRect().top)) : null;
    const main = document.querySelector('main')!;
    let text = { bottom: -Infinity, what: '' };
    const walker = document.createTreeWalker(main, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const el = n.parentElement;
      if (!el || !n.textContent?.trim() || !shown(el) || outOfFlow(el) || el.closest('.sr-only')) continue;
      const range = document.createRange();
      range.selectNodeContents(n);
      for (const r of range.getClientRects()) if (r.width > 1 && r.height > 1 && r.bottom > text.bottom) text = { bottom: r.bottom, what: n.textContent.trim().slice(0, 40) };
    }
    let control = { bottom: -Infinity, what: '' };
    for (const el of main.querySelectorAll('a[href], button, input:not([type=hidden]), select, textarea, summary, [role=button], [role=checkbox], [role=textbox]')) {
      if (!shown(el) || outOfFlow(el)) continue;
      const r = el.getBoundingClientRect();
      if (r.width > 1 && r.height > 1 && r.bottom > control.bottom) control = { bottom: r.bottom, what: (el.textContent ?? el.getAttribute('aria-label') ?? el.tagName).trim().slice(0, 40) };
    }
    return { barTop, text, control };
  });
}

async function clearOfThumbBar(page: Page, name: string) {
  const m = await bottomOfContent(page);
  expect(m.barTop, `${name}: a thumb bar is shown`).not.toBeNull();
  expect(m.text.bottom, `${name}: last text "${m.text.what}" ends below the thumb bar`).toBeLessThanOrEqual(m.barTop! + 0.5);
  expect(m.control.bottom, `${name}: last control "${m.control.what}" ends below the thumb bar`).toBeLessThanOrEqual(m.barTop! + 0.5);
  expect(await overflowing(page), name).toEqual([]);
  await shot(page, `bottom-${name}-390`);
}

const PILLS = '[data-testid=notice-status], [data-testid=ritual-pill], [data-testid=draft-state], .h-6.rounded-full';

/** Each visible ghost glyph that meets a visible status pill. */
const glyphOnPill = (page: Page) =>
  page.evaluate((pills) => {
    const shown = (el: Element) => el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';
    const box = (el: Element) => {
      const r = el.getBoundingClientRect();
      return { x: r.x, y: r.y, w: r.width, h: r.height };
    };
    const hit = (a: ReturnType<typeof box>, b: ReturnType<typeof box>) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
    const glyphs = [...document.querySelectorAll('.ghost-glyph')].filter(shown);
    const marks = [...document.querySelectorAll(pills)].filter(shown);
    return glyphs.flatMap((g) => marks.filter((p) => hit(box(g), box(p))).map((p) => `glyph on "${p.textContent?.trim()}"`));
  }, PILLS);

async function fileSpecimen(page: Page, specimen: string) {
  expect((await page.request.post('/api/specimens', { form: { specimen }, maxRedirects: 0 })).status()).toBe(303);
}

test('the phone layout at 390: nothing ends under a thumb bar, on every page that has one', async ({ page, browser, baseURL }) => {
  test.setTimeout(120_000);
  const errors = watchErrors(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize(phone);

  emptyStore();
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Exorcise your customs notice' })).toBeVisible();
  await clearOfThumbBar(page, 'inbox-empty');

  // an untouched Form 28 (the hero Form 29 has nothing to confirm since F31): its reason is one line
  await fileSpecimen(page, 'specimen-1-form28');
  await page.goto('/');
  await expect(page.locator('[aria-labelledby=notices-label] li')).toHaveCount(1);
  await clearOfThumbBar(page, 'inbox-notices');
  const untouched = await page.locator('[aria-labelledby=notices-label] li a').first().getAttribute('href');
  await page.goto(untouched!);
  const reason = page.locator('#exorcise-why-phone');
  await expect(reason).not.toBeEmpty();
  const lineHeight = await reason.evaluate((el) => parseFloat(getComputedStyle(el).lineHeight));
  expect((await reason.boundingBox())!.height).toBeLessThan(lineHeight * 1.5);
  await clearOfThumbBar(page, 'notice-reason-one-line');

  // a two-line reason: none wraps at 390 today, so the text is doubled in place and the page measured again
  await reason.evaluate((el) => {
    el.textContent = `${el.textContent} ${el.textContent}`;
  });
  const h = (await reason.boundingBox())!.height;
  expect(h).toBeGreaterThanOrEqual(lineHeight * 1.5);
  expect(h).toBeLessThan(lineHeight * 2.5);
  await clearOfThumbBar(page, 'notice-reason-two-lines');

  // the Exorcise page, as a draft and approved
  const noticePath = await fileConfirmedNotice(browser, baseURL);
  await page.goto(`${noticePath}/exorcise`);
  await expect(ritual(page)).toHaveAttribute('data-ritual', 'haunted');
  await clearOfThumbBar(page, 'exorcise-draft');
  await approveBox(page).check();
  await expect(ritual(page)).toHaveAttribute('data-ritual', 'settled');
  await expect(page.getByRole('button', { name: 'Export PDF' }).filter({ visible: true })).toBeEnabled();
  await clearOfThumbBar(page, 'exorcise-approved');
  expect(unexpected(errors)).toEqual([]);
});

for (const [vp, size] of VIEWPORTS) {
  test(`Upload a notice on the inbox with notices at ${vp}: in the Notices card on a phone, in the header from 768 up`, async ({ page }) => {
    const errors = watchErrors(page);
    await page.setViewportSize(size);
    await fileSpecimen(page, 'specimen-2-form29');
    await page.goto('/');
    const card = page.locator('section[aria-labelledby=notices-label]');
    const inCard = card.getByRole('button', { name: 'Upload a notice' });
    await expect(card.locator('li').first()).toBeVisible();

    if (vp === '390') {
      await expect(inCard).toBeVisible();
      const b = (await inCard.boundingBox())!;
      const row = (await card.locator('li').first().boundingBox())!;
      const label = (await card.locator('#notices-label').boundingBox())!;
      expect(b.height).toBeGreaterThanOrEqual(44);
      expect(b.y + b.height).toBeLessThanOrEqual(row.y);
      // beside the Notices label, on its row
      expect(b.y < label.y + label.height && label.y < b.y + b.height).toBe(true);
      expect(b.x).toBeGreaterThan(label.x + label.width);
      expect(await inCard.evaluate((el) => getComputedStyle(el).backgroundColor)).not.toBe(INK);
      expect(await inkPills(page)).toEqual(['Try a specimen']);
      const chooser = page.waitForEvent('filechooser', { timeout: 3_000 });
      await inCard.click();
      await chooser;
      expect(await overflowing(page)).toEqual([]);
      await shot(page, `inbox-upload-${vp}`);
    } else {
      await expect(inCard).toBeHidden();
      const shown = page.getByRole('button', { name: 'Upload a notice' }).filter({ visible: true });
      await expect(shown).toHaveCount(1);
      expect(await shown.evaluate((el) => el.closest('section[aria-labelledby=notices-label]') === null)).toBe(true);
    }
    expect(unexpected(errors)).toEqual([]);
  });

  test(`ghost glyphs at ${vp} never sit on a status pill, and no page scrolls sideways`, async ({ page, browser, baseURL }) => {
    test.setTimeout(90_000);
    const errors = watchErrors(page);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize(size);

    emptyStore();
    await page.goto('/');
    expect(await glyphOnPill(page), 'empty inbox').toEqual([]);
    expect(await overflowing(page)).toEqual([]);

    const noticePath = await fileConfirmedNotice(browser, baseURL);
    for (const [name, path] of [
      ['inbox', '/'],
      ['notice', noticePath],
      ['exorcise draft', `${noticePath}/exorcise`],
    ] as const) {
      await page.goto(path);
      expect(await glyphOnPill(page), name).toEqual([]);
      expect(await overflowing(page), name).toEqual([]);
    }
    if (vp === '390') await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await approveBox(page).check();
    await expect(ritual(page)).toHaveAttribute('data-ritual', 'settled');
    await page.evaluate(() => window.scrollTo(0, 0));
    expect(await glyphOnPill(page), 'exorcise approved').toEqual([]);
    expect(await overflowing(page)).toEqual([]);
    expect(unexpected(errors)).toEqual([]);
  });

  test(`the paper ghost at ${vp} never covers the ritual's status pill, at any frame where it shows`, async ({ page, browser, baseURL }) => {
    test.setTimeout(60_000);
    const errors = watchErrors(page);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.setViewportSize(size);
    const noticePath = await fileConfirmedNotice(browser, baseURL);
    await page.goto(`${noticePath}/exorcise`);
    if (vp === '390') await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await approveBox(page).check();
    await expect(ritual(page)).toHaveAttribute('data-ritual', 'playing');
    await expect(ritual(page).getByTestId('ghost')).toHaveCount(1);

    // test code may drive the CSS animation; the app never does
    const frames = await page.evaluate(() => {
      const ghost = document.querySelector('[data-testid=ghost]')!;
      const pill = document.querySelector('[data-testid=ritual-pill]')!;
      const anim = ghost.getAnimations().find((x) => (x as CSSAnimation).animationName === 'ritual-ghost');
      if (!anim?.effect) return null;
      anim.pause();
      const delay = Number(anim.effect.getTiming().delay ?? 0);
      const duration = Number(anim.effect.getComputedTiming().duration);
      return [0, 5, 10, 15, 20, 25, 50, 75, 100].map((pct) => {
        anim.currentTime = delay + (duration * pct) / 100;
        const g = ghost.getBoundingClientRect();
        const p = pill.getBoundingClientRect();
        return {
          pct,
          opacity: Number(getComputedStyle(ghost).opacity),
          hit: g.left < p.right && p.left < g.right && g.top < p.bottom && p.top < g.bottom,
        };
      });
    });
    expect(frames, 'the ghost runs the ritual-ghost animation').not.toBeNull();
    expect(frames!.some((f) => f.opacity > 0)).toBe(true);
    expect(frames!.filter((f) => f.opacity > 0 && f.hit)).toEqual([]);
    expect(await overflowing(page)).toEqual([]);
    expect(unexpected(errors)).toEqual([]);
  });
}

// ---------------------------------------------------------------------------------------------------------------
// Try a specimen opens the notice.

const rows = (page: Page) => page.locator('[aria-labelledby=notices-label] li');
const tryIt = (page: Page) => page.getByRole('button', { name: 'Try a specimen' }).filter({ visible: true });

// F32: Try a specimen leads with the courier invoice (the name is kept for the older tests below)
async function landsOnForm29(page: Page) {
  await page.waitForURL((u) => /^\/notices\/[\w-]+$/.test(u.pathname));
  await expect(page.getByRole('heading', { level: 1, name: 'Courier duty invoice' })).toBeVisible();
  return new URL(page.url()).pathname;
}

for (const [vp, size] of VIEWPORTS) {
  test(`Try a specimen on the empty inbox at ${vp} opens the haunted courier invoice in one press`, async ({ page, browser, baseURL }) => {
    test.setTimeout(60_000);
    const errors = watchErrors(page);
    await page.setViewportSize(size);
    emptyStore();
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Exorcise your customs notice' })).toBeVisible();
    await tryIt(page).click();
    const notice = await landsOnForm29(page);
    await expect(page.getByTestId('notice-status')).toContainText('Haunted');
    await expect.poll(() => inSeance(page)).toBe(true);
    await expect.poll(() => canvas(page)).toBe(SEANCE_CANVAS);
    await shot(page, `specimen-opened-${vp}`);

    // one row in the inbox; Try a specimen there reopens the same notice
    await page.goto('/');
    await expect(rows(page)).toHaveCount(1);
    await tryIt(page).click();
    await page.waitForURL((u) => u.pathname === notice);
    await page.goto('/');
    await expect(rows(page)).toHaveCount(1);

    // a plain form POST: it works with JavaScript off
    const ctx = await browser.newContext({ baseURL, javaScriptEnabled: false, viewport: size });
    try {
      emptyStore();
      const noJs = await ctx.newPage();
      await noJs.goto('/');
      await tryIt(noJs).click();
      await landsOnForm29(noJs);
    } finally {
      await ctx.close();
    }
    expect(unexpected(errors)).toEqual([]);
  });
}

// ---------------------------------------------------------------------------------------------------------------
// Axe, the skip link in the séance, and the toggle's contrast.

const rgb = (c: string) => (c.match(/[\d.]+/g) ?? []).map(Number);
const lum = (c: string) => {
  const [r, g, b] = rgb(c)
    .slice(0, 3)
    .map((v) => {
      const s = v / 255;
      return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
};
const ratio = (a: string, b: string) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
};
const transparent = (c: string) => c === 'transparent' || (rgb(c).length === 4 && rgb(c)[3] === 0);

/** Tab once from a fresh load: the skip link takes focus. Its text on its fill, after the room's 900ms transition. */
async function skipLinkContrast(page: Page) {
  await page.keyboard.press('Tab');
  expect(await page.evaluate(() => document.activeElement?.className)).toBe('skip-link');
  await page.waitForTimeout(1_100);
  const [fg, bg] = await page.evaluate(() => {
    const s = getComputedStyle(document.activeElement!);
    return [s.color, s.backgroundColor];
  });
  expect(transparent(bg!), `skip link fill ${bg}`).toBe(false);
  return ratio(fg!, bg!);
}

/** The toggle's text on what is behind it: its own fill if it has one, else the canvas. */
async function toggleContrast(page: Page) {
  await page.mouse.move(0, 0);
  await page.waitForTimeout(1_100);
  const [fg, own, body] = await toggle(page).evaluate((el) => [getComputedStyle(el).color, getComputedStyle(el).backgroundColor, getComputedStyle(document.body).backgroundColor]);
  return ratio(fg!, transparent(own!) ? body! : own!);
}

/** Scans with sound off, then on, then turns it off again. */
async function scanBoth(page: Page, screen: string) {
  await ensureSound(page, false);
  await scanScreen(page, screen);
  await ensureSound(page, true);
  await scanScreen(page, screen);
  await ensureSound(page, false);
}

async function newestHref(page: Page, title: string) {
  await page.goto('/');
  return (await page.getByRole('link', { name: title }).first().getAttribute('href'))!;
}

for (const [vp, size] of VIEWPORTS) {
  test(`the skip link at ${vp} reads in the séance and lit, and the toggle's text reads in both`, async ({ page, browser, baseURL }) => {
    test.setTimeout(60_000);
    const errors = watchErrors(page);
    await page.addInitScript(installAudioStub);
    await page.setViewportSize(size);
    const haunted = await fileConfirmedNotice(browser, baseURL);
    await fileSpecimen(page, 'specimen-1-form28');
    const peaceful = await newestHref(page, 'CBP Form 28 · Request for information');

    await page.goto(haunted);
    expect(await inSeance(page)).toBe(true);
    expect(await skipLinkContrast(page)).toBeGreaterThanOrEqual(4.5);
    await shot(page, `skip-link-seance-${vp}`);
    expect(await toggleContrast(page)).toBeGreaterThanOrEqual(4.5);
    await ensureSound(page, true);
    expect(await toggleContrast(page)).toBeGreaterThanOrEqual(4.5);
    await ensureSound(page, false);

    await page.goto(peaceful);
    expect(await inSeance(page)).toBe(false);
    expect(await canvas(page)).toBe(LIT_CANVAS);
    expect(await skipLinkContrast(page)).toBeGreaterThanOrEqual(4.5);
    await shot(page, `skip-link-lit-${vp}`);
    expect(await toggleContrast(page)).toBeGreaterThanOrEqual(4.5);
    await ensureSound(page, true);
    expect(await toggleContrast(page)).toBeGreaterThanOrEqual(4.5);
    expect((await audio(page)).mediaPlays).toBe(0);
    expect(unexpected(errors)).toEqual([]);
  });

  test(`axe at ${vp}: every page with the toggle, sound off and on, in the séance and lit, and the conflict alert`, async ({ page, browser, baseURL }) => {
    test.setTimeout(180_000);
    const errors = watchErrors(page);
    await page.addInitScript(installAudioStub);
    await page.setViewportSize(size);

    emptyStore();
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Exorcise your customs notice' })).toBeVisible();
    await scanBoth(page, 'f28-inbox-empty');

    // only an at-peace notice: the inbox and the notice
    await fileSpecimen(page, 'specimen-1-form28');
    const peaceful = await newestHref(page, 'CBP Form 28 · Request for information');
    await scanBoth(page, 'f28-inbox-notices');
    await page.goto(peaceful);
    expect(await inSeance(page)).toBe(false);
    await scanBoth(page, 'f28-notice-lit');

    // a haunted notice: the inbox and the notice in the séance, the Exorcise page as a draft, then approved and lit
    const haunted = await fileConfirmedNotice(browser, baseURL);
    await page.goto('/');
    await scanBoth(page, 'f28-inbox-notices');
    await page.goto(haunted);
    expect(await inSeance(page)).toBe(true);
    await scanBoth(page, 'f28-notice-seance');
    await page.goto(`${haunted}/exorcise`);
    expect(await inSeance(page)).toBe(true);
    await scanBoth(page, 'f28-exorcise-draft');
    if (vp === '390') await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await approveBox(page).check();
    await expect(ritual(page)).toHaveAttribute('data-ritual', 'settled', { timeout: 8_000 });
    await expect.poll(() => inSeance(page)).toBe(false);
    await scanBoth(page, 'f28-exorcise-approved');

    // the confirm form with the conflict alert shown (strict server)
    await showConflict(page);
    await scanScreen(page, 'f28-confirm-conflict');
    expect((await audio(page)).mediaPlays).toBe(0);
    expect(unexpected(errors)).toEqual([]);
  });
}
