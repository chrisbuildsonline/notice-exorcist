import { FEE_TABLE } from '@notice-exorcist/duty-engine';
import type { SpecimenStake } from '../lib/inbox';
import { Figure, figureAmount } from './Figure';

/**
 * Whether a printed amount is the formal-entry MPF minimum in the fee table of that fiscal year ("FY 2027"). The
 * words "the formal-entry minimum" are shown only when the table says so; nothing is computed here.
 */
function isFormalMinimum(value: string, fiscalYear: string | null): boolean {
  const year = fiscalYear?.replace(/^FY /, '');
  return !!year && FEE_TABLE.entries.some((e) => e.fee === 'mpf' && e.minimum === value && e.sourceName.includes(`Fiscal Year ${year}`));
}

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
  const fee = l.fee;
  // F32: the stake carries no notice kind, so an informal-entry MPF line marks the courier invoice
  const invoice = !!fee?.amount;
  const doc = invoice ? 'invoice' : 'notice';
  // F30: say exactly what was recomputed, and what was not
  const covers = invoice
    ? `Recomputed from the line duties at the rates printed on the invoice and the MPF for an informal entry from the ${fee!.fiscalYear ?? ''} fee table; the courier’s own fees are taken as printed. Section 301, Chapter 99, AD/CVD and other additional duties are not checked.`
    : l.rateCheck
      ? `Recomputed from the values printed on the notice at each code's general rate in the USITC snapshot (${l.rateCheck.edition ?? 'the bundled edition'}), and the MPF from the fee table. Section 301, Chapter 99, AD/CVD and other additional duties are not in the snapshot and are not checked.`
      : `Recomputed from the line duties at the rates printed on the notice${fee?.fiscalYear ? ` and the ${fee.fee} from the ${fee.fiscalYear} fee table` : ''}. Section 301, Chapter 99, AD/CVD and other additional duties are not checked.`;
  const what =
    invoice && l.direction === 'over'
      ? `It charges a Merchandise Processing Fee of ${figureAmount(l.stated!)}${isFormalMinimum(l.stated!.value, fee!.fiscalYear) ? ', the formal-entry minimum,' : ''} on an informal entry; the ${fee!.fiscalYear ?? ''} fee table sets the informal-entry MPF at ${figureAmount(fee!.amount!)}${fee!.decision ? ` (${fee!.decision})` : ''}. `
      : fee && fee.maximum && l.direction === 'over'
        ? `It charges a ${l.label} of ${figureAmount(l.stated!)}, ${fee.rateText} of the entered value with no cap; the ${fee.fiscalYear ?? ''} fee table caps it at ${figureAmount(fee.maximum)}${fee.decision ? ` (${fee.decision})` : ''}. `
        : l.rateCheck?.state === 'differs'
          ? `${l.label.split(' · ')[0]}${l.description ? `, ${l.description.toLowerCase()},` : ''} is charged at ${l.rateCheck.printed} under HTS ${l.rateCheck.code}, whose general rate in the ${l.rateCheck.edition ?? 'USITC snapshot'} is ${l.rateCheck.tariff}: it prints ${figureAmount(l.stated!)} where the tariff gives ${figureAmount(l.computed!)}. `
          : `On line 1${l.description ? `, ${l.description.toLowerCase()}` : ''} at ${l.rateText}, it prints ${figureAmount(l.stated!)} where the rate gives ${figureAmount(l.computed!)}. `;
  return (
    <div data-testid="stake" className="min-w-0">
      <p className="text-label uppercase text-text-muted">
        {invoice ? 'Specimen courier duty invoice' : 'Specimen CBP Form 29'}
        {stake.respondBy ? ` · reply due ${day(stake.respondBy)}` : ''}
      </p>
      <h2 className="sr-only">What this {doc} gets wrong</h2>
      <div className="mt-3 space-y-1 text-[30px] leading-[38px] font-semibold tracking-tight md:text-[44px] md:leading-[52px]">
        <p data-testid="stake-stated" className="flex flex-wrap items-baseline gap-x-3">
          <span className="text-text-secondary">The {doc} bills</span>
          <Figure {...t.statedTotal!} size="lg" plain />
        </p>
        <p data-testid="stake-computed" className="flex flex-wrap items-baseline gap-x-3">
          <span className="text-text-secondary">Recomputed:</span>
          <Figure {...t.computedTotal!} size="lg" plain />
        </p>
      </div>
      <p data-testid="stake-covers" className="mt-3 max-w-xl text-caption text-text-muted">
        {covers}
      </p>
      <p data-testid="stake-why" className="mt-4 max-w-xl text-body text-text-secondary">
        {`${less ? `The ${doc} comes up ${figureAmount(t.difference!)} short.` : `The ${doc} overcharges you ${figureAmount(t.difference!)}.`} ${what}`}
        {less
          ? 'A small importer replying by the due date has to know which number is right. Notice Exorcist recomputes every line in code and drafts the cited reply you approve.'
          : 'A small importer has until the due date to dispute it and ask for the difference back. Notice Exorcist recomputes every line in code and drafts the cited dispute you approve.'}
      </p>
    </div>
  );
}
