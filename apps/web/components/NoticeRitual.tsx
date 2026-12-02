import type { CSSProperties } from 'react';
import type { FigureJson } from '../lib/assess';
import type { Ritual, RitualLine } from '../lib/ritual';
import { Figure, figureAmount } from './Figure';
import { StatusPill } from './StatusPill';

/**
 * `haunted` before approval; `playing` while the lines verify one by one; `leaving` once the ghost lets go of the
 * paper and the room lights; `settled` at rest (and at once with reduced motion, or for an approved draft on load).
 */
export type RitualPhase = 'haunted' | 'playing' | 'leaving' | 'settled';

const lessOrMore = (d: RitualLine['direction']) => (d === 'over' ? 'more' : 'less');

/** What a line is, in words, for screen readers. The seal and the check are decoration. */
function stateText(l: RitualLine): string {
  if (l.seal && l.difference) return `Mismatch: the notice states ${figureAmount(l.difference)} ${lessOrMore(l.direction)} than the engine computes.`;
  if (l.check) return 'Figure matches.';
  return '';
}

/** A wax blob: a circle with soft, uneven bumps where the wax spread. Fixed, so server and client agree. */
const BLOB = (() => {
  const pts = Array.from({ length: 28 }, (_, k) => {
    const a = (k / 28) * Math.PI * 2;
    const r = 25.4 + (k % 2 ? 1.2 : -0.4) + Math.sin(k * 2.3) * 0.7;
    return [28 + r * Math.cos(a), 28 + r * Math.sin(a)] as const;
  });
  return `M${pts.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join(' L')} Z`;
})();

/** The red wax seal pressed onto a disagreeing line: which way the notice is off, and by how much. */
function WaxSeal({ difference, direction, id }: { difference: FigureJson; direction: RitualLine['direction']; id: string }) {
  const amount = figureAmount(difference);
  const size = amount.length <= 6 ? 11 : amount.length <= 8 ? 9.5 : 8;
  return (
    <svg data-testid="seal" aria-hidden="true" viewBox="0 0 56 56" className="ritual-seal size-14 md:size-16">
      <defs>
        <radialGradient id={id} cx="36%" cy="30%" r="74%">
          <stop offset="0" className="seal-stop-hi" />
          <stop offset=".55" className="seal-stop" />
          <stop offset="1" className="seal-stop-rim" />
        </radialGradient>
      </defs>
      <path d={BLOB} fill={`url(#${id})`} className="seal-blob" />
      <circle cx="28" cy="28" r="19.5" fill="none" className="seal-ring" />
      <text x="28" y="24.5" textAnchor="middle" className="seal-word">
        {direction ?? ''}
      </text>
      <text x="28" y="36" textAnchor="middle" className="seal-amount" style={{ fontSize: size }}>
        {amount}
      </text>
    </svg>
  );
}

/** The quiet check on a line that matches the engine. */
function Check() {
  return (
    <svg data-testid="check" aria-hidden="true" viewBox="0 0 24 24" className="ritual-check size-6">
      <circle cx="12" cy="12" r="11" className="check-disc" />
      <path d="M7.5 12.5l3 3 6-7" fill="none" pathLength={1} className="check-path" />
    </svg>
  );
}

/** A small paper ghost: a sheet with a folded corner and a hem like a sheet ghost, carrying the total. */
function PaperGhost({ total }: { total: FigureJson | null }) {
  return (
    <svg data-testid="ghost" aria-hidden="true" viewBox="0 0 64 80" className="ritual-ghost">
      <path
        d="M12 6 H43 L54 17 V64 Q51 71 47 66 Q43 61 39 67 Q35 73 31 67 Q27 61 23 67 Q19 73 15 67 Q12 63 10 66 V8 Q10 6 12 6 Z"
        className="ghost-sheet"
      />
      <path d="M43 6 V15 Q43 17 45 17 H54 Z" className="ghost-fold" />
      <ellipse cx="24" cy="27" rx="2.6" ry="3.6" className="ghost-eye" />
      <ellipse cx="38" cy="27" rx="2.6" ry="3.6" className="ghost-eye" />
      <path d="M17 36 H47 M17 58 H40" className="ghost-rule" />
      {total ? (
        <text x="32" y="48" textAnchor="middle" className="ghost-amount">
          {figureAmount(total)}
        </text>
      ) : null}
      <text x="32" y="55" textAnchor="middle" className="ghost-word">
        exorcised
      </text>
    </svg>
  );
}

/**
 * F22, the exorcism moment (DESIGN.md 3.3): the notice on the Exorcise screen. While the reply is a draft its lines sit
 * under fog and the wrong ones burn. When the server accepts the approval, the ritual plays on it: lines verify one by
 * one, matching ones get a quiet check, each disagreeing one a red wax seal with its difference, and a paper ghost
 * peels out of the notice carrying the total and floats away while the room lights. CSS runs every step from `--i`
 * and `--n`; this only draws the phase it is given.
 */
export function NoticeRitual({ ritual, title, phase }: { ritual: Ritual; title: string; phase: RitualPhase }) {
  const played = phase !== 'haunted';
  const ghost = (phase === 'playing' || phase === 'leaving') && ritual.sealed > 0;
  const peace = phase === 'leaving' || phase === 'settled';
  return (
    <section
      aria-label="The notice"
      data-testid="ritual"
      data-ritual={phase}
      style={{ '--n': ritual.count } as CSSProperties}
      className="ritual relative rounded-lg bg-surface p-5 shadow-raised md:p-6"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-label uppercase text-text-muted">The notice</p>
          <h2 className="mt-2 text-body font-medium md:truncate" title={title}>
            {title}
          </h2>
        </div>
        <span data-testid="ritual-pill" className="mt-0.5">
          <StatusPill notice={peace ? { kind: 'exorcised' } : ritual.status} />
        </span>
      </div>

      <ul className="mt-4 space-y-1">
        {ritual.lines.map((l) => (
          <li
            key={l.index}
            data-state={l.state}
            data-seal={l.seal || undefined}
            style={{ '--i': l.index } as CSSProperties}
            className="ritual-line relative grid min-h-16 grid-cols-[minmax(0,1fr)_56px] items-center gap-x-3 rounded-sm py-2 pr-1 pl-4 md:grid-cols-[minmax(0,1fr)_64px] md:py-1 md:pl-5"
          >
            <span aria-hidden="true" className="ritual-fog" />
            <div className="ritual-ink relative min-w-0 md:flex md:items-center md:justify-between md:gap-6">
              <div className="min-w-0 md:flex-1">
                <p className="text-caption text-text-secondary md:text-body md:text-ink" title={l.label}>
                  {l.label}
                </p>
                {l.state === 'unsupported' ? (
                  <span className="mt-1 inline-flex">
                    <StatusPill line="unsupported" />
                  </span>
                ) : null}
              </div>
              <div className="mt-0.5 flex flex-wrap items-baseline gap-x-2 gap-y-0.5 md:mt-0 md:shrink-0 md:justify-end">
                {l.stated ? <Figure {...l.stated} /> : <span className="text-number">—</span>}
                {l.seal && l.computed ? (
                  <>
                    <span aria-hidden="true" className="text-caption text-text-muted">
                      →
                    </span>
                    <Figure {...l.computed} />
                  </>
                ) : null}
              </div>
              <span className="sr-only">{stateText(l)}</span>
            </div>
            <span className="ritual-slot relative grid size-14 place-items-center md:size-16">
              {l.check ? <Check /> : null}
              {l.seal && l.difference && played ? <WaxSeal difference={l.difference} direction={l.direction} id={`wax-${l.index}`} /> : null}
              {l.seal && !played ? (
                <span aria-hidden="true" className="ritual-unsealed grid size-9 place-items-center rounded-full text-[15px] font-semibold text-haunt-fg md:size-11">
                  !
                </span>
              ) : null}
            </span>
          </li>
        ))}
      </ul>

      {phase === 'settled' && ritual.sealed > 0 ? (
        <div role="status" className="ritual-summary mt-4 flex flex-wrap items-end justify-between gap-x-6 gap-y-2 border-t border-line pt-4">
          <div className="min-w-0">
            <p className="text-body font-semibold text-calm-fg">
              <span aria-hidden="true">✓ </span>
              {ritual.sealed === 1 ? '1 line' : `${ritual.sealed} lines`} sealed into your reply.
            </p>
            {ritual.total ? <p className="mt-0.5 text-caption text-text-muted">The notice states {lessOrMore(ritual.totalDirection)} than the engine computes.</p> : null}
          </div>
          {ritual.total ? (
            <div className="text-right">
              <p className="text-caption text-text-muted">Total off by</p>
              <Figure {...ritual.total} />
            </div>
          ) : null}
        </div>
      ) : null}

      {ghost ? <PaperGhost total={ritual.total} /> : null}
    </section>
  );
}
