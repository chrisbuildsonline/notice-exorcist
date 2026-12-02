import type { Assessment } from '../lib/assess';
import { auraOf } from '../lib/states';
import { HauntedLine } from './HauntedLine';
import { StatusPill } from './StatusPill';

/** The empty-state visual: the hero specimen as checked by the engine, drawn as paper tilted 2°, under its own title. */
export function SpecimenCard({ a, title = 'CBP Form 29 · Notice of Action' }: { a: Assessment; title?: string }) {
  return (
    <div
      data-testid="specimen-card"
      data-aura={auraOf(a.lines.map((l) => l.state)) ?? undefined}
      className="paper mx-auto w-full max-w-md rotate-2 rounded-lg bg-surface p-5 shadow-raised md:p-6"
    >
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-label uppercase text-text-muted">Specimen</p>
          <p className="mt-1 text-body font-medium">{title}</p>
        </div>
        <StatusPill notice={a.status} />
      </div>
      <ul className="mt-4 space-y-1.5">
        {/* Four rows, in notice order, always with the ones that disagree (the MPF, when it disagrees, is the last row). */}
        {a.lines
          .map((l, i) => ({ l, i }))
          .filter(({ l, i }) => l.state === 'disagrees' || i < 4 - Math.min(4, a.lines.slice(4).filter((x) => x.state === 'disagrees').length))
          .slice(0, 4)
          .map(({ l, i }) => (
            <HauntedLine key={i} index={i} state={l.state} label={l.label} stated={l.stated} computed={l.computed} word={l.state === 'verified' && l.rateCheck?.state === 'matches' ? 'Rate matches tariff' : undefined} />
          ))}
      </ul>
    </div>
  );
}
