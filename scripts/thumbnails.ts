// `bun run thumbnails`: renders the Devpost thumbnail, the YouTube thumbnail and the gallery from the running app.
// It starts the production build (run `bun run build` first; the package script does) on its own port and an empty
// store, walks the Form 29 specimen with Playwright, and composes each image from real screenshots. Every figure in
// the text comes from the app's own API for that specimen, never typed here.
//   docs/thumbnail.png       1500 x 1000, Devpost
//   docs/youtube-thumb.png   1280 x 720
//   docs/gallery/NN-*.png    1500 x 1000 (3:2), each with a caption
import { type ChildProcess, spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { type Browser, chromium, type Page } from '@playwright/test';

const root = join(import.meta.dirname, '..');
const PORT = Number(process.env.THUMBS_PORT ?? 3290);
const BASE = `http://localhost:${PORT}`;
const RAW = join(root, 'test-results', 'thumbnails');
const DOCS = join(root, 'docs');

type Fig = { value: string; prov: string };
type Line = { label: string; state: string; description: string | null; hts: string | null; rateText: string | null; stated: Fig | null; computed: Fig | null; confirm: { path: string; read: string | null }[] };
type NoticeBody = { assessment: { flags: { path: string; read: string | null }[]; lines: Line[]; totals: { statedTotal: Fig | null; computedTotal: Fig | null } } };

/** "$1,234.50" from a plain decimal string, half up to cents (the figures here are already cents). */
export function money(v: string): string {
  const [w, f = ''] = v.replace('-', '').split('.');
  return `${v.startsWith('-') ? '−' : ''}$${w!.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}.${f.padEnd(2, '0').slice(0, 2)}`;
}

/** The difference between two decimal strings in cents, as a plain decimal string. */
export function diff(a: string, b: string): string {
  const cents = (s: string) => {
    const [w, f = ''] = s.split('.');
    return BigInt(w!) * 100n + BigInt(f.padEnd(2, '0').slice(0, 2));
  };
  const d = cents(a) - cents(b);
  const abs = d < 0n ? -d : d;
  return `${d < 0n ? '-' : ''}${abs / 100n}.${(abs % 100n).toString().padStart(2, '0')}`;
}

async function waitUp(url: string, ms = 60_000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await fetch(url).then((r) => r.ok).catch(() => false)) return;
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`server at ${url} did not start`);
}

async function shot(page: Page, path: string, size: { width: number; height: number }) {
  await page.setViewportSize(size);
  await page.waitForFunction(() => document.fonts.status === 'loaded');
  await page.screenshot({ path, animations: 'disabled' });
}

const dataUrl = (f: string) => `data:image/png;base64,${readFileSync(f).toString('base64')}`;

async function compose(browser: Browser, html: string, size: { width: number; height: number }, out: string) {
  const page = await browser.newPage({ viewport: size, deviceScaleFactor: 1 });
  await page.setContent(html, { waitUntil: 'load' });
  await page.waitForFunction(() => document.fonts.status === 'loaded');
  await page.screenshot({ path: out });
  await page.close();
}

const GEIST = join(root, 'apps', 'web', 'node_modules', 'geist', 'dist', 'fonts', 'geist-sans');
const face = (file: string, weight: number) =>
  `@font-face{font-family:Geist;font-weight:${weight};src:url(data:font/woff2;base64,${readFileSync(join(GEIST, file)).toString('base64')}) format('woff2')}`;
/** Geist from the app's own font package, embedded, so the composed images use the app's type. */
const FACES = () => `<style>${face('Geist-Medium.woff2', 500)}${face('Geist-SemiBold.woff2', 600)}${face('Geist-Bold.woff2', 700)}</style>`;
const FONT = `font-family: Geist, ui-sans-serif, system-ui, sans-serif;`;

export async function main() {
  const data = mkdtempSync(join(tmpdir(), 'thumbs-'));
  mkdirSync(RAW, { recursive: true });
  mkdirSync(join(DOCS, 'gallery'), { recursive: true });
  const server: ChildProcess = spawn('bun', ['run', '--cwd', 'apps/web', 'start', '--port', String(PORT)], {
    cwd: root,
    env: { ...process.env, NOTICE_DATA_DIR: data, EXTRACT_MODE: '', EXTRACT_BASE_URL: 'http://127.0.0.1:9/v1' },
    stdio: 'ignore',
  });
  const browser = await chromium.launch();
  try {
    await waitUp(BASE);
    const page = await browser.newPage({ baseURL: BASE });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const desk = { width: 1440, height: 900 };

    // 1. the landing, empty
    await page.goto('/');
    await shot(page, join(RAW, 'landing.png'), desk);

    // 2. the haunted Form 29, its flagged values confirmed as read
    const filed = await page.request.post('/api/specimens', { form: { specimen: 'specimen-5-form29-301', reuse: '1', open: '1' }, maxRedirects: 0 });
    const notice = filed.headers().location!;
    const api = notice.replace('/notices/', '/api/notices/');
    const before = (await (await page.request.get(api)).json()) as NoticeBody;
    const values = [...before.assessment.flags, ...before.assessment.lines.flatMap((l) => l.confirm)].map((f) => ({ path: f.path, value: f.read ?? '' }));
    await page.request.post(`${api}/confirm`, { data: { values } });
    const body = (await (await page.request.get(api)).json()) as NoticeBody;
    const bad = body.assessment.lines.find((l) => l.state === 'disagrees');
    if (!bad?.stated || !bad.computed) throw new Error('the Form 29 specimen has no disagreeing line');
    const stated = money(bad.stated.value);
    const computed = money(bad.computed.value);
    const gap = money(diff(bad.computed.value, bad.stated.value).replace('-', ''));
    const { statedTotal, computedTotal } = body.assessment.totals;
    if (!statedTotal || !computedTotal) throw new Error('the Form 29 specimen has no totals');

    await page.goto(notice);
    await shot(page, join(RAW, 'notice.png'), desk);
    await page.getByText('See the math').first().click();
    await page.waitForTimeout(400);
    await shot(page, join(RAW, 'math.png'), desk);

    // 3. the reply, before and after approval
    await page.goto(`${notice}/exorcise`);
    await shot(page, join(RAW, 'exorcise.png'), desk);
    await page.getByRole('checkbox', { name: /I approve this exact draft/ }).check();
    await page.locator('[data-ritual="settled"]').waitFor({ timeout: 15_000 });
    await shot(page, join(RAW, 'exorcised.png'), desk);

    // 4. an upload with no recording and no model: the honest failure card, then typed in by hand
    const png = readFileSync(join(root, 'fixtures', 'specimens', 'specimen-2-form29.png'));
    const up = await page.request.post('/api/notices', { multipart: { file: { name: 'scan.png', mimeType: 'image/png', buffer: Buffer.concat([png, Buffer.from(`thumbs-${Date.now()}`)]) } } });
    const { id } = (await up.json()) as { id: string };
    await page.goto(`/notices/${id}`);
    await page.getByRole('heading', { name: 'This notice could not be read' }).waitFor({ timeout: 20_000 });
    await shot(page, join(RAW, 'failure.png'), desk);
    await page.getByRole('link', { name: 'Type it in yourself' }).click();
    await page.getByRole('heading', { name: 'Type in the notice' }).waitFor();
    await page.getByLabel('CBP Form 29, Notice of Action').check();
    await shot(page, join(RAW, 'enter.png'), desk);

    // compose. Ember is the notice's figure, green only the importer's side of the money: the engine's total and
    // what the notice overcharges.
    const billed = money(statedTotal.value);
    const owed = money(computedTotal.value);
    const over = !diff(statedTotal.value, computedTotal.value).startsWith('-');
    const back = money(diff(statedTotal.value, computedTotal.value).replace('-', ''));
    const GREEN = '#7fd8a6';
    const ghost = `<svg width="64" height="64" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5c-4.4 0-7.5 3.3-7.5 7.6v10.6l2.5-1.9 2.5 1.9 2.5-1.9 2.5 1.9 2.5-1.9 2.5 1.9V10.1c0-4.3-3.1-7.6-7.5-7.6z" fill="#f3f0ff"/><circle cx="9.4" cy="10.4" r="1.4" fill="#0d0b18"/><circle cx="14.6" cy="10.4" r="1.4" fill="#0d0b18"/></svg>`;
    const brand = `<div style="display:flex;align-items:center;gap:18px">${ghost}<span style="font-size:60px;font-weight:700;letter-spacing:-.02em">Notice Exorcist</span><span style="margin-left:auto;font-size:30px;font-weight:600;color:#b3a6ff">Your customs notice is haunted</span></div>`;
    const stake = `<div style="margin-top:22px;font-size:92px;line-height:1.02;font-weight:700;letter-spacing:-.03em">The notice bills <span style="color:#ffb18f">${billed}</span>.<br>Recomputed: <span style="color:${GREEN}">${owed}</span>.</div>`;
    const hook = over
      ? `${/Processing Fee/.test(bad.label) ? 'The MPF ignores its cap. ' : /Section 301/.test(bad.label) ? 'Section 301 duty on goods not of China. ' : 'A rate that is not the HTS line’s. '}A cited dispute for the <span style="color:${GREEN}">${back}</span> back.`
      : `One customs notice, ${back} apart. Every line recomputed in code.`;
    const thumb = `<!doctype html><html><head>${FACES()}</head><body style="margin:0;width:1500px;height:1000px;background:#0d0b18;color:#f3f0ff;${FONT}overflow:hidden;position:relative">
      <div style="position:absolute;inset:0;background:radial-gradient(60% 50% at 25% 15%, rgba(91,61,245,.38), transparent 70%)"></div>
      <div style="position:relative;height:100%;box-sizing:border-box;padding:56px 72px;display:flex;flex-direction:column;justify-content:space-between">
        <div>${brand}${stake}
          <div class="hook" style="margin-top:18px;font-size:44px;line-height:1.2;font-weight:600">${hook}</div></div>
        <div style="display:flex;align-items:center;justify-content:space-between">
          <img src="${dataUrl(join(RAW, 'notice.png'))}" style="width:600px;border-radius:18px;box-shadow:0 0 0 2px rgba(179,166,255,.35),0 24px 60px rgba(0,0,0,.6)">
          <div style="font-size:64px;color:#b3a6ff;font-weight:600">→</div>
          <img src="${dataUrl(join(RAW, 'exorcised.png'))}" style="width:600px;border-radius:18px;box-shadow:0 24px 60px rgba(0,0,0,.6)">
        </div>
      </div></body></html>`;
    await compose(browser, thumb, { width: 1500, height: 1000 }, join(DOCS, 'thumbnail.png'));

    const yt = thumb
      .replace('width:1500px;height:1000px', 'width:1280px;height:720px')
      .replace('padding:56px 72px', 'padding:36px 56px')
      .replaceAll('width:600px', 'width:470px')
      .replace('font-size:92px', 'font-size:76px')
      .replace('font-size:60px', 'font-size:50px')
      .replace('margin-top:18px;font-size:44px', 'margin-top:12px;font-size:38px');
    await compose(browser, yt, { width: 1280, height: 720 }, join(DOCS, 'youtube-thumb.png'));

    const gallery: [string, string, string][] = [
      ['01-landing', 'landing.png', `The first screen: the specimen's printed ${billed} of duty against the engine's ${owed}${over ? `, a ${back} overcharge` : ''}, one click from the notice.`],
      ['02-haunted-notice', 'notice.png', `The haunted Form 29: ${/Processing Fee/.test(bad.label) ? `the MPF is printed as ${stated}; duty-engine caps it at ${computed} under the FY 2027 fee table` : /Section 301/.test(bad.label) ? `line 2 charges 25% Section 301 duty under heading 9903.88.03 (List 3) on Vietnam-origin backpacks and prints ${stated}; the heading applies only to products of China, so duty-engine recomputes ${computed}` : `line 2 is charged 20% under HTS 4202.32.10.00 and prints ${stated}; at the code's general rate in the USITC snapshot duty-engine recomputes ${computed}`}.`],
      ['03-see-the-math', 'math.png', 'See the math: the formula, inputs and rounding behind every recomputed figure.'],
      ['04-the-reply', 'exorcise.png', `A cited ${over ? 'dispute' : 'reply'} draft built in code. Nothing is exported until you approve this exact text.`],
      ['05-exorcised', 'exorcised.png', `Approved: ${/Processing Fee/.test(bad.label) ? 'the MPF' : 'line 2'} is sealed with its ${gap} ${over ? 'overcharge' : 'difference'} and the room lights up.`],
      ['06-honest-reading', 'failure.png', 'No recording and no local model: the app says so, and never leaves you at a dead end.'],
      ['07-type-it-in', 'enter.png', 'Type it in yourself: the printed values, checked by the same engine, labelled Typed in by you.'],
    ];
    for (const [name, img, caption] of gallery) {
      const html = `<!doctype html><html><head>${FACES()}</head><body style="margin:0;width:1500px;height:1000px;background:#0d0b18;${FONT}overflow:hidden">
        <img src="${dataUrl(join(RAW, img))}" style="display:block;width:1500px;height:${Math.round((1500 / 1440) * 900)}px;object-fit:cover;object-position:top">
        <div style="position:absolute;left:0;right:0;bottom:0;padding:26px 48px;background:linear-gradient(transparent,rgba(13,11,24,.96) 30%);color:#f3f0ff;font-size:32px;line-height:1.3;font-weight:600">${caption}</div></body></html>`;
      await compose(browser, html, { width: 1500, height: 1000 }, join(DOCS, 'gallery', `${name}.png`));
    }
    writeFileSync(join(DOCS, 'gallery', 'CAPTIONS.md'), `# Gallery captions\n\n${gallery.map(([n, , c]) => `- ${n}.png: ${c}`).join('\n')}\n`);
  } finally {
    await browser.close();
    server.kill();
    rmSync(data, { recursive: true, force: true });
  }
}

if (import.meta.main) await main();
