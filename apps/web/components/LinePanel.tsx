import Link from 'next/link';
import type { AssessedLine, Section301 } from '../lib/assess';
import { explainLine } from '../lib/explain';
import { edition as s301Edition } from '../lib/section301';
import type { HtsCandidate, RulingRef } from '../lib/tariff';
import type { Via } from '../lib/tariff-mcp';
import { CalcDrawer, type HtsRef } from './CalcDrawer';
import { ConfirmForm } from './ConfirmForm';
import { Figure } from './Figure';
import { StatusPill } from './StatusPill';

const Label = ({ children }: { children: string }) => <p className="text-label uppercase text-text-muted">{children}</p>;

/** "Line 1 · Cotton towels" -> "Line 1" for the heading; the description goes underneath. */
const heading = (l: AssessedLine) => l.label.split(' · ')[0] ?? l.label;

/**
 * Where a list came from (DESIGN.md 4 Source chip): `via tariff-mcp` in the accent tint when the tariff-mcp server
 * answered over MCP, `in-process` in the neutral chip style when the web server read the index itself. The label is
 * said once, to sighted readers and screen readers alike (F31 R5).
 */
export function SourceChip({ via }: { via: Via }) {
  const mcp = via === 'tariff-mcp';
  const label = mcp ? 'via tariff-mcp' : 'in-process';
  return (
    <span
      data-testid="source-chip"
      data-via={via}
      className={`inline-flex h-5 shrink-0 items-center rounded-full px-2 text-[11px] leading-4 font-semibold ${mcp ? 'bg-accent-50 text-accent' : 'bg-surface-muted text-text-secondary'}`}
    >
      {label}
    </span>
  );
}

/** A section label, with the source chip beside it once a lookup ran. */
const ListLabel = ({ children, via, ran }: { children: string; via?: Via; ran: boolean }) => (
  <div className="flex flex-wrap items-center gap-2">
    <Label>{children}</Label>
    {ran && via ? <SourceChip via={via} /> : null}
  </div>
);

/** The printed code's HTS line, for the edition the drawer cites. */
function htsRef(l: AssessedLine, tariff: { candidates: HtsCandidate[] } | null): HtsRef | 'not-built' | 'not-found' {
  if (!tariff) return 'not-built';
  const c = tariff.candidates.find((x) => x.printed);
  return c ? { code: c.code, rate: c.rate, edition: c.edition } : 'not-found';
}

/** The selected line: what it means, its figures, the confirm form, HTS candidates and CROSS rulings with citations. */
export function LinePanel(props: {
  noticeId: string;
  line: AssessedLine;
  backHref: string;
  tariff: { candidates: HtsCandidate[]; rulings: RulingRef[] } | null;
  /** Where the candidates and rulings came from; no chip without it. */
  via?: Via;
  className: string;
}) {
  const { line: l, tariff } = props;
  return (
    <aside aria-label="Line details" className={props.className}>
      <Link href={props.backHref} scroll={false} className="-ml-2 mb-4 inline-flex h-11 items-center gap-1 rounded-full px-2 text-body font-medium text-accent md:hidden">
        <span aria-hidden="true">←</span>
        All lines
      </Link>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-heading">{heading(l)}</h2>
          {l.description ? <p className="mt-0.5 text-body text-text-secondary">{l.description}</p> : null}
        </div>
        <StatusPill line={l.state} />
      </div>
      {l.hts || l.rateText ? (
        <p className="mt-2 font-mono text-mono text-text-muted">{[l.hts && `HTS ${l.hts}`, l.rateText && `rate ${l.rateText}`].filter(Boolean).join(' · ')}</p>
      ) : null}

      <section className="mt-8">
        <Label>What this means</Label>
        <p data-testid="explanation" className="mt-2 text-body text-text-secondary">
          {explainLine(l)}
        </p>
        {checkedSentence(l) ? <p data-testid="checked" className="mt-2 text-caption text-text-muted">{checkedSentence(l)}</p> : null}
        <dl className="mt-4 grid grid-cols-1 gap-3 rounded-md bg-surface-muted p-4 sm:grid-cols-2">
          <div>
            <dt className="text-caption text-text-muted">Notice says</dt>
            <dd className="mt-0.5">{l.stated ? <Figure {...l.stated} /> : <span className="text-number num text-text-muted">—</span>}</dd>
          </div>
          <div>
            <dt className="text-caption text-text-muted">Recomputed</dt>
            <dd className="mt-0.5">
              {l.computed ? <Figure {...l.computed} /> : <span className="text-caption text-text-muted">{l.state === 'confirm' ? 'After you confirm' : 'Not checked'}</span>}
            </dd>
          </div>
          {l.difference ? (
            <div className="sm:col-span-2">
              <dt className="text-caption text-text-muted">Difference</dt>
              <dd className="mt-0.5">
                <Figure {...l.difference} />
              </dd>
            </div>
          ) : null}
        </dl>
        {l.calc ? (
          <CalcDrawer
            className="mt-3"
            title={l.label.startsWith('Line ') ? `How ${heading(l).toLowerCase()} was computed` : `How the ${l.label} was computed`}
            subtitle={l.description}
            calc={l.calc}
            stated={l.stated}
            difference={l.difference}
            hts={l.calc.formulaId.startsWith('line.') ? htsRef(l, tariff) : undefined}
          />
        ) : l.state === 'unsupported' && l.rateText ? (
          // No calculation to show: the drawer quotes the rate text, the HTS edition and why the engine stopped (R5.8).
          <CalcDrawer
            className="mt-3"
            title={`How ${heading(l).toLowerCase()} was checked`}
            subtitle={l.description}
            unsupported={{ rateText: l.rateText, reason: 'unsupported rate text' }}
            stated={l.stated}
            difference={null}
            hts={htsRef(l, tariff)}
          />
        ) : null}
      </section>

      {l.confirm.length ? (
        <section className="mt-6">
          <ConfirmForm noticeId={props.noticeId} flags={l.confirm} />
        </section>
      ) : null}

      {isChapter99(l.hts) ? (
        <section className="mt-8">
          <p data-testid="no-candidates" className="text-caption text-text-muted">
            No HTS candidates or CROSS rulings: {l.hts} is a chapter 99 heading for an additional duty, not a classification of goods.
          </p>
        </section>
      ) : l.hts || l.description ? (
        <>
          <section className="mt-8">
            <ListLabel via={props.via} ran={tariff !== null}>
              Candidate HTS codes
            </ListLabel>
            <p className="mt-1 text-caption text-text-muted">Candidates, not a final classification</p>
            {tariff === null ? (
              <p className="mt-3 text-caption text-text-muted">The tariff index is not built on this server, so no candidates can be shown.</p>
            ) : tariff.candidates.length === 0 ? (
              <p className="mt-3 text-caption text-text-muted">No HTS line in the index matches these goods.</p>
            ) : (
              <ul className="mt-3 divide-y divide-line">
                {tariff.candidates.map((c) => (
                  <li key={c.code} data-testid="hts-candidate" className="py-3">
                    <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                      <span className="font-mono text-mono font-semibold text-ink">{c.code}</span>
                      <span className="inline-flex items-baseline gap-1.5">
                        <span className="text-body font-semibold num">{c.rate}</span>
                        <span className="rounded-xs bg-surface-muted px-1.5 text-[11px] leading-4 font-semibold text-text-secondary" title={c.source}>
                          tariff
                        </span>
                      </span>
                      {c.printed ? <span className="text-caption text-text-muted">printed on the notice</span> : null}
                    </div>
                    {/* the heading the line sits under, so "Card wallets" reads in context, not as a wallet option */}
                    {c.heading ? <p className="mt-1 line-clamp-2 text-caption text-text-muted">Heading {c.heading}</p> : null}
                    <p className="mt-0.5 line-clamp-2 text-caption text-text-secondary">{c.description}</p>
                    <a
                      href={`https://hts.usitc.gov/search?query=${encodeURIComponent(c.code)}`}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-1 inline-flex min-h-6 items-center gap-1 rounded-xs bg-accent-50 px-1.5 text-[12px] leading-5 font-semibold text-accent hover:text-accent-700"
                    >
                      USITC · {c.edition} ↗
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="mt-8">
            <Label>CROSS rulings</Label>
            {tariff === null || tariff.rulings.length === 0 ? (
              <p className="mt-3 text-caption text-text-muted">{tariff === null ? 'The tariff index is not built on this server.' : 'No ruling in the index matches these goods.'}</p>
            ) : (
              <ul className="mt-2 divide-y divide-line">
                {tariff.rulings.map((r) => (
                  <li key={r.number} data-testid="ruling" className="py-3">
                    <a href={r.url} target="_blank" rel="noreferrer" className="inline-flex min-h-6 items-center gap-2 font-mono text-mono font-semibold text-accent underline-offset-2 hover:text-accent-700 hover:underline">
                      {r.number} ↗
                    </a>
                    <span className="ml-2 text-caption text-text-muted">{r.date.slice(0, 4)}</span>
                    <p className="mt-0.5 text-caption text-text-secondary">
                      {r.title}
                      {/* CBP's own record cuts some subjects mid-sentence ("… phone cases from"); say so, add nothing */}
                      {/\b(from|of|for|in|and|to|with|by)\s*$/i.test(r.title) ? '… (cut short in CBP’s record)' : null}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      ) : null}
    </aside>
  );
}

/** F35 R3.2 to R3.7: the Section 301 sentence for a line. Values are quoted from the snapshot and the notice. */
function section301Sentence(s: Section301 | null, chapter99: boolean): string {
  // F36 R2.4: on a 9903.88 line the explanation already states the finding, so say only what it was checked against.
  if (s && chapter99 && s.state !== 'missing' && s.state !== 'origin_unknown') {
    return `Checked against Section 301 ${s.list} (${s.heading}, HTS ${s.edition} ${s.note}).`;
  }
  if (!s) return `Section 301 is checked against Lists 1, 2, 3 and 4A of HTS ${s301Edition}; this line has no 301 duty.`;
  const name = `Section 301 ${s.list} (${s.heading})`;
  switch (s.state) {
    case 'not_china':
      return `${name} applies only to products of China; this line's origin is ${s.origin}, so no 301 duty is due.`;
    case 'not_listed':
      return `${s.covered} is not on Section 301 ${s.list} (${s.heading}, HTS ${s.edition} ${s.note}), so no 301 duty is due.`;
    case 'rate':
      return `${name} is ${s.rate}, not the printed rate.`;
    case 'ok':
      return `${name} is ${s.rate}, and the line is on it.`;
    case 'missing':
      return `${name} lists this code at ${s.rate} for products of China, but the notice charges none.`;
    case 'origin_unknown':
      return `Origin unknown: ${name} lists this code at ${s.rate} for products of China, and the notice prints no origin, so Section 301 may apply.`;
    case 'charged':
      // F36 R6.5
      return `Its Section 301 duty is charged on line ${s.chargedOn} (${s.heading}).`;
  }
}

/** The line panel's sentence on what was checked: the rate check (rate-check R3) when there is one, then the Section 301 sentence (section-301 R3). Rate text is quoted as printed or as in the snapshot. */
export function checkedSentence(line: {
  rateCheck?: { state: 'matches' | 'differs' | 'not_in_snapshot'; printed: string; tariff?: string | null; code: string; edition?: string | null } | null;
  section301?: Section301 | null;
  hts?: string | null;
}): string {
  // F36 R2.1: a line with no hts, such as the MPF, has nothing to check against.
  if (!line.hts) return '';
  const s301 = section301Sentence(line.section301 ?? null, isChapter99(line.hts));
  const exclusions = 'Exclusions and the 2024 increases (9903.91) are not checked.';
  const tail = `${s301} ${exclusions}`;
  const rc = line.rateCheck;
  // F36 R2.4: a 9903.88 line gives only its short sentence, then the exclusions sentence.
  // F36 R2.3: an origin_unknown line keeps its rate-check sentence first.
  if (!rc || isChapter99(line.hts)) return tail;
  return `${rateSentence(rc)} ${tail}`;
}

/** The rate check sentence (rate-check R3). Rate text is quoted as printed or as in the snapshot. */
function rateSentence(rc: { state: 'matches' | 'differs' | 'not_in_snapshot'; printed: string; tariff?: string | null; code: string; edition?: string | null }): string {
  if (rc.state === 'matches') {
    return `Checked: the duty is the printed rate applied to the printed value, and ${rc.printed} is the general rate of HTS ${rc.code} in the ${rc.edition}.`;
  }
  if (rc.state === 'differs') {
    return `The notice applies ${rc.printed}, but HTS ${rc.code} has a general rate of ${rc.tariff} in the ${rc.edition}; the duty is recomputed at ${rc.tariff}.`;
  }
  return `Checked: the arithmetic at the printed rate. HTS ${rc.code} is not in the bundled snapshot, so its rate is not checked.`;
}

/** A chapter 99 heading for Section 301 duty (9903.88), not a classification of goods. */
export const isChapter99 = (hts: string | null | undefined): boolean => !!hts && hts.startsWith('9903.88');

