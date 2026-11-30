import type { Direction } from '@notice-exorcist/duty-engine';
import type { AssessedLine, Assessment, FigureJson } from './assess';
import type { LineState, NoticeStatus } from './states';

/**
 * F22, the exorcism moment (DESIGN.md 3.3): what the ritual card on the Exorcise screen draws, from the assessment.
 * Seals, checks and the ghost's amount are read off the engine's results. Nothing here compares or adds money.
 */

export type RitualLine = {
  label: string;
  state: LineState;
  stated: FigureJson | null;
  computed: FigureJson | null;
  difference: FigureJson | null;
  direction: Direction | null;
  /** A red wax seal: the line disagrees with the engine. */
  seal: boolean;
  /** A quiet check: the line matches the engine. */
  check: boolean;
  /** Its place in the stagger (CSS `--i`). */
  index: number;
};

export type Ritual = {
  status: NoticeStatus;
  lines: RitualLine[];
  /** Lines on the card (CSS `--n`). */
  count: number;
  /** Lines sealed into the reply. A count, not money. */
  sealed: number;
  /** What the ghost carries: the engine's difference on the printed total, or the one sealed line's. */
  total: FigureJson | null;
  totalDirection: Direction | null;
};

const sourced = (f: FigureJson | null, what: string) => {
  if (f && (!f.prov || !f.source)) throw new Error(`ritual: ${what} has no provenance`);
  return f;
};

export function buildRitual(a: Pick<Assessment, 'lines' | 'status' | 'totals'>): Ritual {
  const lines = a.lines.map((l: AssessedLine, index): RitualLine => {
    const seal = l.state === 'disagrees';
    return {
      label: l.label,
      state: l.state,
      stated: sourced(l.stated, `${l.label} stated`),
      computed: sourced(l.computed, `${l.label} computed`),
      difference: sourced(l.difference, `${l.label} difference`),
      direction: seal ? l.direction : null,
      seal,
      check: l.state === 'verified',
      index,
    };
  });
  const sealedLines = lines.filter((l) => l.seal);
  const one = sealedLines.length === 1 ? sealedLines[0]! : null;
  const total = sourced(a.totals.difference, 'total difference') ?? one?.difference ?? null;
  return {
    status: a.status,
    lines,
    count: lines.length,
    sealed: sealedLines.length,
    total,
    totalDirection: a.totals.difference ? a.totals.direction : (one?.direction ?? null),
  };
}

/** Between line starts. CSS `--stagger` in globals.css must match (ritual-css.test.ts). */
export const STAGGER_MS = 260;
/** One line's whole verify: the fog clears, the ink settles, the check draws or the seal stamps. */
export const LINE_MS = 900;
/** The ghost peeling out of the paper's top edge, after the last line. */
export const PEEL_MS = 500;
/** The ghost's whole life: the peel, then the float up and away. */
export const GHOST_MS = 1800;
/** The room fading from the séance to light (DESIGN.md `calm`). */
export const ROOM_MS = 900;

/**
 * When the phase changes, in ms after the server accepts the approval: `leaving` (the ghost lets go of the paper and
 * the room starts to light) and `settled` (the ghost is gone and the room is lit). With nothing sealed there is no
 * ghost: the room lights when the last line ends.
 */
export function timeline(n: number, sealed: number): { leaving: number; settled: number } {
  const lastLineEnds = Math.max(0, n - 1) * STAGGER_MS + LINE_MS;
  if (sealed === 0) return { leaving: lastLineEnds, settled: lastLineEnds + ROOM_MS };
  const leaving = lastLineEnds + PEEL_MS;
  return { leaving, settled: leaving + Math.max(ROOM_MS, GHOST_MS - PEEL_MS) };
}

/** The phase the timers set: the ritual plays, the ghost lets go of the paper (the room lights), then it is done. */
export type RitualRun = 'playing' | 'leaving' | 'done';

/**
 * Starts the ritual's phase timers and returns a cancel. With reduced motion it is done at once. Only timers: every
 * movement is CSS, so nothing here bypasses the reduced-motion media query.
 */
export function runRitual(n: number, sealed: number, reduced: boolean, set: (phase: RitualRun) => void): () => void {
  if (reduced) {
    set('done');
    return () => {};
  }
  const t = timeline(n, sealed);
  set('playing');
  const timers = [setTimeout(() => set('leaving'), t.leaving), setTimeout(() => set('done'), t.settled)];
  return () => timers.forEach(clearTimeout);
}
