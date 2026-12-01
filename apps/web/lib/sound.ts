import { type Ritual, STAGGER_MS, timeline } from './ritual';

/**
 * F28, the optional ritual sound (.kiro/specs/ritual-sound-polish). Off by default. Every sound is made here with the
 * Web Audio API: no audio file and nothing from the network. The engine makes its one AudioContext only when the user
 * turns sound on, inside that gesture. Nothing here shows, computes or changes a figure: the cues read only line
 * indexes, the line count and the sealed count.
 */

/** The part of AudioContext this file uses, so a test can pass a fake that records the graph. */
export type AudioLike = Pick<
  AudioContext,
  'createGain' | 'createBiquadFilter' | 'createOscillator' | 'createBufferSource' | 'createBuffer' | 'destination' | 'currentTime' | 'sampleRate' | 'state' | 'resume' | 'close'
>;
export type CueKind = 'thud' | 'rustle';
export type Cue = { kind: CueKind; atMs: number };
export type SoundEngine = {
  enable(): void;
  disable(): void;
  isOn(): boolean;
  setReduced(reduced: boolean): void;
  cue(kind: CueKind): void;
};

export const WIND = { gain: 0.04, ceiling: 0.05, inS: 1.5, outS: 0.8, cutoffHz: 450, q: 0.7, swellHz: 0.08, swellDepthHz: 150 } as const;
export const THUD = { peak: 0.25, ceiling: 0.3, fromHz: 110, toHz: 45, attackS: 0.01, dropS: 0.2, decayS: 0.35, stopS: 0.4 } as const;
export const RUSTLE = { peak: 0.06, ceiling: 0.08, bandHz: 2800, q: 0.9, lengthS: 0.5 } as const;
/** No sound gain goes above this. The bus stays at 1 or below. */
export const GAIN_CEILING = 0.3;

/** Seconds of fade on the bus when sound is turned off, and when the context is closed after it (ms). */
const OFF_FADE_S = 0.8;
const CLOSE_AFTER_MS = 850;
/** Exponential ramps cannot reach 0, so they end here. */
const FLOOR = 0.0001;
const SEED = { wind: 0x5eed1, rustle: 0x5eed2 } as const;

/** A mono buffer of white noise from a fixed seed (an LCG), so the same call gives the same samples. Not money. */
export function noiseBuffer(ctx: AudioLike, seconds: number, seed: number): AudioBuffer {
  const length = Math.max(1, Math.round(seconds * ctx.sampleRate));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let x = seed >>> 0;
  for (let i = 0; i < length; i++) {
    x = (Math.imul(x, 1664525) + 1013904223) >>> 0;
    data[i] = x / 2147483648 - 1;
  }
  return buffer;
}

/**
 * The wind: looping noise through a low-pass whose cutoff swells slowly (a sine into the filter frequency), then one
 * sound gain into `out`. It fades in over 1.5 s; `stop()` fades it out over 0.8 s and ends both sources there.
 */
export function startWind(ctx: AudioLike, out: AudioNode): { stop(): void } {
  const t = ctx.currentTime;
  const source = ctx.createBufferSource();
  source.buffer = noiseBuffer(ctx, 2, SEED.wind);
  source.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = WIND.cutoffHz;
  filter.Q.value = WIND.q;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0, t);
  gain.gain.linearRampToValueAtTime(WIND.gain, t + WIND.inS);
  source.connect(filter);
  filter.connect(gain);
  gain.connect(out);

  // The swell moves the cutoff between 300 and 600 Hz, not the loudness.
  const swell = ctx.createOscillator();
  swell.type = 'sine';
  swell.frequency.value = WIND.swellHz;
  const depth = ctx.createGain();
  depth.gain.value = WIND.swellDepthHz;
  swell.connect(depth);
  depth.connect(filter.frequency);

  source.start(t);
  swell.start(t);
  let stopped = false;
  return {
    stop() {
      if (stopped) return;
      stopped = true;
      const now = ctx.currentTime;
      const end = now + WIND.outS;
      gain.gain.cancelScheduledValues(now);
      gain.gain.setValueAtTime(Math.min(gain.gain.value, WIND.ceiling), now);
      gain.gain.linearRampToValueAtTime(0, end);
      source.stop(end);
      swell.stop(end);
    },
  };
}

/** The seal landing: a low sine falling from 110 to 45 Hz, a 10 ms attack and a short decay. */
export function thud(ctx: AudioLike, out: AudioNode, at: number): void {
  const osc = ctx.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(THUD.fromHz, at);
  osc.frequency.exponentialRampToValueAtTime(THUD.toHz, at + THUD.dropS);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(FLOOR, at);
  gain.gain.linearRampToValueAtTime(THUD.peak, at + THUD.attackS);
  gain.gain.exponentialRampToValueAtTime(FLOOR, at + THUD.decayS);
  osc.connect(gain);
  gain.connect(out);
  osc.start(at);
  osc.stop(at + THUD.stopS);
}

/** The ghost letting go of the paper: half a second of noise, band-passed high, quieter than the thud. */
export function rustle(ctx: AudioLike, out: AudioNode, at: number): void {
  const source = ctx.createBufferSource();
  source.buffer = noiseBuffer(ctx, RUSTLE.lengthS, SEED.rustle);
  source.loop = false;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = RUSTLE.bandHz;
  filter.Q.value = RUSTLE.q;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0, at);
  gain.gain.linearRampToValueAtTime(RUSTLE.peak, at + 0.03);
  gain.gain.linearRampToValueAtTime(0.025, at + 0.18);
  gain.gain.linearRampToValueAtTime(0, at + 0.45);
  source.connect(filter);
  filter.connect(gain);
  gain.connect(out);
  source.start(at);
  source.stop(at + RUSTLE.lengthS);
}

/** The delay of the playing `.ritual-seal` in globals.css: calc(var(--i) * var(--stagger) + 300ms). */
export const SEAL_DELAY_MS = 300;
/** 55% of the 560ms `ritual-stamp`, the keyframe at which the seal reaches the paper. */
export const STAMP_LAND_MS = 308;

/**
 * The ritual's sounds, in ms after the server accepted the approval, sorted by time. With motion: a thud as each seal
 * lands and a rustle when the paper ghost lets go. With reduced motion the end state shows at once: one thud at 0.
 * No sealed line, no cue.
 */
export function ritualCues(r: Pick<Ritual, 'lines' | 'count' | 'sealed'>, reduced: boolean): Cue[] {
  const sealed = r.lines.filter((l) => l.seal);
  if (!sealed.length) return [];
  if (reduced) return [{ kind: 'thud', atMs: 0 }];
  const cues: Cue[] = sealed.map((l) => ({ kind: 'thud', atMs: l.index * STAGGER_MS + SEAL_DELAY_MS + STAMP_LAND_MS }));
  cues.push({ kind: 'rustle', atMs: timeline(r.count, r.sealed).leaving });
  return cues.sort((a, b) => a.atMs - b.atMs);
}

/** The cancels of cue lists still pending, so turning sound off can cancel them all (R1.5). */
const pendingCues = new Set<() => void>();

/** One timer per cue; the returned cancel clears every timer not yet run. */
export function scheduleCues(
  cues: Cue[],
  play: (kind: CueKind) => void,
  later: (fn: () => void, ms: number) => ReturnType<typeof setTimeout> = (fn, ms) => setTimeout(fn, ms),
  clear: (id: ReturnType<typeof setTimeout>) => void = (id) => clearTimeout(id),
): () => void {
  if (!cues.length) return () => {};
  let left = cues.length;
  const timers = cues.map((c) =>
    later(() => {
      left -= 1;
      if (left === 0) pendingCues.delete(cancel);
      play(c.kind);
    }, c.atMs),
  );
  function cancel() {
    timers.forEach((id) => clear(id));
    pendingCues.delete(cancel);
  }
  pendingCues.add(cancel);
  return cancel;
}

/**
 * Reports whether the séance is on (an element matching `.haunt:not([data-exorcised])`), once at start and then only
 * when it changes. One MutationObserver on the root. Returns the unwatch.
 */
export function seanceWatcher(onChange: (seance: boolean) => void): () => void {
  const check = () => !!document.querySelector('.haunt:not([data-exorcised])');
  let last = check();
  onChange(last);
  const observer = new MutationObserver(() => {
    const now = check();
    if (now === last) return;
    last = now;
    onChange(now);
  });
  observer.observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-exorcised'] });
  return () => observer.disconnect();
}

/**
 * The sound engine. `make` builds the context (null when the browser has none), `watch` reports the séance, `later`
 * is setTimeout. No context exists until `enable()`; `disable()` fades the bus out over 0.8 s and closes the context
 * after the fade. The wind plays while sound is on, the séance is present and reduced motion is off.
 */
export function createSoundEngine(deps: {
  make: () => AudioLike | null;
  watch: (onChange: (seance: boolean) => void) => () => void;
  later?: (fn: () => void, ms: number) => unknown;
}): SoundEngine {
  const later = deps.later ?? ((fn: () => void, ms: number) => setTimeout(fn, ms));
  let on = false;
  let reduced = false;
  let seance = false;
  let ctx: AudioLike | null = null;
  let bus: GainNode | null = null;
  let wind: { stop(): void } | null = null;
  let unwatch: (() => void) | null = null;

  function sync() {
    const wanted = on && !!ctx && !!bus && seance && !reduced;
    if (wanted && !wind) wind = startWind(ctx!, bus!);
    else if (!wanted && wind) {
      wind.stop();
      wind = null;
    }
  }

  return {
    enable() {
      if (on) return;
      on = true;
      let c: AudioLike | null = null;
      try {
        c = deps.make();
      } catch {
        c = null;
      }
      if (!c) return;
      ctx = c;
      try {
        void Promise.resolve(c.resume()).catch(() => {});
      } catch {
        // a context that cannot resume stays silent
      }
      bus = c.createGain();
      bus.connect(c.destination);
      unwatch = deps.watch((s) => {
        seance = s;
        sync();
      });
    },
    disable() {
      if (!on) return;
      on = false;
      for (const cancel of [...pendingCues]) cancel();
      unwatch?.();
      unwatch = null;
      seance = false;
      if (wind) {
        wind.stop();
        wind = null;
      }
      const c = ctx;
      if (c && bus) {
        const now = c.currentTime;
        const g = bus.gain;
        g.cancelScheduledValues(now);
        g.setValueAtTime(g.value, now);
        g.linearRampToValueAtTime(0, now + OFF_FADE_S);
        later(() => {
          try {
            void Promise.resolve(c.close()).catch(() => {});
          } catch {
            // already closed
          }
        }, CLOSE_AFTER_MS);
      }
      // Dropped at once, so a quick enable() makes a fresh context while this one closes.
      ctx = null;
      bus = null;
    },
    isOn: () => on,
    setReduced(r) {
      reduced = r;
      sync();
    },
    cue(kind) {
      if (!on || !ctx || !bus) return;
      (kind === 'thud' ? thud : rustle)(ctx, bus, ctx.currentTime);
    },
  };
}

/** The app's one engine. It lives at module scope, so it survives client navigation between pages. */
export const sound: SoundEngine = createSoundEngine({
  make: () => (typeof window !== 'undefined' && window.AudioContext ? new window.AudioContext() : null),
  watch: seanceWatcher,
});
