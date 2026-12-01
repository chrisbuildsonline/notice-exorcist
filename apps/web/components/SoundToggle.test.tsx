import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type AudioLike, createSoundEngine } from '../lib/sound';
import { readChoice, STORAGE_KEY, SoundToggle, SpeakerIcon, writeChoice } from './SoundToggle';

// F28 (ritual-sound-polish) task 4: the toggle. Static markup only; the press, the reload and the first gesture are
// checked in e2e/sound-and-polish.spec.ts. No case makes a real AudioContext.

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: () => {} }), usePathname: () => '/' }));

let constructed = 0;
class CountingAudioContext {
  constructor() {
    constructed++;
  }
}

beforeEach(() => {
  constructed = 0;
  vi.stubGlobal('AudioContext', CountingAudioContext);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const buttons = (html: string) => [...html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)].map((m) => ({ attrs: m[1]!, inner: m[2]! }));
const classesOf = (attrs: string) => (/\bclass="([^"]*)"/.exec(attrs)?.[1] ?? '').split(/\s+/).filter(Boolean);

describe('SoundToggle markup (R5.1 to R5.3, R5.8)', () => {
  const html = renderToStaticMarkup(<SoundToggle />);
  const [button] = buttons(html);

  it('is one button of type button, pressed false', () => {
    expect(buttons(html)).toHaveLength(1);
    expect(button!.attrs).toMatch(/\btype="button"/);
    expect(button!.attrs).toMatch(/\baria-pressed="false"/);
  });

  it('its whole text, and so its whole accessible name, is "Ritual sound": no aria-label, no aria-labelledby', () => {
    expect(text(button!.inner)).toBe('Ritual sound');
    expect(button!.attrs).not.toMatch(/aria-label/);
    expect(button!.attrs).not.toMatch(/aria-labelledby/);
    expect(html).not.toMatch(/Sound on|Sound off/);
  });

  it('says its state in the title, not in the name', () => {
    expect(button!.attrs).toMatch(/\btitle="Ritual sound is off"/);
  });

  it('has one 18px speaker icon, hidden from the accessibility tree, crossed while off, with no title or text', () => {
    const svgs = [...button!.inner.matchAll(/<svg\b([^>]*)>([\s\S]*?)<\/svg>/g)];
    expect(svgs).toHaveLength(1);
    const [, attrs, inner] = svgs[0]!;
    expect(attrs).toMatch(/\baria-hidden="true"/);
    expect(attrs).toMatch(/\bwidth="18"/);
    expect(attrs).toMatch(/\bheight="18"/);
    expect(attrs).toMatch(/\bdata-sound-icon="off"/);
    expect(inner).not.toMatch(/<title|<text/);
    expect(text(inner!)).toBe('');
  });

  it('is a ghost button: at least 44px tall, round, secondary text, a muted fill on hover only', () => {
    const cls = classesOf(button!.attrs);
    expect(cls.some((c) => /^(min-)?h-(1[1-9]|[2-9]\d)$/.test(c))).toBe(true);
    expect(cls).toContain('rounded-full');
    expect(cls).toContain('text-text-secondary');
    expect(cls).toContain('hover:bg-surface-muted');
    // no fill at rest, so it is never the screen's near-black pill
    expect(cls.filter((c) => /^bg-/.test(c))).toEqual([]);
    expect(cls).not.toContain('bg-ink');
    expect(cls).not.toContain('shadow-pill');
  });

  it('renders the same, off, when the stored choice is on: it is read after hydration', () => {
    vi.stubGlobal('localStorage', { getItem: (k: string) => (k === STORAGE_KEY ? 'on' : null), setItem: () => {}, removeItem: () => {} });
    expect(renderToStaticMarkup(<SoundToggle />)).toBe(html);
  });

  it('rendering makes no AudioContext', () => {
    renderToStaticMarkup(<SoundToggle />);
    expect(constructed).toBe(0);
  });
});

describe('SpeakerIcon (R5.2)', () => {
  const on = renderToStaticMarkup(<SpeakerIcon muted={false} />);
  const off = renderToStaticMarkup(<SpeakerIcon muted />);

  it('waves when on, a cross when off, each 18px, aria-hidden and without text', () => {
    for (const [html, state] of [
      [on, 'on'],
      [off, 'off'],
    ] as const) {
      expect(html).toMatch(/^<svg\b/);
      expect(html).toMatch(new RegExp(`data-sound-icon="${state}"`));
      expect(html).toMatch(/\baria-hidden="true"/);
      expect(html).toMatch(/\bwidth="18"/);
      expect(html).toMatch(/\bheight="18"/);
      expect(html).not.toMatch(/<title|<text/);
      expect(text(html)).toBe('');
    }
    expect(on).not.toBe(off);
  });
});

/** A storage stub over a Map. */
function storage(init: Record<string, string> = {}) {
  const map = new Map(Object.entries(init));
  return {
    map,
    getItem: vi.fn((k: string) => (map.has(k) ? map.get(k)! : null)),
    setItem: vi.fn((k: string, v: string) => void map.set(k, String(v))),
    removeItem: vi.fn((k: string) => void map.delete(k)),
  };
}
const throwing = {
  getItem: () => {
    throw new Error('SecurityError: storage is disabled');
  },
  setItem: () => {
    throw new Error('QuotaExceededError: storage is full');
  },
  removeItem: () => {
    throw new Error('SecurityError: storage is disabled');
  },
};

describe('the stored choice (R5.4, R5.10)', () => {
  it('STORAGE_KEY is ritual-sound', () => {
    expect(STORAGE_KEY).toBe('ritual-sound');
  });

  it('readChoice is true only for "on", read from the ritual-sound key', () => {
    const s = storage({ 'ritual-sound': 'on' });
    expect(readChoice(s)).toBe(true);
    expect(s.getItem).toHaveBeenCalledWith('ritual-sound');
    for (const v of ['off', 'true', 'ON', '1', '', ' on']) expect(readChoice(storage({ 'ritual-sound': v })), JSON.stringify(v)).toBe(false);
    expect(readChoice(storage())).toBe(false);
    expect(readChoice(storage({ 'other-key': 'on' }))).toBe(false);
  });

  it('readChoice is false for no storage and for a storage that throws', () => {
    expect(readChoice(null)).toBe(false);
    expect(readChoice(undefined)).toBe(false);
    expect(() => readChoice(throwing)).not.toThrow();
    expect(readChoice(throwing)).toBe(false);
  });

  it('writeChoice stores "on", and removes the key for off', () => {
    const s = storage();
    writeChoice(s, true);
    expect(s.setItem).toHaveBeenCalledWith('ritual-sound', 'on');
    expect(s.map.get('ritual-sound')).toBe('on');
    expect(s.removeItem).not.toHaveBeenCalled();
    writeChoice(s, false);
    expect(s.removeItem).toHaveBeenCalledWith('ritual-sound');
    expect(s.map.has('ritual-sound')).toBe(false);
    expect(s.setItem).toHaveBeenCalledTimes(1);
  });

  it('writeChoice ignores a storage that throws, and no storage', () => {
    expect(() => writeChoice(throwing, true)).not.toThrow();
    expect(() => writeChoice(throwing, false)).not.toThrow();
    expect(() => writeChoice(null, true)).not.toThrow();
    expect(() => writeChoice(undefined, false)).not.toThrow();
  });
});

describe('the toggle and the engine (R1.2, R5.4)', () => {
  function engine() {
    const contexts: { close: ReturnType<typeof vi.fn> }[] = [];
    const timers: (() => void)[] = [];
    const make = vi.fn(() => {
      const node = () => ({ connect: (t: unknown) => t, disconnect() {}, gain: param(1) });
      const param = (v: number) => ({ value: v, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, cancelScheduledValues() {}, cancelAndHoldAtTime() {} });
      const ctx = {
        currentTime: 0,
        sampleRate: 8000,
        state: 'running',
        destination: node(),
        resume: vi.fn(async () => {}),
        close: vi.fn(async () => {}),
        createGain: node,
        createBiquadFilter: () => ({ ...node(), type: 'lowpass', frequency: param(350), Q: param(1) }),
        createOscillator: () => ({ ...node(), type: 'sine', frequency: param(440), start() {}, stop() {} }),
        createBufferSource: () => ({ ...node(), buffer: null, loop: false, start() {}, stop() {} }),
        createBuffer: (c: number, len: number, sr: number) => ({ numberOfChannels: c, length: len, sampleRate: sr, duration: len / sr, getChannelData: () => new Float32Array(len), copyToChannel() {} }),
      };
      contexts.push(ctx);
      return ctx as unknown as AudioLike;
    });
    const e = createSoundEngine({ make, watch: () => () => {}, later: (fn: () => void) => timers.push(fn) });
    return { e, make, contexts, runTimers: () => timers.splice(0).forEach((fn) => fn()) };
  }

  it('rendering with an engine makes no context and does not turn it on', () => {
    const { e, make } = engine();
    renderToStaticMarkup(<SoundToggle engine={e} />);
    expect(make).not.toHaveBeenCalled();
    expect(e.isOn()).toBe(false);
  });

  it('the press path (store, then enable) makes one context; the off path (store, then disable) closes it after its fade', () => {
    const { e, make, contexts, runTimers } = engine();
    const s = storage();
    writeChoice(s, true);
    e.enable();
    expect(s.map.get('ritual-sound')).toBe('on');
    expect(make).toHaveBeenCalledTimes(1);
    expect(e.isOn()).toBe(true);

    writeChoice(s, false);
    e.disable();
    expect(s.map.has('ritual-sound')).toBe(false);
    expect(e.isOn()).toBe(false);
    expect(contexts[0]!.close).not.toHaveBeenCalled();
    runTimers();
    expect(contexts[0]!.close).toHaveBeenCalledTimes(1);
    expect(make).toHaveBeenCalledTimes(1);
    expect(constructed).toBe(0);
  });
});
