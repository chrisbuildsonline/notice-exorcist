import type { ReactNode } from 'react';
import type { Assessment, FigureJson } from '../lib/assess';
import type { SpecimenStake } from '../lib/inbox';
import { UploadButton } from './ClientBits';
import { Figure } from './Figure';
import { GhostGlyph } from './GhostGlyph';
import { SpecimenCard } from './SpecimenCard';
import { StakeHero } from './StakeHero';
import { BorderBeam } from './ui/border-beam';

// No display class here: each use sets its own, so `hidden md:inline-flex` never fights it.
export const PILL = 'items-center justify-center gap-2 rounded-full px-6 text-body font-medium transition duration-120 ease-out active:scale-[.98]';
export const INK = 'bg-ink text-white shadow-pill hover:-translate-y-px hover:bg-ink-hover';
export const WHITE = 'bg-surface text-text-secondary shadow-float hover:shadow-raised';

export function UploadIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
      <path d="M12 16V4M7 9l5-5 5 5M5 20h14" />
    </svg>
  );
}

/**
 * "Try a specimen" is a plain form POST, so it works without JavaScript. `reuse` asks the server to open the
 * specimen notice already filed rather than add a copy each click. `open` asks it to open a newly filed specimen too,
 * instead of going back to the inbox (the empty inbox, F28).
 */
export function TrySpecimen({ className, children, open = false }: { className: string; children: string; open?: boolean }) {
  return (
    <form action="/api/specimens" method="post">
      <button type="submit" className={className}>
        {children}
      </button>
      <input type="hidden" name="reuse" value="1" />
      {open ? <input type="hidden" name="open" value="1" /> : null}
    </form>
  );
}

/**
 * The other examples, the MPF Form 29 and the courier duty invoice: link-styled buttons inside a sentence, never a
 * second pill, so the Inbox keeps one primary action and every specimen stays one click away, empty or not.
 */
export function TryOther({ className = '', children }: { className?: string; children: string }) {
  // one form, three submit buttons: the pressed button's name and value say which specimen to file
  const BUTTON = 'inline rounded-xs font-medium text-accent underline underline-offset-2';
  return (
    <form action="/api/specimens" method="post" className={`text-caption text-text-muted ${className}`}>
      <input type="hidden" name="reuse" value="1" />
      <input type="hidden" name="open" value="1" />
      {children}{' '}
      <button type="submit" name="specimen" value="specimen-4-form29-rate" className={BUTTON}>
        the wrong rate
      </button>
      ,{' '}
      <button type="submit" name="specimen" value="specimen-2-form29" className={BUTTON}>
        the MPF over its cap
      </button>{' '}
      or{' '}
      <button type="submit" name="specimen" value="specimen-3-courier" className={BUTTON}>
        the courier invoice
      </button>
      .
    </form>
  );
}

/**
 * The Inbox's one primary pill, `Try a specimen`, empty or not (DESIGN.md 5.1): inline from md up, in the sticky thumb
 * bar on a phone. It is one element either way, so it keeps its place in the DOM and Tab reaches it where it reads.
 */
export function SpecimenPill({ open = false }: { open?: boolean }) {
  return (
    <div
      data-testid="thumb-bar"
      className="max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:z-10 max-md:bg-gradient-to-t max-md:from-canvas max-md:via-canvas/90 max-md:to-transparent max-md:px-4 max-md:pt-6 max-md:pb-[max(16px,env(safe-area-inset-bottom))]"
    >
      <TrySpecimen open={open} className={`${PILL} ${INK} flex h-14 w-full md:inline-flex md:h-13 md:w-auto`}>
        Try a specimen
      </TrySpecimen>
    </div>
  );
}

/**
 * The Inbox title and caption, with the amount at stake only when the engine computed one (R4.3): no notices means
 * nothing was checked, so no figure, not `$0.00`. When a notice overcharges, the figure is the amount in dispute
 * instead (F31 R2).
 */
export function InboxHeading({
  total,
  disputed = null,
  caption,
  action,
  hero = false,
}: {
  total: FigureJson | null;
  disputed?: FigureJson | null;
  caption: string;
  action?: ReactNode;
  hero?: boolean;
}) {
  const shown = disputed ?? total;
  return (
    <div className={hero ? 'flex items-start justify-between gap-6 pt-4 md:pt-6' : 'flex items-start justify-between gap-6'}>
      <div>
        {/* Empty, the stakes hero comes first: the Inbox title and its caption stay for screen readers only. */}
        <h1 tabIndex={-1} className={hero ? 'text-title outline-none' : 'sr-only'}>
          Inbox
        </h1>
        {/* F23: with notices, one line says what the product does (the empty Inbox has its own hero). */}
        {hero ? (
          <p data-testid="inbox-hero" className="mt-2 max-w-xl text-body text-text-secondary">
            Forward or upload a customs notice. Every duty and fee is recomputed in code, and every reply is a cited draft you approve.
          </p>
        ) : null}
        {shown ? (
          <div data-testid="at-stake" role="group" aria-labelledby="at-stake-label" className="mt-6">
            <p id="at-stake-label" className="text-label uppercase text-text-muted">
              {disputed ? 'Overcharge found' : 'Recomputed duty and fees'}
            </p>
            <div className="mt-1">
              <Figure {...shown} size="display" />
            </div>
          </div>
        ) : null}
        <p className={hero ? 'mt-2 text-caption text-text-muted' : 'sr-only'}>{caption}</p>
      </div>
      {action}
    </div>
  );
}

/**
 * The empty Inbox (DESIGN.md 5.1, R4, item 4 "first 10 seconds"): the stake first (the specimen's printed duty against
 * the engine's, StakeHero), then the one call to action in a card with a Magic UI border beam: one headline, one line,
 * one primary pill (`Try a specimen`, which opens that notice) and `Upload a notice` as secondary. On a phone the same
 * pill sits in the sticky thumb bar; it stays first in the DOM, so Tab reaches it right after the header. The specimen
 * card is decorative: hidden and inert. 
 */
export function EmptyInbox({ preview, stake, previewTitle }: { preview: Assessment | null; stake?: SpecimenStake | null; previewTitle?: string }) {
  return (
    <div className="grid grid-cols-1 gap-10 pt-2 pb-6 lg:grid-cols-12 lg:gap-12 lg:pt-4">
      <div className="min-w-0 lg:col-span-7">
        {stake ? <StakeHero stake={stake} /> : null}
        {/* overflow-hidden: the border beam's travelling square would otherwise widen a 390 px page by 4 to 10 px */}
        <div data-testid="cta-card" className="relative mt-8 overflow-hidden rounded-lg bg-surface p-5 shadow-float md:p-6">
          <BorderBeam />
          <div className="flex items-start gap-4">
            <GhostGlyph size={44} />
            <div className="min-w-0">
              <h2 className="text-heading">Exorcise your customs notice</h2>
              <p data-testid="empty-line" className="mt-1 max-w-md text-body text-text-secondary">
                Forward or upload a CBP Form 28, 29 or courier duty invoice. We check every figure and draft a cited reply you approve.
              </p>
            </div>
          </div>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <SpecimenPill open />
            <UploadButton className={`${PILL} ${WHITE} inline-flex h-13`}>
              <UploadIcon />
              Upload a notice
            </UploadButton>
          </div>
          <TryOther className="mt-3">Try a specimen opens this Form 29. No key, no sign-up. Other examples:</TryOther>
        </div>
      </div>
      <div className="min-w-0 lg:col-span-5">
        {preview ? (
          <div aria-hidden="true" inert>
            <SpecimenCard a={preview} title={previewTitle} />
          </div>
        ) : null}
      </div>
    </div>
  );
}
