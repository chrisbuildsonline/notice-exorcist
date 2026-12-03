import { CopyButton, RefreshWhileReading, UploadButton } from '../components/ClientBits';
import { Dropzone } from '../components/Dropzone';
import { EmptyInbox, InboxHeading, PILL, SpecimenPill, TryOther, UploadIcon, WHITE } from '../components/EmptyInbox';
import { GhostGlyph } from '../components/GhostGlyph';
import { Haunt } from '../components/Haunt';
import { HowItWorks } from '../components/HowItWorks';
import { InboxRow } from '../components/InboxRow';
import { Page } from '../components/Page';
import { SoundToggle } from '../components/SoundToggle';
import { approvedNotices } from '../lib/approval';
import { confirmationsFor } from '../lib/confirm';
import { inboxToken } from '../lib/db';
import { inboxCaption, specimenPreview, specimenStake, specimenTitle, totalAtStake, totalDisputed } from '../lib/inbox';
import { listNotices } from '../lib/intake';
import { noticeView } from '../lib/notice-view';
import { hostedDemo } from '../lib/reading';
import { inboxFog } from '../lib/states';
import { currentVisitor } from '../lib/visitor';

export const dynamic = 'force-dynamic';

export default async function InboxPage() {
  // F29: this browser's notices and the owner notices (forwarded email), never another visitor's.
  const views = listNotices(await currentVisitor()).map((row) => noticeView(row, confirmationsFor(row.id)));
  const empty = views.length === 0;
  const total = totalAtStake(views);
  const disputed = totalDisputed(views);
  const preview = empty ? await specimenPreview() : null;
  const stake = empty ? await specimenStake() : null;
  const address = `notices+${inboxToken()}@${process.env.INBOUND_DOMAIN || 'in.noticeexorcist.app'}`;

  // An approved reply exorcises its notice: the inbox shows it lit and at peace, not haunted.
  const exorcised = await approvedNotices(views.map((v) => v.id));
  const fog = inboxFog(views.map((v) => (exorcised.has(v.id) ? 'at_peace' : (v.assessment?.status.kind ?? (v.status === 'failed' ? 'failed' : 'reading')))));

  return (
    <div className="mx-auto max-w-[1200px] px-4 pb-32 md:px-8 md:pb-16">
      <Haunt level={fog} />
      <header className="flex h-16 items-center justify-between">
        <span className="flex items-center gap-2 text-body font-semibold tracking-tight">
          <GhostGlyph size={24} />
          Notice Exorcist
        </span>
        <SoundToggle />
      </header>

      <Page>
        {/* Empty: the hero holds the one pill and Upload as secondary, so the header carries no action (R4.2). With
            notices the header holds the same pair (F19): Upload a notice secondary, Try a specimen the one pill, which
            moves to the thumb bar on a phone, where Upload a notice sits at the top of the Notices card (F28). */}
        <InboxHeading
          total={total}
          disputed={disputed}
          caption={inboxCaption(views, exorcised)}
          hero={!empty}
          action={
            empty ? null : (
              <div className="flex shrink-0 items-center gap-3">
                <UploadButton className={`${PILL} ${WHITE} hidden h-13 md:inline-flex`}>
                  <UploadIcon />
                  Upload a notice
                </UploadButton>
                <SpecimenPill open />
              </div>
            )
          }
        />

        <div className={`grid grid-cols-1 gap-4 md:gap-6 lg:grid-cols-12 ${empty ? 'mt-2 md:mt-4' : 'mt-8 md:mt-12'}`}>
          {/* Empty: the hero sits straight on the séance canvas, no card under it (DESIGN.md 3.2). */}
          <section
            aria-labelledby="notices-label"
            className={`rounded-lg p-5 md:p-6 ${empty ? 'seance-hero lg:col-span-12' : 'bg-surface shadow-float lg:col-span-8'}`}
          >
            <div className="flex items-center justify-between gap-3">
              <p id="notices-label" className={empty ? 'sr-only' : 'text-label uppercase text-text-muted'}>
                Notices
              </p>
              {/* F28: on a phone the header has no Upload, so the card carries it, secondary, with the same picker. */}
              {empty ? null : (
                <UploadButton className={`${PILL} ${WHITE} inline-flex h-11 md:hidden`}>
                  <UploadIcon />
                  Upload a notice
                </UploadButton>
              )}
            </div>
            {empty ? (
              <EmptyInbox preview={preview} stake={stake} previewTitle={specimenTitle()} />
            ) : (
              <>
                <ul className="mt-3 divide-y divide-line">
                  {views.map((v) => (
                    <InboxRow key={v.id} v={v} exorcised={exorcised.has(v.id)} />
                  ))}
                </ul>
                <TryOther className="mt-4">Try a specimen files the Section 301 Form 29. Other examples:</TryOther>
              </>
            )}
          </section>

          {/* Empty: under the hero, three cards say how it works (Magic UI magic-card, blur-fade), beside Add a notice. */}
          {empty ? <HowItWorks /> : null}

          <section aria-labelledby="add-label" className="rounded-lg bg-surface p-5 shadow-float md:p-6 lg:col-span-4 lg:self-start">
            <h2 id="add-label" className="text-heading">
              Add a notice
            </h2>
            <div className="mt-4">
              <Dropzone />
            </div>
            {/* The hosted demo has no mail server for this address, so it is not offered there. */}
            {hostedDemo() ? null : (
              <>
                <p className="mt-6 text-caption text-text-muted">Or forward the email to</p>
                <div className="mt-1 flex items-center gap-2">
                  <code className="min-w-0 flex-1 truncate font-mono text-mono text-ink">{address}</code>
                  <CopyButton text={address} />
                </div>
              </>
            )}
          </section>
        </div>
      </Page>

      <RefreshWhileReading active={views.some((v) => v.status === 'reading')} />
    </div>
  );
}
