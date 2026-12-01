'use client';

import { useEffect, useRef, useState } from 'react';
import { type SoundEngine, sound } from '../lib/sound';
import { useReducedMotion } from './useReducedMotion';

/** Where the choice is kept. Only the value 'on' means on. */
export const STORAGE_KEY = 'ritual-sound';

type Readable = Pick<Storage, 'getItem'>;
type Writable = Pick<Storage, 'setItem' | 'removeItem'>;

/** True only for a stored 'on'. No storage, another value or a storage error is off. */
export function readChoice(s: Readable | null | undefined): boolean {
  try {
    return s?.getItem(STORAGE_KEY) === 'on';
  } catch {
    return false;
  }
}

/** Stores 'on', or removes the key for off. A storage error (private mode, a full quota) is ignored. */
export function writeChoice(s: Writable | null | undefined, on: boolean): void {
  try {
    if (on) s?.setItem(STORAGE_KEY, 'on');
    else s?.removeItem(STORAGE_KEY);
  } catch {
    // the choice then lasts for this page only
  }
}

/** localStorage, or null where reading it throws or there is no window. */
function storage(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}

/** An 18px speaker: with two waves when on, with a cross when muted. Decoration only, so it has no title or text. */
export function SpeakerIcon({ muted }: { muted: boolean }) {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      data-sound-icon={muted ? 'off' : 'on'}
    >
      <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" />
      {muted ? <path d="M16 9.5l5 5M21 9.5l-5 5" /> : <path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" />}
    </svg>
  );
}

/**
 * F28: the ritual sound toggle, off by default (DESIGN.md 4, ghost button). Its visible text is its whole name and
 * never changes; the state is in aria-pressed, the icon and the title. The server and the first client render are off;
 * the stored choice is read after hydration. A stored on waits for the first gesture outside the toggle before it
 * makes the audio context, so the context is never made outside a gesture.
 */
export function SoundToggle({ engine = sound }: { engine?: SoundEngine }) {
  const [on, setOn] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  // Removes the first-gesture listeners, if they are set.
  const stopWaiting = useRef<() => void>(() => {});
  const reduced = useReducedMotion();

  useEffect(() => {
    engine.setReduced(reduced);
  }, [engine, reduced]);

  useEffect(() => {
    // After a client navigation the engine is already on.
    if (engine.isOn()) {
      setOn(true);
      return;
    }
    if (!readChoice(storage())) return;
    setOn(true);
    const first = (e: Event) => {
      if (e.target instanceof Node && button.current?.contains(e.target)) return;
      stopWaiting.current();
      engine.enable();
    };
    const events = ['click', 'keydown'] as const;
    for (const t of events) window.addEventListener(t, first, { capture: true });
    stopWaiting.current = () => {
      for (const t of events) window.removeEventListener(t, first, { capture: true });
      stopWaiting.current = () => {};
    };
    // Unmounting stops waiting but never turns sound off: the engine outlives the page.
    return () => stopWaiting.current();
  }, [engine]);

  function press() {
    stopWaiting.current();
    const next = !on;
    setOn(next);
    writeChoice(storage(), next);
    // Inside the click, so the context is made in a gesture.
    if (next) engine.enable();
    else engine.disable();
  }

  return (
    <button
      ref={button}
      type="button"
      aria-pressed={on}
      title={on ? 'Ritual sound is on' : 'Ritual sound is off'}
      onClick={press}
      className="inline-flex h-11 shrink-0 items-center gap-2 rounded-full px-3 text-body font-medium text-text-secondary transition duration-120 ease-out hover:bg-surface-muted"
    >
      <SpeakerIcon muted={!on} />
      Ritual sound
    </button>
  );
}
