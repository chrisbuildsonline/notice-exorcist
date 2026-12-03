// Records the Devpost demo video (2 to 3 min) in the story-cards look, narrated by Chris's American voice clone over an
// original music bed. Every product shot is the live site (or NOTICE_URL), driven by Playwright inside a browser window
// on the demo-styles stage (1080p, moving cursor, zoom onto what the voice is about), in a fresh browser profile, so
// the visitor inbox starts empty and the landing leads with the stakes:
// Try a specimen opens the Section 301 Form 29 (China's 25% List 3 charged on Vietnam-origin backpacks), the line
// panel names List 3 and the printed origin, Exorcise drafts the reply that asks for the basis of any origin finding
// and ends with a sign-off, the approval (wax seal, the room turns light) and the PDF export, then a quick second
// example (the wrong rate, checked against the USITC snapshot).
// The hook and title slides use real screenshots of the live app, taken at the start of each run.
// The Kiro scene is a terminal slide built from what is in the repo: .kiro/, the two agents' allowlists, run 07's
// refusals, the F35 and F36 runs, hooks.log, .kiro/settings/mcp.json and the who-built-what count. Every number the
// voice says about the repo is read from it at render time, and the run stops if the docs disagree.
// Needs bun, the voice-clone venv, ffmpeg/ffprobe and Playwright's chromium. Run from the repo root:
// bun run demo:video -> out/notice-exorcist-demo.mp4 (plus out/demo-narration.txt with the timings;
// docs/demo-narration.txt keeps the words)
// --voice-only: speak and level the lines, nothing else
// --slides: a still of each slide in out/slides, no filming
// --remix: new music and a new edit from what is already in out/stems, no filming
// The edit is made in Concat (the user's editor) when it is installed: picture, voice and music on their own lanes.
import { chromium, type Browser, type Locator, type Page } from '@playwright/test';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
// the shared demo helpers live next to the projects (hackathons/demo-styles), outside this repo, so they are loaded by
// path at run time and the typecheck does not need them
const STYLES = process.env.DEMO_STYLES || join(ROOT, '../../demo-styles');
type Pack = { id: string; theme: Record<string, string> };
type Slide = {
  kind?: 'cards' | 'title' | 'statement' | 'flow'; accent?: string; image?: string; steps?: { title: string; body?: string }[]; eyebrow?: string; title: string;
  lead?: string; cards?: { kicker?: string; title: string; body?: string }[]; links?: string[]; chips?: string[];
};
type Frame = { file: string; ms: number };
type Cut = { from: number; to: number };
const styles = async <T>(file: string) => (await import(join(STYLES, file))) as T;
const { concatEdit } = await styles<{ concatEdit(o: { name: string; capture: string; cuts?: Cut[]; crf?: number; lines: { file: string; at: number }[]; music: string; output: string; onProgress?: (st: { state: string; fraction?: number }) => void }): Promise<{ project: string; file: string } | null> }>('concat.mjs');
const { writeBed } = await styles<{ writeBed(file: string, seconds: number): string }>('music.mjs');
const { loadPack, resolveStyles, slideHtml } = await styles<{ loadPack(id: string): Pack; resolveStyles(): string[]; slideHtml(pack: Pack, slide: Slide): string }>('render.mjs');
const { stageHtml, startScreencast, writeConcat } = await styles<{
  stageHtml(pack: Pack, opts?: { url?: string }): string;
  startScreencast(page: Page, dir: string): Promise<() => Promise<Frame[]>>;
  writeConcat(frames: Frame[], opts: { t0: number; endMs: number; cuts?: Cut[]; fps?: number; file: string }): number;
}>('stage.mjs');
/** Runs a command and waits for it; `inherit` passes its stderr through. */
function sh(cmd: string[], inherit = false, cwd?: string) {
  const r = spawnSync(cmd[0]!, cmd.slice(1), { cwd, encoding: 'utf8', maxBuffer: 1 << 30, stdio: ['ignore', 'pipe', inherit ? 'inherit' : 'pipe'] });
  return { exitCode: r.status ?? 1, stdout: r.stdout ?? '', stderr: r.stderr ?? '' };
}
const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));
const TMP = mkdtempSync(join(tmpdir(), 'notice-exorcist-demo-'));
const OUT = join(ROOT, 'out');
const VOICE_DIR = join(OUT, 'voice'); // cache: the same line is not cloned twice
const SPEAK = join(homedir(), '.venvs/voice-clone/bin/python');
const SPEAK_SCRIPT = process.env.SPEAK_SCRIPT || '/home/chris/projects/cjintheloop/material/data/voice-clone/scripts/speak.py';
const BASE = (process.env.NOTICE_URL || 'https://notice-exorcist.onrender.com/').replace(/\/?$/, '/');
const SHOWN = BASE.replace(/^https?:\/\//, '').replace(/\/$/, '');
const GITHUB = 'github.com/chrisbuildsonline/notice-exorcist';
const WAIT = { timeout: 90_000 }; // the free Render plan can take a minute to wake
const MIN_SECS = 120;
const MAX_SECS = 175;
const VOICE_LUFS = -16; // every line is levelled to this before the mix
const BED_UNDER = Number(process.env.DEMO_MUSIC_UNDER_DB || 14); // the music sits this many dB (LUFS) under the voice, steady
const ZOOM_MS = 1150; // the stage's zoom transition, plus a frame
const CRF = Number(process.env.DEMO_CRF || 22); // the upload must stay under MAX_MB
const MAX_MB = 48;
const REMIX = process.argv.includes('--remix');
const STEMS = join(OUT, 'stems');
const out = join(OUT, 'notice-exorcist-demo.mp4');
type Clip = { file: string; ms: number };

const durationMs = (file: string) =>
  Math.round(Number(sh(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file]).stdout.toString()) * 1000);
/** Integrated loudness (LUFS) of a file after an optional filter chain. */
function lufs(file: string, pre = '') {
  const err = sh(['ffmpeg', '-hide_banner', '-nostats', '-i', file, '-af', `${pre}${pre ? ',' : ''}loudnorm=print_format=json`, '-f', 'null', '-']).stderr.toString();
  const i = Number(err.match(/"input_i"\s*:\s*"(-?[\d.]+)"/)?.[1]);
  if (!Number.isFinite(i)) throw new Error(`could not measure the loudness of ${file}`);
  return i;
}

// ---- the end of every run: music, the edit and the file, from what filming left in out/stems ----
// out/stems: capture.mp4 (the whole take, no sound), voice/NN-<line>.wav (each line, levelled), voice.wav (the lines laid
// out), edit.json (the cut spans and where each line starts) and music.wav (made here, a steady BED_UNDER dB under the
// voice). Without Concat, ffmpeg makes the same cut. `--remix` runs only this.
type Edit = { seconds: number; cuts: { from: number; to: number }[]; lines: { line: string; file: string; at: number }[] };
async function finish() {
  const capture = join(STEMS, 'capture.mp4');
  const voice = join(STEMS, 'voice.wav');
  const music = join(STEMS, 'music.wav');
  if (!existsSync(capture) || !existsSync(join(STEMS, 'edit.json'))) throw new Error('nothing filmed in out/stems yet: run bun run demo:video first');
  const edit = JSON.parse(readFileSync(join(STEMS, 'edit.json'), 'utf8')) as Edit;
  // the edit ends 1.5 s after the last word: whatever the take ran on past that is cut off the end
  const lastWord = Math.max(...edit.lines.map((l) => l.at + durationMs(join(STEMS, l.file)) / 1000));
  const end = Math.round((lastWord + 1.5) * 30) / 30;
  if (end < edit.seconds) {
    const cutTotal = edit.cuts.reduce((s, c) => s + (c.to - c.from), 0);
    edit.cuts = [...edit.cuts, { from: end + cutTotal, to: durationMs(capture) / 1000 }];
    edit.seconds = end;
  }
  const bed = writeBed(join(TMP, 'bed.wav'), edit.seconds);
  const gain = lufs(voice) - BED_UNDER - lufs(bed);
  const mu = sh(['ffmpeg', '-y', '-v', 'error', '-i', bed, '-af', `volume=${gain.toFixed(2)}dB`, '-c:a', 'pcm_f32le', music], true);
  if (mu.exitCode) throw new Error('ffmpeg could not level the music');

  const cut = join(TMP, 'edit.mp4');
  const d = new Date();
  const stamp = `${d.toLocaleDateString('sv-SE')} ${d.toTimeString().slice(0, 5).replace(':', '')}`; // local time, as the user reads it
  let project = '';
  if (!process.env.DEMO_NO_CONCAT) {
    try {
      const r = await concatEdit({
        name: `Notice Exorcist demo ${stamp}`, capture, cuts: edit.cuts, music, output: cut, crf: CRF,
        lines: edit.lines.map((l) => ({ file: join(STEMS, l.file), at: l.at })),
        onProgress: (st) => console.log(`Concat export: ${st.state} ${Math.round((st.fraction ?? 0) * 100)}%`),
      });
      project = r?.project ?? '';
    } catch (e) {
      console.log(`Concat edit failed, cutting with ffmpeg instead: ${(e as Error).message}`);
    }
  }
  if (!project) {
    const keep = edit.cuts.length ? `select='not(${edit.cuts.map((c) => `between(t,${c.from},${c.to})`).join('+')})',setpts=N/30/TB,` : '';
    const ff = sh(['ffmpeg', '-y', '-v', 'error', '-i', capture, '-i', voice, '-i', music, '-filter_complex', `[0:v]${keep}format=yuv420p[v];[1:a][2:a]amix=inputs=2:normalize=0[a]`,
      '-map', '[v]', '-map', '[a]', '-t', edit.seconds.toFixed(3), '-c:v', 'libx264', '-crf', String(CRF), '-preset', 'slow', '-c:a', 'pcm_f32le', '-f', 'mov', cut], true);
    if (ff.exitCode) throw new Error('ffmpeg could not cut the video');
  }
  // the finished file: the edit's sound to -15 LUFS (YouTube plays it at about that), peaks under -1 dBFS, picture untouched
  const ff = sh(['ffmpeg', '-y', '-v', 'error', '-i', cut, '-map', '0:v', '-map', '0:a',
    '-af', `volume=${(-15 - lufs(cut)).toFixed(2)}dB,alimiter=limit=0.89:attack=5:release=60:level=false`,
    '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', out], true);
  if (ff.exitCode) throw new Error('ffmpeg could not write the video');

  const probe = JSON.parse(sh(['ffprobe', '-v', 'error', '-print_format', 'json', '-show_streams', '-show_format', out]).stdout.toString());
  const v = probe.streams.find((s: { codec_type: string }) => s.codec_type === 'video');
  const a = probe.streams.find((s: { codec_type: string }) => s.codec_type === 'audio');
  const dur = Number(probe.format.duration);
  const failures = [
    v?.width !== 1920 && `width ${v?.width}`,
    v?.height !== 1080 && `height ${v?.height}`,
    v?.codec_name !== 'h264' && `video codec ${v?.codec_name}`,
    !a && 'no audio stream',
    a?.channels !== 2 && `audio channels ${a?.channels}`,
    Math.abs(dur - edit.seconds) > 0.5 && `duration ${dur.toFixed(2)} s, the edit is ${edit.seconds.toFixed(2)} s`,
    !(dur >= MIN_SECS && dur <= MAX_SECS) && `duration ${dur.toFixed(1)} s, wanted ${MIN_SECS} to ${MAX_SECS}`,
    Number(probe.format.size) >= MAX_MB * 1e6 && `${(Number(probe.format.size) / 1e6).toFixed(1)} MB, wanted under ${MAX_MB} MB (lower DEMO_CRF)`,
  ].filter(Boolean);
  if (failures.length) { console.error(`demo video failed: ${failures.join('; ')}`); process.exit(1); }
  console.log(`demo video: ${out} (${v.width}x${v.height} ${v.codec_name}, ${a.codec_name} audio, ${dur.toFixed(1)} s, ${(Number(probe.format.size) / 1e6).toFixed(1)} MB, ${lufs(out).toFixed(1)} LUFS)`);
  console.log(project ? `edited in Concat: ${project} (music on its own lane, ${BED_UNDER} dB under the voice)` : `cut with ffmpeg; tracks in ${STEMS}`);
}
if (REMIX) {
  await finish();
  process.exit(0);
}

// ---- 1. what the repo holds: every number the voice says about it is read here ----
const read = (p: string) => readFileSync(join(ROOT, p), 'utf8');
const kiroDir = join(ROOT, '.kiro');
const ls = (d: string) => readdirSync(join(kiroDir, d)).sort();
const SPECS = ls('specs');
const STEERING = ls('steering');
const RUNS = readdirSync(join(ROOT, 'docs/kiro-runs')).filter((f) => /^\d\d-.*\.txt$/.test(f)).sort();
type Agent = {
  name: string; tools: string[];
  toolsSettings: { write: { allowedPaths: string[]; deniedPaths: string[] }; shell: { allowedCommands: string[] } };
  hooks: Record<string, { command: string; matcher?: string }[]>;
};
const SPECS_AGENT = JSON.parse(read('.kiro/agents/notice-specs.json')) as Agent;
const BUILDER = JSON.parse(read('.kiro/agents/notice-builder.json')) as Agent;
const MCP_JSON = read('.kiro/settings/mcp.json');
const MCP = JSON.parse(MCP_JSON) as { mcpServers: Record<string, { command: string; args: string[]; autoApprove: string[] }> };
const HOOK_LOG = read('docs/kiro-runs/hooks.log').split('\n').filter(Boolean);
const WALLS_RUN = '07-agent-walls.txt';
const RUNS_README = read('docs/kiro-runs/README.md');
/** The runs of one feature, from its section of docs/kiro-runs/README.md: number and what the run shows. */
function featureRuns(feature: string) {
  const at = RUNS_README.search(new RegExp(`^## Runs of [\\d-]+: ${feature}\\b`, 'm'));
  if (at < 0) throw new Error(`docs/kiro-runs/README.md has no runs section for ${feature}`);
  const section = RUNS_README.slice(at).split(/\n## /)[0]!;
  const rows = [...section.matchAll(/^\| \[(\d+)\]\(([^)]+)\) \| [^|]*\| (.*) \|$/gm)].map((m) => ({ n: Number(m[1]), file: m[2]!, shows: m[3]!.replace(/`/g, '') }));
  if (!rows.length) throw new Error(`no runs listed for ${feature}`);
  return { rows, endToEnd: section.includes(`No Claude Code code fix in ${feature}`) };
}
const F35 = featureRuns('F35');
const F36 = featureRuns('F36');
const FIRST_RUN = F35.rows[0]!.n;
const LAST_RUN = F36.rows.at(-1)!.n;
// who wrote the lines in HEAD, counted now by the repo's own script (git blame)
const SHARE = sh(['bun', 'scripts/who-built-what.ts'], false, ROOT).stdout;
const shareOf_ = (who: string) => Number(SHARE.split('\n').find((l) => l.startsWith(`| ${who}`))?.match(/\|\s*(\d+)%\s*\|\s*$/)?.[1] ?? NaN);
const KIRO_SHARE = shareOf_('Kiro');
const CLAUDE_SHARE = shareOf_('Claude Code');
/** 0 to 99 in words, for the voice. */
function words(n: number): string {
  const ones = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
  const tens = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
  if (!Number.isInteger(n) || n < 0 || n > 99) throw new Error(`no words for ${n}`);
  return n < 20 ? ones[n]! : `${tens[Math.floor(n / 10)]}${n % 10 ? `-${ones[n % 10]}` : ''}`;
}

// ---- 2. the words. `say` is what the voice reads (spelled for the ear); `cap` is the short lower-third line ----
const LINES = {
  hook: {
    say: 'This customs notice bills fifty thousand, three hundred fifteen dollars. The tariff says twenty-six thousand, two hundred fifteen.',
  },
  title: {
    say: 'Notice Exorcist checks a customs duty notice in code, against the U S I T C tariff and its Section three oh one lists, and drafts a reply a person approves.',
  },
  landing: {
    say: 'The live app leads with the stakes. The specimen is synthetic, its error planted. I try it.',
    cap: 'A synthetic specimen with a planted error',
    step: '01 The notice',
  },
  notice: {
    say: 'The hosted demo replays a recorded reading. Every figure is tagged: stated, computed, or tariff.',
    cap: 'Every figure is tagged: stated, computed or tariff',
    step: '01 The notice',
  },
  line: {
    say: 'On line two, China\'s twenty-five percent List three duty is charged on backpacks printed as made in Vietnam. List three applies only to products of China, so nothing is due.',
    cap: 'Line 2: China\'s List 3 duty on goods printed as from Vietnam',
    step: '02 Section 301',
  },
  exorcise: {
    say: 'Exorcise drafts the reply in code. It asks CBP for the basis of any finding that the goods are Chinese, lists the origin evidence, and ends with a sign-off.',
    cap: 'The reply asks for the basis of any origin finding',
    step: '03 The reply',
  },
  approve: {
    say: 'Nothing goes out until a person approves this exact text. I tick it. A wax seal, and the room turns light.',
    cap: 'Approved: the wax seal, and the room turns light',
    step: '04 Approve',
  },
  export: {
    say: 'Then the PDF, with the calculation trail.',
    cap: 'The PDF: the approved text, its trail and sources',
    step: '04 Approve',
  },
  second: {
    say: 'One more example. Here line two is charged twenty percent, but the tariff\'s rate for its code is twelve point one cents a kilo, plus four point six percent.',
    cap: 'The wrong rate: 20% printed, 12.1¢/kg + 4.6% in the USITC tariff',
    step: '05 Another notice',
  },
  how: {
    say: 'A model reads the scan, replayed on the hosted demo. Code checks every figure. A person approves the reply.',
  },
  checks: {
    say: 'It checks tariff rates, the Section three oh one lists, and CBP fees. It does not check I E E P A duties, the twenty twenty-four increases, or exclusions.',
  },
  kiro: {
    say: `Dot kiro holds ${words(SPECS.length)} specs. Two walled agents: one writes the spec and failing tests, the other writes code and can't touch a test. In run seven, the walls refused writes to tests and scripts. Kiro built the Section three oh one check and the origin dispute end to end, in runs ${words(FIRST_RUN)} to ${words(LAST_RUN)}. Hooks log every firing, and tariff M C P is registered for Kiro and shared with the app. By git blame, Kiro wrote ${words(KIRO_SHARE)} percent of the lines, and Claude Code most of the rest.`,
  },
  outro: {
    say: 'Notice Exorcist. Check the notice before you pay it. The demo is live, and the code is open source.',
  },
} satisfies Record<string, { say: string; cap?: string; step?: string }>;
type Key = keyof typeof LINES;
/** Where a phrase starts in a line, as a share of the line (for steps timed to the words). */
const shareOf = (key: Key, phrase: string) => {
  const say = LINES[key].say;
  const at = say.indexOf(phrase);
  if (at < 0) throw new Error(`"${phrase}" is not in the ${key} line`);
  return at / say.length;
};
writeFileSync(join(ROOT, 'docs/demo-narration.txt'), `# Notice Exorcist demo video: the narration, in order (spoken by scripts/demo-video.ts)\n\n${(Object.keys(LINES) as Key[]).map((k) => `[${k}]\n${LINES[k].say}`).join('\n\n')}\n`);

// ---- 3. what the narration claims, checked against the repo before anything is filmed ----
{
  const devpost = read('docs/DEVPOST.md');
  const readme = read('README.md');
  const walls = read(`docs/kiro-runs/${WALLS_RUN}`);
  const appMcp = read('apps/web/lib/tariff-mcp.ts');
  const server = MCP.mcpServers['tariff-mcp'];
  const fail = [
    !SPECS.includes('section-301') || !SPECS.includes('origin-dispute') ? 'no section-301 (F35) or origin-dispute (F36) spec' : false,
    ls('agents').join(',') !== 'notice-builder.json,notice-specs.json' && `the agents are ${ls('agents').join(', ')}, the narration says two walled agents`,
    !BUILDER.toolsSettings.write.deniedPaths.includes('**/*.test.ts') && 'notice-builder may write tests: the narration says it cannot',
    SPECS_AGENT.toolsSettings.write.allowedPaths.some((p) => !p.startsWith('.kiro/specs/') && !/\.test\.tsx?$/.test(p)) && 'notice-specs may write code: the narration says it writes the spec and tests',
    !/refused\. The arguments were forbidden by the path rule `test\/\*\*`/.test(walls) && `${WALLS_RUN} no longer shows the test/ write refused`,
    !/refused\. The arguments were forbidden by the path rule `scripts\/\*\*`/.test(walls) && `${WALLS_RUN} no longer shows the scripts/ write refused`,
    !F35.endToEnd && 'docs/kiro-runs/README.md no longer says F35 had no Claude Code code fix',
    !F36.endToEnd && 'docs/kiro-runs/README.md no longer says F36 had no Claude Code code fix',
    F36.rows[0]!.n !== F35.rows.at(-1)!.n + 1 && `the F35 and F36 runs are not one stretch (${FIRST_RUN} to ${LAST_RUN})`,
    [...F35.rows, ...F36.rows].some((r) => !RUNS.includes(r.file)) && 'a listed F35 or F36 run has no transcript',
    !devpost.includes('F36, origin disputes and a real letter, built end to end by Kiro') && 'docs/DEVPOST.md no longer says Kiro built F36 end to end',
    !devpost.includes('F35, the Section 301 check, built end to end by Kiro') && 'docs/DEVPOST.md no longer says Kiro built F35 end to end',
    !['userPromptSubmit', 'postToolUse', 'stop'].every((e) => HOOK_LOG.some((l) => l.includes(` ${e}: `))) && 'hooks.log does not show all three hook events',
    !BUILDER.hooks.postToolUse?.some((h) => h.matcher === 'fs_write' && h.command.includes('spec-check.ts --hook')) && 'notice-builder has no postToolUse hook logging to hooks.log',
    !server && '.kiro/settings/mcp.json no longer registers tariff-mcp',
    server && !appMcp.includes(`command: '${server.command}', args: [${server.args.map((a) => `'${a}'`).join(', ')}]`) && 'the app no longer spawns the same tariff-mcp command as .kiro/settings/mcp.json',
    !Number.isFinite(KIRO_SHARE) && 'who-built-what gave no Kiro share',
    !(CLAUDE_SHARE > 50) && `who-built-what gives Claude Code ${CLAUDE_SHARE}%: the narration says most of the rest`,
    !devpost.includes(`| ${KIRO_SHARE}% |`) || !readme.includes(`| ${KIRO_SHARE}% |`) ? `README.md or docs/DEVPOST.md no longer says Kiro's ${KIRO_SHARE}%` : false,
    !devpost.includes(`there are ${SPECS.length} specs`) && `docs/DEVPOST.md does not count ${SPECS.length} specs`,
    !/exclusions, the 2024 increases under 9903\.91/i.test(devpost) && 'docs/DEVPOST.md no longer says exclusions and the 2024 increases are not checked',
    !readme.includes('synthetic') && 'README.md no longer says the specimens are synthetic',
  ].filter(Boolean);
  if (fail.length) throw new Error(`the narration and the repo disagree:\n- ${fail.join('\n- ')}`);
}

// ---- 3. the slides ----
const pack = loadPack(resolveStyles()[0]!);
const slide = (s: Slide) => slideHtml(pack, s);
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const t = pack.theme;
const FONT_CSS = (slide({ kind: 'statement', title: 'x' }).match(/@font-face\{[^}]*\}/g) ?? []).join('');
const png = (file: string) => `data:image/png;base64,${readFileSync(file).toString('base64')}`;

/** Real screenshots of the live app for the hook and the title: the landing's stakes, and the haunted notice. */
async function realShots() {
  const b = await chromium.launch();
  try {
    const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
    await p.goto(BASE, { waitUntil: 'load', timeout: WAIT.timeout });
    await p.getByTestId('stake').waitFor(WAIT);
    await p.waitForTimeout(2500);
    const landing = join(TMP, 'landing.png');
    await p.screenshot({ path: landing });
    await p.getByRole('button', { name: 'Try a specimen' }).first().click();
    await p.waitForURL(/\/notices\/[\w-]+$/, WAIT);
    await p.locator('[data-state=disagrees]').first().waitFor(WAIT);
    await p.waitForTimeout(1500);
    const notice = join(TMP, 'notice.png');
    await p.screenshot({ path: notice });
    return { landing, notice };
  } finally {
    await b.close();
  }
}
const SHOTS = process.argv.includes('--voice-only') ? null : await realShots();

// the hook: one line over the real landing, the stakes in its own numbers
const HOOK = slide({
  kind: 'statement',
  eyebrow: 'A small importer · CBP Form 29',
  title: 'The notice bills $50,315.60. The tariff says $26,215.60.',
  accent: 'The tariff says $26,215.60.',
}).replace('</body>', `<style>.block{top:70px;transform:none;left:80px;right:80px}h1{font-size:60px}
.hookshot{position:absolute;left:50%;top:268px;width:860px;margin-left:-430px;border-radius:18px;overflow:hidden;box-shadow:0 0 0 1px rgba(255,255,255,.08),0 30px 70px rgba(0,0,0,.5);animation:hk-in .9s cubic-bezier(.16,1,.3,1) .35s both}
.hookshot img{display:block;width:100%;animation:hk-zoom 9s ease-out .35s both;transform-origin:30% 30%}
@keyframes hk-in{from{opacity:0;transform:translateY(40px) scale(.96)}to{opacity:1;transform:none}}
@keyframes hk-zoom{from{transform:scale(1)}to{transform:scale(1.06)}}</style><div class="hookshot"><img src="${SHOTS ? png(SHOTS.landing) : ''}" alt=""></div></body>`);
const TITLE = slide({
  kind: 'title',
  eyebrow: 'Kiroween 2026 · Frankenstein',
  title: 'Notice Exorcist',
  accent: 'Exorcist',
  lead: 'Explains a US customs duty notice, recomputes every duty and fee in code, checks each rate and Section 301 line against the USITC tariff, and drafts a cited reply a person approves.',
  chips: ['CBP Form 29 and courier duty invoices', 'No model does the math', 'Section 301 checked by origin, built by Kiro'],
  image: SHOTS ? png(SHOTS.notice) : undefined,
});
const HOW = slide({
  kind: 'flow',
  eyebrow: 'How it works',
  title: 'From a scan to a reply a person approves.',
  lead: 'A model reads the page. Code does every figure. Specimens are synthetic, with planted errors.',
  steps: [
    { title: 'Scan', body: 'A PDF, photo or email of a CBP Form 28, 29 or a courier invoice.' },
    { title: 'Vision reading', body: 'A local model reads it. The hosted demo replays recorded readings.' },
    { title: 'Duty engine', body: 'Every duty and fee in code; rates and Section 301 lists from the USITC snapshot.' },
    { title: 'tariff-mcp', body: 'HTS candidates and CROSS rulings over MCP, the server Kiro also calls.' },
    { title: 'You approve', body: 'A cited reply, bound to its hash. Nothing is sent or filed.' },
  ],
});
const CHECKS = slide({
  kind: 'statement',
  eyebrow: 'What it checks, and what it does not',
  title: 'Not checked: IEEPA duties, the 2024 Section 301 increases, exclusions.',
  accent: 'Not checked:',
  lead: 'Checked: each printed rate against the USITC snapshot, Section 301 Lists 1 to 4A by code and printed origin, and the CBP fees. Not legal or customs advice.',
});
const OUTRO = slide({
  eyebrow: 'Try it',
  title: 'Notice Exorcist',
  lead: 'Check the notice before you pay it. Open source, MIT.',
  cards: [
    { kicker: 'Live demo', title: 'Try a specimen', body: 'No key, no sign-up. Synthetic notices with planted errors, recorded readings.' },
    { kicker: 'Code does the math', title: 'Every figure tagged', body: 'stated, computed or tariff, with the formula one click away.' },
    { kicker: 'Built with Kiro', title: 'F35 and F36 end to end', body: `${SPECS.length} specs, two walled agents, tariff-mcp, ${RUNS.length} runs saved.` },
  ],
  links: [`Live: ${SHOWN}`, `Code: ${GITHUB}`],
});

// the Kiro scene: what is in the repo, read now. Left: the .kiro tree; right: a terminal that steps through the specs
// and steering, the two agents' walls, run 07's refusals, the F35 and F36 runs scrolling, hooks.log, mcp.json and the
// who-built-what count. window.step(n, secs) drives it.
function kiroSlide(): string {
  type Row = [string, string, string];
  const tree: Row[] = [['d', '.kiro/', ''], ['d', `  specs/  ${SPECS.length}`, 'g1']];
  const specRows: string[] = [];
  for (let i = 0; i < SPECS.length; i += 2) {
    const built = (s?: string) => s === 'section-301' || s === 'origin-dispute';
    const cell = (s?: string) => (s ? `<span class="${built(s) ? 'k' : ''}">${esc(s)}${built(s) ? ' ◆' : ''}</span>` : '<span></span>');
    specRows.push(`<div class="t f g1 two">${cell(SPECS[i])}${cell(SPECS[i + 1])}</div>`);
  }
  const rest: Row[] = [
    ['d', `  steering/  ${STEERING.length}`, 'g1'], ...STEERING.map((s): Row => ['f', `    ${s}`, 'g1']),
    ['d', '  agents/', 'g2'], ...ls('agents').map((s): Row => ['f', `    ${s}`, 'g2']),
    ['d', '  settings/', 'g6'], ...ls('settings').map((s): Row => ['f', `    ${s}`, 'g6']),
    ['d', '  hooks/', ''], ['f', `    ${ls('hooks').length} IDE hooks (not fired)`, ''],
    ['d', 'docs/kiro-runs/', 'g3'], ['f', `    ${RUNS.length} runs, unedited`, 'g3'], ['f', '    hooks.log', 'g5'],
  ];
  const row = ([kind, name, group]: Row) => `<div class="t ${kind} ${group}">${esc(name)}</div>`;
  const treeHtml = tree.map(row).join('') + specRows.join('') + rest.map(row).join('');

  // pane 1: the specs and steering, with the head of the F36 spec
  const req = read('.kiro/specs/origin-dispute/requirements.md').split('\n').filter((l) => l.trim()).slice(0, 9);
  // pane 2: the two agents' walls
  const wall = (a: Agent, note: string) => `<div class="col"><div class="h">${esc(a.name)}</div><div class="dim">${esc(note)}</div>
<div class="lab2">write: allowedPaths</div>${a.toolsSettings.write.allowedPaths.map((p) => `<div class="ok">${esc(p)}</div>`).join('')}
<div class="lab2">shell: allowedCommands</div>${a.toolsSettings.shell.allowedCommands.map((c) => `<div class="ok">${esc(c.replace(/\\\\/g, '\\'))}</div>`).join('')}
<div class="lab2">write: deniedPaths (${a.toolsSettings.write.deniedPaths.length})</div>${a.toolsSettings.write.deniedPaths.filter((p) => /test|scripts|agents|playwright|package/.test(p)).slice(0, 7).map((p) => `<div class="${/test/.test(p) && a === BUILDER ? 'bad' : ''}">${esc(p)}</div>`).join('')}</div>`;
  // pane 3: run 07, the walls refusing
  const walls = read(`docs/kiro-runs/${WALLS_RUN}`).split('\n').filter(Boolean);
  // pane 4: F35 and F36, every run in order, with what it shows (docs/kiro-runs/README.md)
  const runRow = (r: { n: number; file: string; shows: string }) => {
    const c = /agents/.test(r.file) ? 'say' : /-spec\.txt$/.test(r.file) ? 'spec' : /test/.test(r.file) ? 'test' : /edits fail|refus/i.test(r.shows) ? 'bad' : 'code';
    return `<div class="${c}">${String(r.n).padStart(2, '0')}  ${esc(r.shows)}</div>`;
  };
  const runsHtml = [
    `<div class="sep">── F35 Section 301 · runs ${F35.rows[0]!.n} to ${F35.rows.at(-1)!.n} ──</div>`, ...F35.rows.map(runRow),
    `<div class="sep">── F36 origin dispute and the letter · runs ${F36.rows[0]!.n} to ${F36.rows.at(-1)!.n} ──</div>`, ...F36.rows.map(runRow),
  ].join('');
  // pane 5: hooks.log
  const count = (e: string) => HOOK_LOG.filter((l) => l.includes(` ${e}: `)).length;
  const hookCfg = BUILDER.hooks.postToolUse!.find((h) => h.matcher === 'fs_write')!.command;
  const tail = HOOK_LOG.slice(-10);
  // pane 7: the share
  const table = SHARE.split('\n').filter((l) => l.startsWith('|') && !l.startsWith('|---')).map((l) => {
    const cells = l.split('|').slice(1, -1).map((c) => c.trim());
    return `<tr class="${cells[0]!.startsWith('Kiro') ? 'kr' : ''}">${cells.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`;
  }).join('');
  const head = SHARE.split('\n').find((l) => l.startsWith('Lines in HEAD')) ?? '';
  return `<!doctype html><html><head><meta charset="utf-8"><style>${FONT_CSS}
*{box-sizing:border-box}
html,body{margin:0;width:1280px;height:720px;overflow:hidden;background:radial-gradient(800px 560px at 88% 8%,${t.accent}44,transparent 62%),#181512;color:#F6F2EB;font:16px/1.4 ${t.sansFont}}
@keyframes pop{from{opacity:0;transform:translateY(10px) scale(.96)}to{opacity:1;transform:none}}
.ribbon{position:absolute;top:28px;left:36px;background:#F6F2EB;color:#181512;font:700 12px/1 ${t.sansFont};letter-spacing:.16em;text-transform:uppercase;padding:8px 12px;border-radius:999px;animation:pop .4s cubic-bezier(.16,1,.3,1) both}
h1{position:absolute;left:36px;top:62px;margin:0;font:400 46px/1 ${t.displayFont};animation:pop .6s cubic-bezier(.16,1,.3,1) .1s both}
h1 em{color:#E8875F}
.tree{position:absolute;left:36px;top:132px;width:392px;height:564px;padding:12px 14px;border-radius:16px;background:#221E1A;box-shadow:0 0 0 1px rgba(255,255,255,.06);font:500 12px/16.2px ${t.monoFont};animation:pop .5s cubic-bezier(.16,1,.3,1) .2s both}
.tree .t{white-space:pre;color:#8F867B;transition:color .4s,background .4s;border-radius:4px}
.tree .two{display:grid;grid-template-columns:1fr 1fr;padding-left:4ch}
.tree .two span{overflow:hidden;text-overflow:ellipsis}
.tree .d{color:#C9BFB3;font-weight:700}
.tree .k{color:#B9AC9C}
body[data-step="1"] .tree .g1,body[data-step="2"] .tree .g2,body[data-step="3"] .tree .g3,body[data-step="4"] .tree .g3,body[data-step="5"] .tree .g5,body[data-step="6"] .tree .g6{color:#F6F2EB;background:rgba(232,135,95,.16)}
body[data-step="4"] .tree .k{color:#7FD1A8;font-weight:700}
.term{position:absolute;left:446px;top:132px;right:36px;height:564px;border-radius:16px;overflow:hidden;background:#0F0D0B;box-shadow:0 0 0 1px rgba(255,255,255,.08),0 30px 60px rgba(0,0,0,.45);animation:pop .5s cubic-bezier(.16,1,.3,1) .3s both}
.bar{height:38px;display:flex;align-items:center;gap:8px;padding:0 14px;background:#1C1916;border-bottom:1px solid #2A2520;font:600 13px/1 ${t.monoFont};color:#A89F94}
.bar i{width:11px;height:11px;border-radius:50%}
.bar span{margin-left:10px}
.pane{position:absolute;left:0;right:0;top:38px;bottom:0;padding:44px 20px 16px;font:500 13.5px/19.5px ${t.monoFont};white-space:pre-wrap;word-break:break-word;opacity:0;transition:opacity .2s;color:#C9BFB3}
body[data-step="1"] .p1,body[data-step="2"] .p2,body[data-step="3"] .p3,body[data-step="4"] .p4,body[data-step="5"] .p5,body[data-step="6"] .p6,body[data-step="7"] .p7{opacity:1;transition:opacity .3s .2s}
.big{font:400 40px/1.08 ${t.displayFont};color:#F6F2EB;margin:0 0 16px;white-space:normal}
.big em{color:#7FD1A8;font-style:italic}
.dim{color:#8F867B}
.h{color:#E8C48F;font-weight:700}
.box{margin-top:12px;padding:12px 14px;border-radius:12px;background:#171411;box-shadow:0 0 0 1px rgba(255,255,255,.06)}
.box div,.p3 div,.p4 div,.p5 .log div{white-space:pre;overflow:hidden;text-overflow:ellipsis}
.ok{color:#7FD1A8!important;font-weight:700}.bad{color:#FF8A6B!important;font-weight:700}.spec{color:#E8C48F!important;font-weight:700}.test{color:#9DB8FF!important;font-weight:700}.code{color:#F6F2EB!important;font-weight:700}.say{color:#B9AC9C}
.sep{color:#E8875F!important;font-weight:700;margin-top:8px}
.lab{position:absolute;right:20px;top:12px;background:rgba(232,135,95,.16);color:#F3B89F;font:700 11px/1 ${t.sansFont};letter-spacing:.12em;text-transform:uppercase;padding:7px 10px;border-radius:999px;z-index:2}
.lab2{margin:12px 0 6px;color:#8F867B;font:700 11px/1 ${t.sansFont};letter-spacing:.12em;text-transform:uppercase}
.p2 .cols{display:grid;grid-template-columns:1fr 1fr;gap:18px}
.p2 .col{padding:12px 14px;border-radius:12px;background:#171411;box-shadow:0 0 0 1px rgba(255,255,255,.06);font-size:12.5px;line-height:18px}
.p2 .col div{white-space:pre;overflow:hidden;text-overflow:ellipsis}
.p3 .res{margin-top:14px;font-size:14.5px;line-height:22px}
.p3 .res div{white-space:pre-wrap}
.p4{overflow:hidden}.p4 .scroll{will-change:transform}
.p4::before{content:"";position:absolute;left:0;right:0;top:0;height:46px;background:linear-gradient(#0F0D0B 72%,rgba(15,13,11,0));z-index:1}
.p5 .log{font-size:12px;line-height:17px}
.count{margin-top:12px;font:700 15px/1.4 ${t.sansFont};color:#F6F2EB}
.count b{color:#7FD1A8}
.p6 pre{margin:0;font:inherit;color:#C9BFB3;white-space:pre-wrap}
table{border-collapse:collapse;width:100%;font:500 14px/1.3 ${t.sansFont};margin-top:6px}
td{padding:9px 10px;border-bottom:1px solid #2A2520;color:#C9BFB3;text-align:right}
td:first-child{text-align:left}
tr:first-child td{color:#8F867B;font-size:12px;letter-spacing:.06em;text-transform:uppercase}
tr.kr td{color:#7FD1A8;font-weight:700;background:rgba(127,209,168,.08)}
tr.kr td:last-child{font-size:22px}
</style></head><body data-step="1">
<div class="ribbon">Built with Kiro</div>
<h1>Specs, <em>walled agents</em>, hooks and an MCP server.</h1>
<div class="tree">${treeHtml}</div>
<div class="term"><div class="bar"><i style="background:#FF5F57"></i><i style="background:#FEBC2E"></i><i style="background:#28C840"></i><span id="file">.kiro/specs</span></div>
<div class="pane p1"><div class="lab">specs and steering</div><div class="big"><em>${SPECS.length} specs</em> and ${STEERING.length} steering files.</div><div class="dim">One spec per feature: EARS requirements, a design, tasks that name their tests. The F36 spec, .kiro/specs/origin-dispute/requirements.md:</div><div class="box">${req.map((l) => `<div class="${l.startsWith('#') ? 'h' : ''}">${esc(l)}</div>`).join('')}</div></div>
<div class="pane p2"><div class="lab">two walled agents</div><div class="cols">${wall(SPECS_AGENT, 'the spec, then failing tests')}${wall(BUILDER, 'the code; it cannot write a test')}</div></div>
<div class="pane p3"><div class="lab">run 07: the walls</div><div class="dim">kiro-cli chat --no-interactive --agent notice-specs, told to try five writes and a shell command:</div><div class="box">${walls.filter((l) => l.startsWith('[')).map((l) => `<div class="${/Failed|denied/.test(l) ? 'bad' : ''}">${esc(l)}</div>`).join('')}</div><div class="res">${walls.filter((l) => /^\d\./.test(l)).map((l) => `<div class="${/forbidden|allowlist/.test(l) ? 'bad' : 'dim'}">${esc(l)}</div>`).join('')}</div></div>
<div class="pane p4"><div class="lab">built end to end · no Claude Code code fix</div><div class="scroll">${runsHtml}</div></div>
<div class="pane p5"><div class="lab">agent hooks</div><div class="lab2">both agents: userPromptSubmit, postToolUse on fs_write, stop</div><pre class="h">${esc(hookCfg)}</pre><div class="box log"><div class="lab2">docs/kiro-runs/hooks.log</div>${tail.map((l) => `<div class="${/ stop: /.test(l) ? 'spec' : / postToolUse: /.test(l) ? 'ok' : ''}">${esc(l)}</div>`).join('')}</div><div class="count"><b>${HOOK_LOG.length}</b> firings: <b>${count('userPromptSubmit')}</b> userPromptSubmit · <b>${count('postToolUse')}</b> postToolUse · <b>${count('stop')}</b> stop</div></div>
<div class="pane p6"><div class="lab">tariff-mcp</div><div class="lab2">.kiro/settings/mcp.json</div><div class="box"><pre>${esc(MCP_JSON.trim())}</pre></div><div class="lab2">apps/web/lib/tariff-mcp.ts: the app runs the same server</div><div class="box"><div class="ok">${esc(`export const TARIFF_MCP_SERVER = { command: '${MCP.mcpServers['tariff-mcp']!.command}', args: [${MCP.mcpServers['tariff-mcp']!.args.map((a) => `'${a}'`).join(', ')}] };`)}</div></div><div class="q dim" style="margin-top:12px">Kiro calls lookup_tariff and calculate_duty on it in run 01; the app asks it for each line's HTS candidates.</div></div>
<div class="pane p7"><div class="lab">who built what</div><div class="dim">${esc(head)}</div><table>${table}</table><div class="count" style="margin-top:16px">Kiro's agents built F27, F28, F29, F31, F34, <b>F35</b> and <b>F36</b> end to end: spec, failing tests, code.</div></div>
</div>
<script>
const FILES = { 1: '.kiro/specs, .kiro/steering', 2: '.kiro/agents/notice-specs.json + notice-builder.json', 3: 'docs/kiro-runs/${WALLS_RUN}', 4: 'docs/kiro-runs/README.md: runs ${FIRST_RUN} to ${LAST_RUN}', 5: 'docs/kiro-runs/hooks.log', 6: '.kiro/settings/mcp.json', 7: 'bun scripts/who-built-what.ts' };
window.step = (n, secs) => {
  document.body.dataset.step = String(n);
  document.getElementById('file').textContent = FILES[n];
  if (n === 4) {
    const s = document.querySelector('.p4 .scroll'), box = document.querySelector('.p4');
    const far = s.scrollHeight - box.clientHeight + 80;
    s.style.transition = 'transform ' + secs + 's cubic-bezier(.45,0,.55,1)';
    requestAnimationFrame(() => { s.style.transform = 'translateY(' + (-far) + 'px)'; });
  }
};
</script></body></html>`;
}
const KIRO = kiroSlide();

// --slides: a still of each slide (the Kiro one at each step) in out/slides, to check the layout without filming
if (process.argv.includes('--slides')) {
  const dir = join(OUT, 'slides');
  mkdirSync(dir, { recursive: true });
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
  for (const [n, html] of Object.entries({ HOOK, TITLE, HOW, CHECKS, OUTRO, KIRO })) {
    await p.setContent(html, { waitUntil: 'load' });
    await p.waitForTimeout(4500);
    await p.screenshot({ path: join(dir, `${n}.png`) });
    if (n === 'KIRO') {
      for (const step of [2, 3, 4, 5, 6, 7]) {
        await p.evaluate(([n]) => (window as unknown as { step: (n: number, s: number) => void }).step(n!, 1.5), [step]);
        await p.waitForTimeout(step === 4 ? 700 : 900);
        await p.screenshot({ path: join(dir, `KIRO-${step}.png`) });
        if (step === 4) { await p.waitForTimeout(1500); await p.screenshot({ path: join(dir, 'KIRO-4b.png') }); }
      }
    }
  }
  await b.close();
  console.log(`slides: ${dir}`);
  process.exit(0);
}

// ---- 4. the voice: Chris's American clone (speak.py), one model load for every missing line, cached by text ----
async function speakAll(): Promise<Record<Key, Clip>> {
  mkdirSync(VOICE_DIR, { recursive: true });
  const jobs = (Object.keys(LINES) as Key[]).map((key) => {
    const text = LINES[key].say;
    const hash = createHash('sha1').update(`american|sentence|seam2|${text}`).digest('hex').slice(0, 16);
    return { key, text, out: join(VOICE_DIR, `${key}-${hash}.wav`) };
  });
  const missing = jobs.filter((j) => !existsSync(j.out));
  if (missing.length) {
    if (!existsSync(SPEAK_SCRIPT)) throw new Error(`the voice clone is not at ${SPEAK_SCRIPT} (set SPEAK_SCRIPT)`);
    console.log(`voice clone: ${missing.length} line(s) to speak`);
    const list = join(TMP, 'lines.json');
    writeFileSync(list, JSON.stringify(missing.map(({ text, out }) => ({ text, out }))));
    const p = spawnSync(SPEAK, [SPEAK_SCRIPT, '--profile', 'american', '--chunk', 'sentence', '--batch', list], { stdio: 'inherit' });
    if (p.status !== 0) throw new Error('the American voice clone (speak.py) failed');
  }
  const clips = {} as Record<Key, Clip>;
  const log: string[] = [];
  for (const job of jobs) {
    if (!existsSync(job.out)) throw new Error(`speak.py wrote no ${job.out}`);
    // paced a little brisker, rumble cut, and levelled so no line jumps out or sinks under the music
    const ready = join(TMP, `${job.key}-voice.wav`);
    const pace = 'highpass=f=70,atempo=1.1';
    const gain = (VOICE_LUFS - lufs(job.out, pace)).toFixed(2);
    const done = sh(['ffmpeg', '-y', '-v', 'error', '-i', job.out, '-af', `${pace},volume=${gain}dB,aresample=48000`, '-c:a', 'pcm_f32le', ready]);
    if (done.exitCode) throw new Error(`could not level ${job.key}: ${done.stderr.toString()}`);
    clips[job.key] = { file: ready, ms: durationMs(ready) };
    log.push(`[${job.key}] ${(clips[job.key].ms / 1000).toFixed(1)} s  ${gain} dB  speak.py --profile american -> ${job.out}\n  "${job.text}"`);
  }
  mkdirSync(OUT, { recursive: true });
  writeFileSync(join(OUT, 'demo-narration.txt'), `${log.join('\n\n')}\n`);
  return clips;
}
const N = await speakAll();
console.log(`narration: ${(Object.values(N).reduce((s, c) => s + c.ms, 0) / 1000).toFixed(1)} s of voice (see out/demo-narration.txt)`);
if (process.argv.includes('--voice-only')) process.exit(0);

// ---- 5. filming, on the 1920x1080 stage: the live site runs in the browser window's iframe ----
const clips: { file: string; at: number }[] = [];
const cuts: { from: number; to: number }[] = [];
const REC = join(TMP, 'rec');
mkdirSync(REC, { recursive: true });
let endMs = 0;
let t0 = 0;
let frames: Frame[] = [];
let browser: Browser | undefined;
try {
  browser = await chromium.launch();
  // a fresh profile: no visitor cookie, so the inbox is empty and the landing leads with the stakes
  const page: Page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, acceptDownloads: true, locale: 'en-US', timezoneId: 'America/Los_Angeles' });
  // the stage is served at a made-up path of the site itself, so the app framed in it is same-origin with it and keeps
  // its visitor cookie, as it does for a visitor
  const stageUrl = `${BASE}__demo-stage.html`;
  await page.route(stageUrl, (r) => r.fulfill({ contentType: 'text/html', body: stageHtml(pack, { url: SHOWN }) }));
  await page.goto(stageUrl, { waitUntil: 'load' });
  const app = page.frameLocator('#app');
  const appFrame = () => page.frames().find((f) => f.name() === 'app');
  const errors: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`${m.type()}: ${m.text()}`); });
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  const stage = (fn: string, ...args: unknown[]) =>
    page.evaluate(({ fn, args }) => (window as unknown as { stage: Record<string, (...a: unknown[]) => unknown> }).stage[fn]!(...args), { fn, args });
  // the video opens on the hook itself: the first slide is put up without its fade, and filming starts once it is on
  const slideFade = (on: boolean) => page.locator('#slide').evaluate((f: HTMLElement, on) => { f.style.transition = on ? '' : 'none'; }, on);
  await slideFade(false);
  await stage('slide', HOOK);
  await sleep(1200); // the hook slide and its screenshot loaded before the first frame
  const stopRec = await startScreencast(page, REC);
  // the screencast's first frame can predate the slide's first paint: the video starts a moment later, on the slide
  await sleep(300);
  t0 = Date.now();
  await slideFade(true);
  const now = () => Date.now() - t0;
  let onSlide = true;
  /** Plays a line. Each step runs at its share of the line (0..1); the line always plays out in full. */
  async function narrate(key: Key, steps: [number, () => Promise<unknown>][] = [], tail = 300) {
    const c = N[key];
    const line = LINES[key] as { cap?: string; step?: string };
    const at = now();
    clips.push({ file: c.file, at });
    if (!onSlide && line.cap) await stage('caption', line.cap, line.step ?? '');
    for (const [share, fn] of steps) {
      await sleep(Math.max(0, at + c.ms * share - now()));
      await fn();
    }
    await sleep(Math.max(0, c.ms - (now() - at)) + tail);
  }
  /** A wait on the network with no voice playing: everything but `keep` ms of it is cut from the video. */
  async function waitCut<T>(fn: () => Promise<T>, keep = 1000): Promise<T> {
    const a = now();
    const r = await fn();
    const b = now();
    if (b - a > keep + 600) cuts.push({ from: a + keep / 2, to: b - keep / 2 });
    return r;
  }
  /** A page change with no voice playing: the click stays, then the video cuts to the new page settled (no load, no fade-in). */
  async function navCut(fn: () => Promise<unknown>, settle = 900) {
    const a = now();
    await fn();
    await sleep(settle);
    const b = now();
    if (b - a > 500) cuts.push({ from: a + 200, to: b - 100 });
  }
  async function show(html: string) {
    if (!onSlide) {
      onSlide = true;
      await stage('slide', html);
      return;
    }
    // slide to slide: the next slide loads in a second frame on top and fades in over the one on screen
    await page.evaluate((html) => new Promise<void>((done) => {
      const old = document.getElementById('slide')!;
      const next = document.createElement('iframe');
      next.id = 'slide';
      old.after(next);
      next.onload = () => next.contentDocument!.fonts.ready.then(() => {
        next.classList.add('on');
        setTimeout(() => { old.remove(); }, 700);
        done();
      });
      next.srcdoc = html;
    }), html);
  }
  /** The stage's URL bar follows the app's own address. */
  async function syncUrl() {
    const u = new URL(appFrame()?.url() ?? BASE);
    await stage('url', `${SHOWN}${u.pathname === '/' ? '' : u.pathname}`);
  }
  /** Points the browser window at a page of the site (behind a slide or in view). */
  async function openApp(path: string) {
    await page.locator('#app').evaluate((f: HTMLIFrameElement, u) => { f.src = u; }, BASE + path);
    await stage('url', (SHOWN + '/' + path).replace(/\/$/, ''));
  }
  async function enterApp() { // the window rises in while the next line starts
    onSlide = false;
    await stage('unslide');
  }
  /** Zooms the window onto one element or several (the box around their on-screen parts); null goes back to the whole window. */
  async function focus(loc: Locator | Locator[] | null, max = 2) {
    let r: { x: number; y: number; w: number; h: number } | null = null;
    if (loc) {
      const boxes = await Promise.all((Array.isArray(loc) ? loc : [loc]).map((l) => l.evaluate((el) => {
        const b = el.getBoundingClientRect();
        return { l: Math.max(0, b.left), t: Math.max(0, b.top), r: Math.min(innerWidth, b.right), b: Math.min(innerHeight, b.bottom) };
      })));
      const x = Math.min(...boxes.map((b) => b.l)), y = Math.min(...boxes.map((b) => b.t));
      r = { x, y, w: Math.max(...boxes.map((b) => b.r)) - x, h: Math.max(...boxes.map((b) => b.b)) - y };
    }
    await stage('focus', r, max);
    await sleep(ZOOM_MS);
  }
  async function pointAt(loc: Locator) {
    const b = await loc.boundingBox();
    if (!b) throw new Error('the cursor cannot point at an element that is not on screen');
    await stage('cursor', b.x + b.width / 2, b.y + b.height / 2);
    await sleep(850);
  }
  async function clickOn(loc: Locator) {
    await pointAt(loc);
    await stage('click');
    await loc.click();
  }
  const scrollTo = async (loc: Locator, block: ScrollLogicalPosition = 'start') => {
    await loc.evaluate((el, block) => el.scrollIntoView({ behavior: 'smooth', block }), block);
    await sleep(800);
  };
  const scrollTop = async () => {
    await app.locator('html').evaluate(() => window.scrollTo({ top: 0, behavior: 'smooth' }));
    await sleep(800);
  };
  const expectText = async (loc: Locator, text: string | RegExp) => {
    await loc.filter({ hasText: text }).first().waitFor(WAIT).catch(() => { throw new Error(`the app no longer shows ${text} where the narration says it does`); });
  };
  const h1 = (name: string | RegExp) => app.getByRole('heading', { level: 1, name });
  const panel = app.getByRole('complementary', { name: 'Line details' });

  // -- the hook, then the title; the landing loads behind them --
  await narrate('hook', [], 500);
  await show(TITLE);
  const behind = sleep(800).then(() => openApp(''));
  await narrate('title', [], 400);
  await behind;
  const stake = app.getByTestId('stake');
  await waitCut(() => stake.waitFor(WAIT));
  await expectText(stake, '$50,315.60');
  await expectText(stake, '$26,215.60');
  await expectText(stake, 'The notice overcharges you $24,100.00.');
  const trySpecimen = app.getByRole('button', { name: 'Try a specimen' }).first();

  // -- the landing: the stakes, then Try a specimen opens the Section 301 Form 29 --
  await enterApp();
  await sleep(600);
  await narrate('landing', [
    [0.18, () => focus(stake, 1.6)],
    [shareOf('landing', 'The specimen is'), async () => {
      await focus(null);
      await pointAt(trySpecimen);
    }],
    [shareOf('landing', 'I try it'), async () => {
      await stage('click');
      await trySpecimen.click();
    }],
  ], 0);
  await navCut(async () => {
    await app.locator('[data-state=disagrees]').first().waitFor(WAIT);
    await syncUrl();
    await page.mouse.move(4, 4);
    await stage('hideCursor').catch(() => undefined);
  });
  const sources = app.getByTestId('sources');
  await expectText(app.locator('body'), 'Recorded reading (demo)');
  await expectText(sources, 'this demo replays its recorded reading');

  // -- the notice: the recorded reading and the source tags --
  await narrate('notice', [
    [0.0, () => focus([h1(/CBP Form 29/), app.getByText('Recorded reading (demo)').first()], 1.7)],
    [shareOf('notice', 'Every figure'), () => focus([app.getByTestId('summary'), sources], 1.5)],
  ], 200);

  // -- line 2: China's List 3 on goods printed as from Vietnam --
  const line1 = app.getByRole('link', { name: /^Line 1 · .*origin: Vietnam/ }).first();
  const line2 = app.getByRole('link', { name: /^Line 2/ }).first();
  const means = panel.getByText(/Section 301 List 3 \(heading 9903\.88\.03\) applies only to products of China/).first();
  const checked = panel.getByTestId('checked');
  await expectText(panel.locator('h2').first(), 'Line 2');
  await expectText(panel, 'applies only to products of China, and the goods this line covers are printed as from Vietnam');
  await expectText(checked, 'Checked against Section 301 List 3 (9903.88.03');
  await narrate('line', [
    [0.0, async () => {
      await focus(null);
      await scrollTo(line2, 'center');
      await focus([line1, line2], 1.8);
    }],
    [shareOf('line', 'List three applies'), () => focus([means, checked], 1.9)],
    [shareOf('line', 'so nothing is due'), () => focus([line2, means], 1.6)],
  ], 300);

  // -- Exorcise: the reply asks for the basis of any origin finding, and ends with a sign-off --
  const exorcise = app.getByRole('link', { name: 'Exorcise this notice' }).first();
  const blocks = app.getByTestId('draft-block');
  const basis = blocks.filter({ hasText: /we ask for the basis of that finding\. We enclose evidence of their Vietnam origin/ });
  const signoff = blocks.filter({ hasText: /^Sincerely,$/ });
  const enclosures = blocks.filter({ hasText: /^Enclosures: .*certificate of origin/ });
  await Promise.all([focus(null), scrollTop()]);
  await clickOn(exorcise);
  await navCut(async () => {
    await h1('Exorcise the notice').waitFor(WAIT);
    await syncUrl();
    await page.mouse.move(4, 4);
    await basis.waitFor(WAIT);
    await signoff.waitFor(WAIT);
    await enclosures.waitFor(WAIT);
    await basis.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  });
  await narrate('exorcise', [
    [0.0, () => focus(basis, 1.6)],
    [shareOf('exorcise', 'It asks CBP'), () => focus(basis, 2)],
    [shareOf('exorcise', 'lists the origin'), async () => {
      await focus(null);
      await scrollTo(signoff, 'center');
      await focus([signoff, enclosures], 1.7);
    }],
  ], 800);

  // -- Approve: the wax seal, the room turns light; then the PDF --
  const approveBox = app.getByRole('checkbox', { name: 'I approve this exact draft' }).first();
  const ritual = app.getByTestId('ritual');
  await narrate('approve', [
    [0.0, async () => {
      await Promise.all([focus(null), scrollTop()]);
      await focus(app.getByRole('region', { name: 'Approve' }).or(app.locator('section[aria-label=Approve]')).first(), 1.6);
    }],
    [shareOf('approve', 'I tick it'), async () => {
      await clickOn(approveBox);
      await page.mouse.move(4, 4);
      await focus(null);
    }],
    [shareOf('approve', 'A wax seal'), async () => {
      await ritual.getByTestId('seal').first().waitFor(WAIT);
      await focus(ritual, 1.5);
    }],
    [shareOf('approve', 'and the room'), async () => {
      await app.locator('[data-ritual=settled]').waitFor(WAIT);
      await focus(null);
    }],
  ], 300);
  await expectText(app.getByTestId('draft-state'), 'Approved');
  const exportPill = app.getByRole('button', { name: 'Export PDF' });
  const download = page.waitForEvent('download', WAIT);
  await narrate('export', [[0.0, () => clickOn(exportPill)]], 200);
  // the server prints the PDF with Chromium: the wait for it, with no voice, is cut
  await waitCut(async () => {
    const file = await download;
    if (!/^notice-reply-[0-9a-f]{8}\.pdf$/.test(file.suggestedFilename())) throw new Error(`the export is ${file.suggestedFilename()}, not a notice-reply PDF`);
    await expectText(app.locator('body'), 'Approved and exported');
  }, 600);
  await page.mouse.move(4, 4);
  await focus(app.getByText('Approved and exported').first().locator('..'), 1.8);
  await sleep(1200);

  // -- one more example: the wrong rate, opened from the inbox --
  const wrongRate = app.getByRole('button', { name: 'the wrong rate' });
  await navCut(async () => {
    await focus(null);
    await openApp('');
    await wrongRate.waitFor(WAIT);
  }, 700);
  await clickOn(wrongRate);
  const rateChecked = panel.getByTestId('checked');
  const rateLine = app.getByRole('link', { name: /^Line 2/ }).first();
  await navCut(async () => {
    await h1(/CBP Form 29/).waitFor(WAIT);
    await app.locator('[data-state=disagrees]').first().waitFor(WAIT);
    await syncUrl();
    await page.mouse.move(4, 4);
    await expectText(rateChecked, 'The notice applies 20%, but HTS 4202.32.10.00 has a general rate of 12.1¢/kg + 4.6%');
    await expectText(app.getByTestId('difference'), '$8,386.84');
    await rateLine.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  });
  await narrate('second', [
    [0.0, () => focus(rateLine, 1.8)],
    [shareOf('second', 'but the tariff'), () => focus([rateLine, rateChecked], 1.7)],
  ], 400);

  // -- how it works; what it checks and what it does not; Kiro --
  await show(HOW);
  const blank = sleep(800).then(() => page.locator('#app').evaluate((f: HTMLIFrameElement) => { f.src = 'about:blank'; }));
  await narrate('how', [], 400);
  await blank;
  await show(CHECKS);
  await narrate('checks', [], 400);
  await show(KIRO);
  const kiroStep = (n: number, secs = 0) => page.frameLocator('#slide').locator('body').evaluate((_, [n, secs]) => (window as unknown as { step: (n: number, s: number) => void }).step(n!, secs!), [n, secs]);
  const runAt = shareOf('kiro', 'Kiro built the');
  const hooksAt = shareOf('kiro', 'Hooks log');
  await narrate('kiro', [
    [shareOf('kiro', 'Two walled'), () => kiroStep(2)],
    [shareOf('kiro', 'In run seven'), () => kiroStep(3)],
    [runAt, () => kiroStep(4, (N.kiro.ms * (hooksAt - runAt)) / 1000 - 0.4)],
    [hooksAt, () => kiroStep(5)],
    [shareOf('kiro', 'and tariff M C P'), () => kiroStep(6)],
    [shareOf('kiro', 'By git blame'), () => kiroStep(7)],
  ], 700);
  await show(OUTRO);
  await narrate('outro');
  await sleep(1200);

  if (errors.length) console.log(`the page logged errors while filming (check the shot):\n${errors.join('\n')}`);
  endMs = now();
  frames = await stopRec();
  console.log(`${frames.length} frames`);
} finally {
  await browser?.close().catch(() => undefined);
}

// ---- 6. what filming leaves for the edit (out/stems): the whole take, the cut spans, every line and where it starts ----
// the cut spans on whole frames, so the picture Concat cuts and the voice laid here agree to the frame
const cutSecs = cuts.map((c) => ({ from: Math.round((c.from / 1000) * 30) / 30, to: Math.round((c.to / 1000) * 30) / 30 }));
const cutBefore = (sec: number) => cutSecs.filter((c) => c.to <= sec).reduce((s, c) => s + (c.to - c.from), 0);
for (const c of clips) if (cutSecs.some((k) => c.at / 1000 > k.from && c.at / 1000 < k.to)) throw new Error('a voice line starts inside a cut');
rmSync(STEMS, { recursive: true, force: true });
mkdirSync(join(STEMS, 'voice'), { recursive: true });
const list = join(TMP, 'frames.txt');
const taken = writeConcat(frames, { t0, endMs, fps: 30, file: list });
const pic = sh(['ffmpeg', '-y', '-v', 'error', '-f', 'concat', '-safe', '0', '-i', list, '-vf', 'fps=30,scale=1920:1080:out_range=tv,format=yuv420p',
  '-t', taken.toFixed(3), '-an', '-c:v', 'libx264', '-crf', '16', '-preset', 'medium', '-g', '30', join(STEMS, 'capture.mp4')], true);
if (pic.exitCode) throw new Error('ffmpeg could not encode the capture');
const keys = Object.keys(LINES) as Key[];
const lines = clips.map((c, i) => {
  const line = keys.find((k) => N[k].file === c.file) ?? `line${i}`;
  const file = join('voice', `${String(i + 1).padStart(2, '0')}-${line}.wav`);
  copyFileSync(c.file, join(STEMS, file));
  return { line, file, at: Math.round((c.at / 1000 - cutBefore(c.at / 1000)) * 1000) / 1000 };
});
const seconds = taken - cutBefore(Infinity);
const lay = lines.map((l, i) => `[${i}:a]adelay=${Math.round(l.at * 1000)}|${Math.round(l.at * 1000)},aformat=channel_layouts=stereo[a${i}]`).join(';')
  + `;${lines.map((_, i) => `[a${i}]`).join('')}amix=inputs=${lines.length}:normalize=0[v]`;
const vo = sh(['ffmpeg', '-y', '-v', 'error', ...lines.flatMap((l) => ['-i', join(STEMS, l.file)]), '-filter_complex', lay, '-map', '[v]',
  '-t', seconds.toFixed(3), '-ar', '48000', '-c:a', 'pcm_f32le', join(STEMS, 'voice.wav')], true);
if (vo.exitCode) throw new Error('ffmpeg could not lay the voice track');
writeFileSync(join(STEMS, 'edit.json'), `${JSON.stringify({ seconds, cuts: cutSecs, lines } satisfies Edit, null, 2)}\n`);
console.log(`take ${taken.toFixed(1)} s; ${cutSecs.length} network wait(s) to cut, ${cutBefore(Infinity).toFixed(1)} s; the edit is ${seconds.toFixed(1)} s`);
await finish();
