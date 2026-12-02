import type { SpecimenStake } from '../lib/inbox';
import { Figure, figureAmount } from './Figure';

/** "16 Nov 2026" from an ISO date. */
const day = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

/**
 * The landing's first ten seconds (DESIGN.md 5.1): the specimen notice's printed duty against the engine's, and what
 * the gap is. Every figure comes from the specimen's own reading and the duty engine (lib/inbox specimenStake), with
 * its provenance tag; the tags are text, not buttons, so the first Tab stop after the header stays Try a specimen.
 */
export function StakeHero({ stake }: { stake: SpecimenStake }) {
  const { totals: t, line: l } = stake;
  const less = t.direction === 'under';
  return (
    <div data-testid="stake" className="min-w-0">
      <p className="text-label uppercase text-text-muted">
        Specimen CBP Form 29{stake.respondBy ? ` · reply due ${day(stake.respondBy)}` : ''}
      </p>
      <h2 className="sr-only">What this notice gets wrong</h2>
      <div className="mt-3 space-y-1 text-[30px] leading-[38px] font-semibold tracking-tight md:text-[44px] md:leading-[52px]">
        <p data-testid="stake-stated" className="flex flex-wrap items-baseline gap-x-3">
          <span className="text-text-secondary">The notice says</span>
          <Figure {...t.statedTotal!} size="lg" plain tick />
        </p>
        <p data-testid="stake-computed" className="flex flex-wrap items-baseline gap-x-3">
          <span className="text-text-secondary">The tariff says</span>
          <Figure {...t.computedTotal!} size="lg" plain tick />
        </p>
      </div>
      <p data-testid="stake-why" className="mt-5 max-w-xl text-body text-text-secondary">
        {`${less ? `The notice comes up ${figureAmount(t.difference!)} short.` : `The notice overcharges you ${figureAmount(t.difference!)}.`} On line 1${l.description ? `, ${l.description.toLowerCase()}` : ''} at ${l.rateText}, it prints ${figureAmount(l.stated!)} where the rate gives ${figureAmount(l.computed!)}. `}
        {less
          ? 'A small importer replying by the due date has to know which number is right. Notice Exorcist recomputes every line in code and drafts the cited reply you approve.'
          : 'A small importer has until the due date to dispute it and ask for the difference back. Notice Exorcist recomputes every line in code and drafts the cited dispute you approve.'}
      </p>
    </div>
  );
}
