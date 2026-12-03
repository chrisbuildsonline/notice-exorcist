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
  const s301 = l.section301;
  // F32: the stake carries no notice kind, so an informal-entry MPF line marks the courier invoice
  const invoice = !!fee?.amount;
  const doc = invoice ? 'invoice' : 'notice';
  // F30: say exactly what was recomputed, and what was not
  const edition = l.rateCheck?.edition ?? l.section301?.edition ?? null;
  // One line (juror 8): what was checked and what was not; the line panel and the README give the detail
  const covers = invoice
    ? 'Checked: printed rates, the informal-entry MPF, Section 301. Not checked: courier fees, AD/CVD.'
    : edition
      ? 'Checked: tariff rates, Section 301 Lists 1–4A, CBP fees. Not checked: exclusions, AD/CVD.'
      : 'Checked: printed rates, CBP fees, Section 301. Not checked: exclusions, AD/CVD.';
  const what =
    invoice && l.direction === 'over'
      ? `It charges a Merchandise Processing Fee of ${figureAmount(l.stated!)}${isFormalMinimum(l.stated!.value, fee!.fiscalYear) ? ', the formal-entry minimum,' : ''} on an informal entry; the ${fee!.fiscalYear ?? ''} fee table sets the informal-entry MPF at ${figureAmount(fee!.amount!)}${fee!.decision ? ` (${fee!.decision})` : ''}. `
      : fee && fee.maximum && l.direction === 'over'
        ? `It charges a ${l.label} of ${figureAmount(l.stated!)}, ${fee.rateText} of the entered value with no cap; the ${fee.fiscalYear ?? ''} fee table caps it at ${figureAmount(fee.maximum)}${fee.decision ? ` (${fee.decision})` : ''}. `
        : s301 && (s301.state === 'not_china' || s301.state === 'not_listed' || s301.state === 'rate')
          ? `${l.label.split(' · ')[0]} charges ${l.rateText} under heading ${s301.heading}, Section 301 ${s301.list}${
              s301.state === 'not_china'
                ? `, on goods whose printed origin is ${s301.origin}. That heading applies only to products of China`
                : s301.state === 'not_listed'
                  ? `, on HTS ${s301.covered}, which is not on that list`
                  : `; the list rate is ${s301.rate}`
            }: ${figureAmount(l.stated!)} where ${s301.state === 'rate' ? 'the list rate gives' : 'what is due is'} ${figureAmount(l.computed!)}. `
        : l.rateCheck?.state === 'differs'
          ? `${l.label.split(' · ')[0]} is charged ${l.rateCheck.printed} under HTS ${l.rateCheck.code}, whose general rate is ${l.rateCheck.tariff}: ${figureAmount(l.stated!)} where the tariff gives ${figureAmount(l.computed!)}. `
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
