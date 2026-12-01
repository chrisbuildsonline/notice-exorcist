import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, type Mock, vi } from 'vitest';
import { type Ritual, type RitualLine, STAGGER_MS, timeline } from './ritual';
import {
  type AudioLike,
  type Cue,
  createSoundEngine,
  GAIN_CEILING,
  noiseBuffer,
  RUSTLE,
  ritualCues,
  rustle,
  SEAL_DELAY_MS,
  STAMP_LAND_MS,
  scheduleCues,
  seanceWatcher,
  startWind,
  THUD,
  thud,
  WIND,
} from './sound';

// F28 (ritual-sound-polish) tasks 1 to 3: the three sounds, the ritual cues and the engine. No case plays sound: every
// context is a fake that records the graph (nodes, connections, every AudioParam call and when).

type Method = 'setValueAtTime' | 'linearRampToValueAtTime' | 'exponentialRampToValueAtTime' | 'setTargetAtTime' | 'cancelScheduledValues' | 'cancelAndHoldAtTime';
type Call = { method: Method; value?: number; time: number };

class FakeParam {
  readonly isParam = true;
  readonly calls: Call[] = [];
  readonly assigned: number[] = [];
  private v: number;
  constructor(
    readonly owner: FakeNode,
    readonly name: string,
    initial: number,
  ) {
    this.v = initial;
  }
  get value() {
    return this.v;
  }
  set value(x: number) {
    this.assigned.push(x);
    this.v = x;
  }
  setValueAtTime(value: number, time: number) {
    this.calls.push({ method: 'setValueAtTime', value, time });
    this.v = value;
    return this;
  }
  linearRampToValueAtTime(value: number, time: number) {
    this.calls.push({ method: 'linearRampToValueAtTime', value, time });
    return this;
  }
  exponentialRampToValueAtTime(value: number, time: number) {
    this.calls.push({ method: 'exponentialRampToValueAtTime', value, time });
    return this;
  }
  setTargetAtTime(value: number, time: number) {
    this.calls.push({ method: 'setTargetAtTime', value, time });
    return this;
  }
  cancelScheduledValues(time: number) {
    this.calls.push({ method: 'cancelScheduledValues', time });
    return this;
  }
  cancelAndHoldAtTime(time: number) {
    this.calls.push({ method: 'cancelAndHoldAtTime', time });
    return this;
  }
  /** Every value ever put on this param: assigned, set or ramped to. */
  values(): number[] {
    return [...this.assigned, ...this.calls.flatMap((c) => (c.value === undefined ? [] : [c.value]))];
  }
}

type Kind = 'gain' | 'biquad' | 'oscillator' | 'bufferSource' | 'destination' | 'out';
type FakeBuffer = { numberOfChannels: number; length: number; sampleRate: number; duration: number; getChannelData(c: number): Float32Array; copyToChannel(src: Float32Array, c: number): void };

class FakeNode {
  readonly connections: (FakeNode | FakeParam)[] = [];
  readonly starts: number[] = [];
  readonly stops: number[] = [];
  type = '';
  loop = false;
  buffer: FakeBuffer | null = null;
  gain!: FakeParam;
  frequency!: FakeParam;
  Q!: FakeParam;
  detune!: FakeParam;
  playbackRate!: FakeParam;
  onended: unknown = null;
  constructor(
    readonly kind: Kind,
    private readonly ctx: FakeCtx | null,
  ) {}
  connect(target: FakeNode | FakeParam) {
    this.connections.push(target);
    return target;
  }
  disconnect() {}
  start(when?: number) {
    this.starts.push(when ?? this.ctx?.currentTime ?? 0);
  }
  stop(when?: number) {
    this.stops.push(when ?? this.ctx?.currentTime ?? 0);
  }
}

class FakeCtx {
  currentTime = 0;
  readonly sampleRate = 8000;
  state: 'running' | 'suspended' | 'closed' = 'running';
  readonly nodes: FakeNode[] = [];
  readonly buffers: FakeBuffer[] = [];
  readonly destination = new FakeNode('destination', this);
  readonly resume = vi.fn(async () => {
    this.state = 'running';
  });
  readonly close = vi.fn(async () => {
    this.state = 'closed';
  });
  private add(n: FakeNode) {
    this.nodes.push(n);
    return n;
  }
  createGain() {
    const n = new FakeNode('gain', this);
    n.gain = new FakeParam(n, 'gain', 1);
    return this.add(n);
  }
  createBiquadFilter() {
    const n = new FakeNode('biquad', this);
    n.type = 'lowpass';
    n.frequency = new FakeParam(n, 'frequency', 350);
    n.Q = new FakeParam(n, 'Q', 1);
    n.gain = new FakeParam(n, 'gain', 0);
    n.detune = new FakeParam(n, 'detune', 0);
    return this.add(n);
  }
  createOscillator() {
    const n = new FakeNode('oscillator', this);
    n.type = 'sine';
    n.frequency = new FakeParam(n, 'frequency', 440);
    n.detune = new FakeParam(n, 'detune', 0);
    return this.add(n);
  }
  createBufferSource() {
    const n = new FakeNode('bufferSource', this);
    n.playbackRate = new FakeParam(n, 'playbackRate', 1);
    n.detune = new FakeParam(n, 'detune', 0);
    return this.add(n);
  }
  createBuffer(channels: number, length: number, sampleRate: number): FakeBuffer {
    const data = Array.from({ length: channels }, () => new Float32Array(length));
    const b: FakeBuffer = {
      numberOfChannels: channels,
      length,
      sampleRate,
      duration: length / sampleRate,
      getChannelData: (c) => data[c]!,
      copyToChannel: (src, c) => data[c]!.set(src),
    };
    this.buffers.push(b);
    return b;
  }
  of(kind: Kind) {
    return this.nodes.filter((n) => n.kind === kind);
  }
}

const audio = (c: FakeCtx) => c as unknown as AudioLike;
const outNode = () => new FakeNode('out', null);
const asNode = (n: FakeNode) => n as unknown as AudioNode;

const isParam = (t: FakeNode | FakeParam): t is FakeParam => t instanceof FakeParam;
/** A gain whose output goes to an audio node (not an AudioParam): it sets how loud something is. */
const soundGains = (c: FakeCtx) => c.of('gain').filter((g) => g.connections.some((t) => !isParam(t)));
/** The value a param starts at: its first setValueAtTime, else what was assigned, else its default. */
const initial = (p: FakeParam) => p.calls.find((c) => c.method === 'setValueAtTime')?.value ?? p.value;
const near = (a: number, b: number) => Math.abs(a - b) < 1e-9;
const has = (p: FakeParam, method: Method, value: number | undefined, time: number) =>
  p.calls.some((c) => c.method === method && near(c.time, time) && (value === undefined || (c.value !== undefined && near(c.value, value))));
const indexOf = (p: FakeParam, method: Method, time: number) => p.calls.findIndex((c) => c.method === method && near(c.time, time));
const next = (n: FakeNode) => {
  expect(n.connections, `${n.kind} connects to one thing`).toHaveLength(1);
  return n.connections[0] as FakeNode;
};

describe('startWind (R2.2 to R2.5)', () => {
  function wind() {
    const ctx = new FakeCtx();
    const out = outNode();
    ctx.currentTime = 10;
    const w = startWind(audio(ctx), asNode(out));
    const [source] = ctx.of('bufferSource');
    const [filter] = ctx.of('biquad');
    const [osc] = ctx.of('oscillator');
    const sound = ctx.of('gain').find((g) => g.connections.includes(out))!;
    const depth = ctx.of('gain').find((g) => g.connections.some((t) => t === filter?.frequency))!;
    return { ctx, out, w, source: source!, filter: filter!, osc: osc!, sound, depth };
  }

  it('is a looping 2 s mono noise source, through a 450 Hz lowpass at Q 0.7, through one sound gain, into out', () => {
    const { ctx, source, filter, sound, out } = wind();
    expect(ctx.of('bufferSource')).toHaveLength(1);
    expect(ctx.of('biquad')).toHaveLength(1);
    expect(source.loop).toBe(true);
    expect(source.buffer).not.toBeNull();
    expect(source.buffer!.numberOfChannels).toBe(1);
    expect(source.buffer!.duration).toBeCloseTo(2, 6);
    expect(filter.type).toBe('lowpass');
    expect(initial(filter.frequency)).toBeCloseTo(450, 6);
    expect(initial(filter.Q)).toBeCloseTo(0.7, 6);
    expect(next(source)).toBe(filter);
    expect(sound).toBeDefined();
    expect(next(filter)).toBe(sound);
    expect(sound.connections).toEqual([out]);
    expect(soundGains(ctx)).toEqual([sound]);
  });

  it('swells with a 0.08 Hz sine through a modulation gain of 150 into the filter frequency, so the cutoff moves 300 to 600 Hz', () => {
    const { ctx, osc, depth, filter } = wind();
    expect(ctx.of('oscillator')).toHaveLength(1);
    expect(osc.type).toBe('sine');
    expect(initial(osc.frequency)).toBeCloseTo(0.08, 9);
    expect(depth).toBeDefined();
    expect(next(osc)).toBe(depth);
    expect(initial(depth.gain)).toBeCloseTo(150, 6);
    expect(depth.connections).toEqual([filter.frequency]);
    expect(initial(filter.frequency) - initial(depth.gain)).toBeCloseTo(300, 6);
    expect(initial(filter.frequency) + initial(depth.gain)).toBeCloseTo(600, 6);
  });

  it('starts at 0 and ramps linearly to 0.04 over 1.5 s, never above 0.05', () => {
    const { sound, source, osc } = wind();
    expect(has(sound.gain, 'setValueAtTime', 0, 10)).toBe(true);
    expect(has(sound.gain, 'linearRampToValueAtTime', 0.04, 11.5)).toBe(true);
    expect(indexOf(sound.gain, 'setValueAtTime', 10)).toBeLessThan(indexOf(sound.gain, 'linearRampToValueAtTime', 11.5));
    expect(Math.max(...sound.gain.values())).toBeLessThanOrEqual(0.05);
    expect(WIND).toMatchObject({ gain: 0.04, ceiling: 0.05, inS: 1.5, outS: 0.8 });
    // it plays from the start time until stop()
    expect(source.starts).toHaveLength(1);
    expect(osc.starts).toHaveLength(1);
    expect(source.stops).toEqual([]);
    expect(osc.stops).toEqual([]);
  });

  it('stop() cancels, holds the current value, ramps to 0 over 0.8 s and stops both sources at the end of the ramp', () => {
    const { ctx, w, sound, source, osc } = wind();
    ctx.currentTime = 20;
    w.stop();
    const cancel = indexOf(sound.gain, 'cancelScheduledValues', 20);
    const hold = indexOf(sound.gain, 'setValueAtTime', 20);
    const ramp = sound.gain.calls.findIndex((c) => c.method === 'linearRampToValueAtTime' && c.value === 0 && near(c.time, 20.8));
    expect(cancel).toBeGreaterThanOrEqual(0);
    expect(hold).toBeGreaterThan(cancel);
    expect(ramp).toBeGreaterThan(hold);
    expect(source.stops).toHaveLength(1);
    expect(source.stops[0]).toBeCloseTo(20.8, 9);
    expect(osc.stops).toHaveLength(1);
    expect(osc.stops[0]).toBeCloseTo(20.8, 9);
    expect(Math.max(...sound.gain.values())).toBeLessThanOrEqual(0.05);
  });
});

describe('thud (R3.1)', () => {
  it('a sine from 110 Hz falling to 45 Hz, a 10 ms attack to 0.25 and an exponential decay, from 5 to 5.4', () => {
    const ctx = new FakeCtx();
    const out = outNode();
    ctx.currentTime = 1;
    thud(audio(ctx), asNode(out), 5);
    expect(ctx.of('oscillator')).toHaveLength(1);
    expect(ctx.of('bufferSource')).toHaveLength(0);
    const [osc] = ctx.of('oscillator');
    expect(osc!.type).toBe('sine');
    expect(has(osc!.frequency, 'setValueAtTime', 110, 5)).toBe(true);
    expect(has(osc!.frequency, 'exponentialRampToValueAtTime', 45, 5.2)).toBe(true);
    const gain = next(osc!);
    expect(gain.kind).toBe('gain');
    expect(gain.connections).toEqual([out]);
    expect(has(gain.gain, 'setValueAtTime', 0.0001, 5)).toBe(true);
    expect(has(gain.gain, 'linearRampToValueAtTime', 0.25, 5.01)).toBe(true);
    expect(has(gain.gain, 'exponentialRampToValueAtTime', 0.0001, 5.35)).toBe(true);
    expect(osc!.starts).toHaveLength(1);
    expect(osc!.starts[0]).toBeCloseTo(5, 9);
    expect(osc!.stops).toHaveLength(1);
    expect(osc!.stops[0]).toBeCloseTo(5.4, 9);
    expect(Math.max(...gain.gain.values())).toBeLessThanOrEqual(0.3);
    expect(THUD).toMatchObject({ peak: 0.25, ceiling: 0.3, fromHz: 110, toHz: 45 });
  });
});

describe('rustle (R3.2)', () => {
  it('0.5 s of noise, band-passed at 2800 Hz with Q 0.9, rising to 0.06, falling to 0.025 and to 0, from 5 to 5.5', () => {
    const ctx = new FakeCtx();
    const out = outNode();
    ctx.currentTime = 1;
    rustle(audio(ctx), asNode(out), 5);
    expect(ctx.of('bufferSource')).toHaveLength(1);
    expect(ctx.of('oscillator')).toHaveLength(0);
    const [source] = ctx.of('bufferSource');
    expect(source!.loop).toBe(false);
    expect(source!.buffer!.duration).toBeCloseTo(0.5, 6);
    const filter = next(source!);
    expect(filter.kind).toBe('biquad');
    expect(filter.type).toBe('bandpass');
    expect(initial(filter.frequency)).toBeCloseTo(2800, 6);
    expect(initial(filter.Q)).toBeCloseTo(0.9, 6);
    const gain = next(filter);
    expect(gain.kind).toBe('gain');
    expect(gain.connections).toEqual([out]);
    expect(has(gain.gain, 'setValueAtTime', 0, 5)).toBe(true);
    expect(has(gain.gain, 'linearRampToValueAtTime', 0.06, 5.03)).toBe(true);
    expect(has(gain.gain, 'linearRampToValueAtTime', 0.025, 5.18)).toBe(true);
    expect(has(gain.gain, 'linearRampToValueAtTime', 0, 5.45)).toBe(true);
    expect(source!.starts).toHaveLength(1);
    expect(source!.starts[0]).toBeCloseTo(5, 9);
    expect(source!.stops).toHaveLength(1);
    expect(source!.stops[0]).toBeCloseTo(5.5, 9);
    expect(Math.max(...gain.gain.values())).toBeLessThanOrEqual(0.08);
    expect(RUSTLE).toMatchObject({ peak: 0.06, ceiling: 0.08, bandHz: 2800, q: 0.9, lengthS: 0.5 });
  });
});

describe('ceilings and noise (R3.3, R3.4)', () => {
  it('every value set on a sound gain is at most 0.3, across the wind, its stop, the thud and the rustle', () => {
    const ctx = new FakeCtx();
    const out = outNode();
    ctx.currentTime = 2;
    const w = startWind(audio(ctx), asNode(out));
    thud(audio(ctx), asNode(out), 3);
    rustle(audio(ctx), asNode(out), 4);
    ctx.currentTime = 6;
    w.stop();
    expect(GAIN_CEILING).toBe(0.3);
    const gains = soundGains(ctx);
    expect(gains).toHaveLength(3);
    for (const g of gains) for (const v of g.gain.values()) expect(v).toBeLessThanOrEqual(GAIN_CEILING);
    // the wind's swell depth feeds a param, so it is not held to the ceiling
    expect(ctx.of('gain').filter((g) => !soundGains(ctx).includes(g)).map((g) => initial(g.gain))).toEqual([150]);
  });

  it('noiseBuffer is mono, of the asked length, within [-1, 1], and the same for the same seed', () => {
    const ctx = new FakeCtx();
    const a = noiseBuffer(audio(ctx), 0.5, 7) as unknown as FakeBuffer;
    const b = noiseBuffer(audio(ctx), 0.5, 7) as unknown as FakeBuffer;
    expect(a.numberOfChannels).toBe(1);
    expect(a.length).toBe(0.5 * ctx.sampleRate);
    const sa = Array.from(a.getChannelData(0));
    const sb = Array.from(b.getChannelData(0));
    expect(sa).toEqual(sb);
    for (const s of sa) {
      expect(s).toBeGreaterThanOrEqual(-1);
      expect(s).toBeLessThanOrEqual(1);
    }
    // noise, not silence or a constant
    expect(new Set(sa).size).toBeGreaterThan(sa.length / 2);
  });
});

describe('lib/sound.ts sources (R1.9, R1.10)', () => {
  const src = () => readFileSync(new URL('./sound.ts', import.meta.url), 'utf8');

  it('uses the Web Audio API only: no file, no fetch, no Audio element, no decoding', () => {
    const code = src();
    for (const banned of [/\bfetch\s*\(/, /new\s+Audio\s*\(/, /decodeAudioData/, /\.(mp3|wav|ogg)\b/i, /XMLHttpRequest/]) expect(code, String(banned)).not.toMatch(banned);
  });

  it('has no requestAnimationFrame and no .animate( call', () => {
    expect(src()).not.toMatch(/requestAnimationFrame|\.animate\(/);
  });

  it('imports nothing but ./ritual', () => {
    const code = src();
    const specifiers = [
      ...[...code.matchAll(/\b(?:import|export)\s+(?:type\s+)?[^'";]*?\bfrom\s*['"]([^'"]+)['"]/g)].map((m) => m[1]),
      ...[...code.matchAll(/\bimport\s*['"]([^'"]+)['"]/g)].map((m) => m[1]),
      ...[...code.matchAll(/\bimport\s*\(\s*['"]([^'"]+)['"]/g)].map((m) => m[1]),
    ];
    expect(code).not.toMatch(/\brequire\s*\(/);
    for (const s of specifiers) expect(s).toBe('./ritual');
  });
});

const line = (index: number, seal: boolean, figures = false): RitualLine => {
  const fig = figures ? { value: '442.98', prov: 'computed' as const, source: 'duty-engine' } : null;
  return {
    label: `Line ${index + 1}`,
    state: seal ? 'disagrees' : 'verified',
    stated: fig,
    computed: fig,
    difference: fig,
    direction: null,
    seal,
    check: !seal,
    index,
  };
};
const ritual = (n: number, sealedAt: number[], figures = false): Pick<Ritual, 'lines' | 'count' | 'sealed'> => ({
  lines: Array.from({ length: n }, (_, i) => line(i, sealedAt.includes(i), figures)),
  count: n,
  sealed: sealedAt.length,
});

describe('ritualCues (R4.1 to R4.5, R1.11)', () => {
  it('3 lines, line 1 sealed, with motion: a thud when the seal lands and a rustle when the ghost lets go', () => {
    expect(ritualCues(ritual(3, [0]), false)).toEqual([
      { kind: 'thud', atMs: 608 },
      { kind: 'rustle', atMs: 1920 },
    ]);
    expect(timeline(3, 1).leaving).toBe(1920);
  });

  it('4 lines, lines 2 and 4 sealed: a thud per seal at index × stagger + 608, then the rustle at leaving, sorted', () => {
    const cues = ritualCues(ritual(4, [1, 3]), false);
    expect(cues).toEqual([
      { kind: 'thud', atMs: 868 },
      { kind: 'thud', atMs: 1388 },
      { kind: 'rustle', atMs: timeline(4, 2).leaving },
    ]);
    for (const [i, c] of [1, 3].entries()) expect(cues[i]!.atMs).toBe(c * STAGGER_MS + SEAL_DELAY_MS + STAMP_LAND_MS);
    expect(cues.map((c) => c.atMs)).toEqual([...cues.map((c) => c.atMs)].sort((a, b) => a - b));
  });

  it('with reduced motion: one thud at 0 when any line is sealed, and no rustle', () => {
    expect(ritualCues(ritual(3, [0]), true)).toEqual([{ kind: 'thud', atMs: 0 }]);
    expect(ritualCues(ritual(5, [0, 2, 4]), true)).toEqual([{ kind: 'thud', atMs: 0 }]);
  });

  it('with no sealed line: no cue, with or without reduced motion', () => {
    expect(ritualCues(ritual(3, []), false)).toEqual([]);
    expect(ritualCues(ritual(3, []), true)).toEqual([]);
    expect(ritualCues(ritual(0, []), false)).toEqual([]);
  });

  it('reads no figure: the same ritual with or without money on its lines gives the same cues, and cues carry only kind and time', () => {
    const plain = ritualCues(ritual(4, [1, 3]), false);
    expect(ritualCues(ritual(4, [1, 3], true), false)).toEqual(plain);
    for (const c of plain) expect(Object.keys(c).sort()).toEqual(['atMs', 'kind']);
  });
});

describe('the cue constants match globals.css (R4.2)', () => {
  const css = readFileSync(new URL('../app/globals.css', import.meta.url), 'utf8');

  it('SEAL_DELAY_MS is the + 300ms delay of the playing .ritual-seal, and its animation is the 560ms ritual-stamp', () => {
    const m = /\.ritual\[data-ritual=playing\] \.ritual-seal\s*\{\s*animation:\s*ritual-stamp (\d+)ms [^;]*?\+ (\d+)ms\)/.exec(css);
    expect(m, 'no playing .ritual-seal animation in globals.css').not.toBeNull();
    expect(Number(m![1])).toBe(560);
    expect(Number(m![2])).toBe(SEAL_DELAY_MS);
    expect(SEAL_DELAY_MS).toBe(300);
  });

  it('STAMP_LAND_MS is the first ritual-stamp keyframe at scale(.92), 55% of 560ms', () => {
    const body = /@keyframes ritual-stamp\s*\{([\s\S]*?)\}\s*\}/.exec(css)?.[1] ?? '';
    const frames = [...body.matchAll(/(\d+)%\s*\{([^}]*)/g)].map((m) => ({ pct: Number(m[1]), decl: m[2]! }));
    const land = frames.find((f) => /scale\(\.92\)/.test(f.decl));
    expect(land?.pct).toBe(55);
    expect(STAMP_LAND_MS).toBe(Math.round((560 * land!.pct) / 100));
    expect(STAMP_LAND_MS).toBe(308);
  });
});

describe('scheduleCues (R4.6)', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('plays each cue once, at its time, in order', () => {
    vi.useFakeTimers();
    const play = vi.fn();
    scheduleCues(
      [
        { kind: 'thud', atMs: 608 },
        { kind: 'rustle', atMs: 1920 },
      ],
      play,
    );
    vi.advanceTimersByTime(607);
    expect(play).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(play.mock.calls).toEqual([['thud']]);
    vi.advanceTimersByTime(1920 - 608 - 1);
    expect(play.mock.calls).toEqual([['thud']]);
    vi.advanceTimersByTime(1);
    expect(play.mock.calls).toEqual([['thud'], ['rustle']]);
    vi.advanceTimersByTime(10_000);
    expect(play).toHaveBeenCalledTimes(2);
  });

  it('its cancel, called after the first cue, clears every timer not yet run', () => {
    vi.useFakeTimers();
    const play = vi.fn();
    const cues: Cue[] = [
      { kind: 'thud', atMs: 100 },
      { kind: 'thud', atMs: 360 },
      { kind: 'rustle', atMs: 1200 },
    ];
    const cancel = scheduleCues(cues, play);
    vi.advanceTimersByTime(100);
    expect(play.mock.calls).toEqual([['thud']]);
    cancel();
    expect(vi.getTimerCount()).toBe(0);
    vi.advanceTimersByTime(10_000);
    expect(play).toHaveBeenCalledTimes(1);
  });

  it('no cue starts no timer, and its cancel is safe to call', () => {
    vi.useFakeTimers();
    const cancel = scheduleCues([], vi.fn());
    expect(vi.getTimerCount()).toBe(0);
    expect(() => cancel()).not.toThrow();
  });
});

/** A fake `later`: timers run only when the test moves the clock. */
function fakeClock() {
  let now = 0;
  let queue: { at: number; fn: () => void }[] = [];
  return {
    later: (fn: () => void, ms: number) => {
      queue.push({ at: now + ms, fn });
      return queue.length;
    },
    advance(ms: number) {
      const until = now + ms;
      for (;;) {
        const due = queue.filter((t) => t.at <= until).sort((a, b) => a.at - b.at)[0];
        if (!due) break;
        queue = queue.filter((t) => t !== due);
        now = due.at;
        due.fn();
      }
      now = until;
    },
  };
}

function rig(opts: { make?: 'fake' | 'null' } = {}) {
  const made: FakeCtx[] = [];
  let report: ((seance: boolean) => void) | null = null;
  const unwatch = vi.fn();
  const watch = vi.fn((onChange: (seance: boolean) => void) => {
    report = onChange;
    return unwatch;
  });
  const clock = fakeClock();
  const make = vi.fn(() => {
    if (opts.make === 'null') return null;
    const c = new FakeCtx();
    made.push(c);
    return audio(c);
  });
  const engine = createSoundEngine({ make, watch, later: clock.later });
  return { engine, made, make, watch, unwatch, clock, seance: (s: boolean) => report?.(s) };
}

const busOf = (c: FakeCtx) => c.of('gain').find((g) => g.connections.includes(c.destination));
const winds = (c: FakeCtx) => c.of('bufferSource').filter((s) => s.loop);
const playingWinds = (c: FakeCtx) => winds(c).filter((s) => s.starts.length > 0 && s.stops.length === 0);
/** The wind's sound gain: source -> filter -> gain. */
const windGain = (source: FakeNode) => next(next(source));

describe('createSoundEngine (R1.1 to R1.8, R2.1, R2.6 to R2.8)', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('a new engine is off and has made no context', () => {
    const { engine, make, watch } = rig();
    expect(engine.isOn()).toBe(false);
    expect(make).not.toHaveBeenCalled();
    expect(watch).not.toHaveBeenCalled();
  });

  it('cue() and setReduced() while off make no context and no node', () => {
    const { engine, make } = rig();
    engine.cue('thud');
    engine.cue('rustle');
    engine.setReduced(true);
    engine.setReduced(false);
    expect(make).not.toHaveBeenCalled();
  });

  it('enable() makes one context, resumes it, connects a bus at gain 1 to destination and starts watching', () => {
    const { engine, made, watch } = rig();
    engine.enable();
    expect(engine.isOn()).toBe(true);
    expect(made).toHaveLength(1);
    const ctx = made[0]!;
    expect(ctx.resume).toHaveBeenCalledTimes(1);
    const bus = busOf(ctx);
    expect(bus).toBeDefined();
    expect(bus!.gain.value).toBe(1);
    expect(bus!.gain.values().every((v) => v === 1)).toBe(true);
    expect(watch).toHaveBeenCalledTimes(1);
  });

  it('a second enable() changes nothing and makes no second context', () => {
    const { engine, made, watch } = rig();
    engine.enable();
    const nodes = made[0]!.nodes.length;
    engine.enable();
    expect(made).toHaveLength(1);
    expect(made[0]!.resume).toHaveBeenCalledTimes(1);
    expect(made[0]!.nodes).toHaveLength(nodes);
    expect(watch).toHaveBeenCalledTimes(1);
  });

  it('the wind follows the séance: it starts, stops with a 0.8 s fade, and one new wind starts when it comes back', () => {
    const { engine, made, seance } = rig();
    engine.enable();
    const ctx = made[0]!;
    expect(winds(ctx)).toHaveLength(0);

    ctx.currentTime = 1;
    seance(true);
    expect(playingWinds(ctx)).toHaveLength(1);
    const first = playingWinds(ctx)[0]!;
    expect(windGain(first).connections).toEqual([busOf(ctx)]);
    // reported again while playing: still one wind
    seance(true);
    expect(winds(ctx)).toHaveLength(1);

    ctx.currentTime = 4;
    seance(false);
    expect(playingWinds(ctx)).toHaveLength(0);
    expect(has(windGain(first).gain, 'linearRampToValueAtTime', 0, 4.8)).toBe(true);
    expect(first.stops[0]).toBeCloseTo(4.8, 9);

    ctx.currentTime = 6;
    seance(true);
    expect(winds(ctx)).toHaveLength(2);
    expect(playingWinds(ctx)).toHaveLength(1);
    expect(playingWinds(ctx)[0]).not.toBe(first);
    expect(has(windGain(playingWinds(ctx)[0]!).gain, 'linearRampToValueAtTime', 0.04, 7.5)).toBe(true);
  });

  it('reduced motion stops a playing wind and keeps a new séance from starting one; turning it off starts it again', () => {
    const { engine, made, seance } = rig();
    engine.enable();
    const ctx = made[0]!;
    seance(true);
    expect(playingWinds(ctx)).toHaveLength(1);

    ctx.currentTime = 2;
    engine.setReduced(true);
    expect(playingWinds(ctx)).toHaveLength(0);
    expect(winds(ctx)[0]!.stops[0]).toBeCloseTo(2.8, 9);

    seance(false);
    seance(true);
    expect(winds(ctx)).toHaveLength(1);

    engine.setReduced(false);
    expect(playingWinds(ctx)).toHaveLength(1);
    expect(winds(ctx)).toHaveLength(2);
  });

  it('reduced motion set before enable(): the séance starts no wind', () => {
    const { engine, made, seance } = rig();
    engine.setReduced(true);
    engine.enable();
    seance(true);
    expect(winds(made[0]!)).toHaveLength(0);
  });

  it('cue() while on plays the sound at the current time, into the bus', () => {
    const { engine, made } = rig();
    engine.enable();
    const ctx = made[0]!;
    const bus = busOf(ctx)!;
    ctx.currentTime = 3;
    engine.cue('thud');
    const [osc] = ctx.of('oscillator');
    expect(osc!.type).toBe('sine');
    expect(osc!.starts[0]).toBeCloseTo(3, 9);
    expect(has(osc!.frequency, 'setValueAtTime', 110, 3)).toBe(true);
    expect(next(osc!).connections).toEqual([bus]);

    ctx.currentTime = 4;
    engine.cue('rustle');
    const shot = ctx.of('bufferSource').filter((s) => !s.loop);
    expect(shot).toHaveLength(1);
    expect(shot[0]!.starts[0]).toBeCloseTo(4, 9);
    expect(windGain(shot[0]!).connections).toEqual([bus]);
  });

  it('disable() stops watching, fades the bus from its value to 0 over 0.8 s, starts nothing more, and closes the context after the fade', () => {
    const { engine, made, unwatch, clock, seance } = rig();
    engine.enable();
    const ctx = made[0]!;
    seance(true);
    const bus = busOf(ctx)!;
    ctx.currentTime = 30;
    engine.disable();
    expect(engine.isOn()).toBe(false);
    expect(unwatch).toHaveBeenCalledTimes(1);

    const cancel = indexOf(bus.gain, 'cancelScheduledValues', 30);
    const hold = bus.gain.calls.findIndex((c) => c.method === 'setValueAtTime' && near(c.time, 30) && c.value === 1);
    const ramp = bus.gain.calls.findIndex((c) => c.method === 'linearRampToValueAtTime' && c.value === 0 && near(c.time, 30.8));
    expect(cancel).toBeGreaterThanOrEqual(0);
    expect(hold).toBeGreaterThan(cancel);
    expect(ramp).toBeGreaterThan(hold);
    // the wind ends within the fade too
    expect(playingWinds(ctx)).toHaveLength(0);
    for (const s of winds(ctx)) expect(s.stops[0]!).toBeLessThanOrEqual(30.8 + 1e-9);

    const nodes = ctx.nodes.length;
    engine.cue('thud');
    engine.cue('rustle');
    seance(false);
    seance(true);
    engine.setReduced(false);
    expect(ctx.nodes).toHaveLength(nodes);

    clock.advance(799);
    expect(ctx.close).not.toHaveBeenCalled();
    clock.advance(101);
    expect(ctx.close).toHaveBeenCalledTimes(1);
    clock.advance(10_000);
    expect(ctx.close).toHaveBeenCalledTimes(1);
  });

  it('a second disable() changes nothing', () => {
    const { engine, made, unwatch, clock } = rig();
    engine.enable();
    engine.disable();
    engine.disable();
    clock.advance(2000);
    expect(unwatch).toHaveBeenCalledTimes(1);
    expect(made[0]!.close).toHaveBeenCalledTimes(1);
  });

  it('cues scheduled before disable() make nothing when they fire after it', () => {
    vi.useFakeTimers();
    const { engine, made } = rig();
    engine.enable();
    const ctx = made[0]!;
    scheduleCues(ritualCues(ritual(3, [0]), false), (k) => engine.cue(k));
    engine.disable();
    const nodes = ctx.nodes.length;
    vi.advanceTimersByTime(5_000);
    expect(ctx.nodes).toHaveLength(nodes);
  });

  it('enable() after disable() makes a fresh context while the old one closes', () => {
    const { engine, made, watch, clock } = rig();
    engine.enable();
    engine.disable();
    engine.enable();
    expect(made).toHaveLength(2);
    expect(made[1]).not.toBe(made[0]);
    expect(made[1]!.resume).toHaveBeenCalledTimes(1);
    expect(busOf(made[1]!)).toBeDefined();
    expect(watch).toHaveBeenCalledTimes(2);
    clock.advance(900);
    expect(made[0]!.close).toHaveBeenCalledTimes(1);
    expect(made[1]!.close).not.toHaveBeenCalled();
  });

  it('with no AudioContext (make gives null): enable() throws nothing and cue() makes nothing', () => {
    const { engine, make, seance } = rig({ make: 'null' });
    expect(() => engine.enable()).not.toThrow();
    expect(make).toHaveBeenCalledTimes(1);
    expect(() => engine.cue('thud')).not.toThrow();
    expect(() => engine.cue('rustle')).not.toThrow();
    expect(() => seance(true)).not.toThrow();
    expect(() => engine.disable()).not.toThrow();
  });
});

describe('the app instance (R1.1, R1.2)', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
    vi.resetModules();
  });

  it('importing lib/sound.ts in Node with no window throws nothing and leaves the engine off', async () => {
    vi.resetModules();
    const m = await import('./sound');
    expect(m.sound.isOn()).toBe(false);
    expect(() => m.sound.cue('thud')).not.toThrow();
    expect(() => m.sound.enable()).not.toThrow();
    expect(() => m.sound.disable()).not.toThrow();
  });

  it('with window.AudioContext: the import and a cue() while off make no context; enable() makes one', async () => {
    vi.useFakeTimers();
    let constructed = 0;
    class Counting extends FakeCtx {
      constructor() {
        super();
        constructed++;
      }
    }
    const observers: { disconnect: () => void }[] = [];
    vi.stubGlobal('window', { AudioContext: Counting });
    vi.stubGlobal('document', { documentElement: {}, querySelector: () => null });
    vi.stubGlobal(
      'MutationObserver',
      class {
        constructor(_cb: unknown) {
          observers.push(this);
        }
        observe() {}
        disconnect() {}
        takeRecords() {
          return [];
        }
      },
    );
    vi.resetModules();
    const m = await import('./sound');
    expect(constructed).toBe(0);
    m.sound.cue('thud');
    m.sound.setReduced(false);
    expect(constructed).toBe(0);
    m.sound.enable();
    expect(constructed).toBe(1);
    m.sound.disable();
    vi.advanceTimersByTime(1000);
    expect(constructed).toBe(1);
  });
});

describe('seanceWatcher (R2.1)', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('one MutationObserver on the root, reporting the séance at start and then only when it changes', () => {
    let haunted = false;
    const querySelector = vi.fn(() => (haunted ? {} : null));
    const root = { tag: 'html' };
    vi.stubGlobal('document', { documentElement: root, querySelector });
    const made: { cb: () => void; target: unknown; options: unknown; disconnect: Mock<() => void> }[] = [];
    vi.stubGlobal(
      'MutationObserver',
      class {
        rec: (typeof made)[number];
        constructor(cb: () => void) {
          this.rec = { cb, target: null, options: null, disconnect: vi.fn<() => void>() };
          made.push(this.rec);
        }
        observe(target: unknown, options: unknown) {
          this.rec.target = target;
          this.rec.options = options;
        }
        disconnect() {
          this.rec.disconnect();
        }
        takeRecords() {
          return [];
        }
      },
    );

    const onChange = vi.fn();
    const stop = seanceWatcher(onChange);
    expect(made).toHaveLength(1);
    const mo = made[0]!;
    expect(mo.target).toBe(root);
    expect(mo.options).toEqual({ childList: true, subtree: true, attributes: true, attributeFilter: ['data-exorcised'] });
    expect(querySelector).toHaveBeenCalledWith('.haunt:not([data-exorcised])');
    expect(onChange.mock.calls).toEqual([[false]]);

    mo.cb();
    expect(onChange.mock.calls).toEqual([[false]]);
    haunted = true;
    mo.cb();
    mo.cb();
    expect(onChange.mock.calls).toEqual([[false], [true]]);
    haunted = false;
    mo.cb();
    expect(onChange.mock.calls).toEqual([[false], [true], [false]]);

    stop();
    expect(mo.disconnect).toHaveBeenCalledTimes(1);
  });
});
