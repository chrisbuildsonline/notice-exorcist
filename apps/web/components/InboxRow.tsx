import Link from 'next/link';
import { ago } from '../lib/inbox';
import type { NoticeView } from '../lib/notice-view';
import { Figure } from './Figure';
import { ReadingChip } from './ReadingChip';
import { type PillStatus, StatusPill } from './StatusPill';

/** A haunted notice's icon takes the haunt hues and glows (DESIGN.md 3.1); its pill still says why. */
function KindIcon({ kind, haunted }: { kind: string | null; haunted: boolean }) {
  return (
    <span
      className={`flex size-10 shrink-0 items-center justify-center rounded-full ${haunted ? 'kind-haunted bg-haunt-bg text-haunt-fg' : 'bg-surface-muted text-text-secondary'}`}
      aria-hidden="true"
    >
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
        {kind === 'courier_duty_invoice' ? (
          <>
            <path d="M3 7.5 12 3l9 4.5v9L12 21l-9-4.5z" />
            <path d="M3 7.5 12 12l9-4.5M12 12v9" />
          </>
        ) : (
          <>
            <path d="M7 3h7l4 4v14H7z" />
            <path d="M14 3v4h4M10 12h5M10 16h5" />
          </>
        )}
      </svg>
    </span>
  );
}

/**
 * One notice: kind icon, title, short line, amount at stake, status pill, time. `exorcised`: its reply is approved,
 * so the pill says Exorcised instead of Haunted.
 */
export function InboxRow({ v, exorcised = false }: { v: NoticeView; exorcised?: boolean }) {
  const time = ago(v.createdAt);
  const stake = v.assessment?.atStake;
  const status: PillStatus = exorcised ? { kind: 'exorcised' } : (v.assessment?.status ?? { kind: v.status === 'failed' ? 'failed' : 'reading' });
  return (
    // Phone: stacked (title, short line, then amount + pill + time). Desktop: one 72px row.
    <li className="relative -mx-3 flex min-h-[72px] gap-3 rounded-sm px-3 py-3 transition-colors duration-120 hover:bg-surface-muted md:items-center md:gap-4">
      <KindIcon kind={v.kind} haunted={status.kind === 'haunted'} />
      <div className="min-w-0 flex-1 md:flex md:items-center md:gap-5">
        <div className="min-w-0 md:flex-1">
          {/* The whole row opens the notice; the figure's source tag stays its own button above the link. */}
          <p data-testid="row-title" className="line-clamp-2 text-body font-medium md:line-clamp-none md:truncate">
            <Link href={`/notices/${v.id}`} className="rounded-sm after:absolute after:inset-0 after:rounded-sm after:content-['']">
              {v.title}
            </Link>
          </p>
          <p data-testid="row-summary" className="mt-0.5 truncate text-caption text-text-muted">
            {v.summary}
          </p>
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 md:mt-0 md:shrink-0 md:flex-nowrap md:gap-5">
          {stake ? <Figure value={stake.value} prov={stake.prov} source={stake.source} /> : <span className="text-number num text-text-muted">—</span>}
          <StatusPill notice={status} />
          {v.reading ? <ReadingChip reading={v.reading} /> : null}
          <span className="ml-auto whitespace-nowrap text-caption text-text-muted md:ml-0 md:w-16 md:text-right">{time}</span>
        </div>
      </div>
    </li>
  );
}
