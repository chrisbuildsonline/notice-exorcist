'use client';

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { DraftView } from '../lib/draft';
import { type Ritual, type RitualRun, runRitual } from '../lib/ritual';
import { ritualCues, scheduleCues, sound } from '../lib/sound';
import { ApprovalCard, ApprovalCheck, type Exported, ExportPill, exportedFile } from './ApprovalCard';
import type { Skipped } from '../lib/draft-builder';
import { DraftEditor } from './DraftEditor';
import { Haunt } from './Haunt';
import { NoticeRitual, type RitualPhase } from './NoticeRitual';
import { SkippedNote } from './SkippedNote';
import { StatusPill } from './StatusPill';
import { Toast, type ToastMessage } from './Toast';
import { revealGently, useReducedMotion } from './useReducedMotion';

const CLEARED = { text: 'Approval cleared', detail: 'You edited the draft. Read it again and tick the box to approve the new text.', persistent: true };

/** The filename the server names in Content-Disposition. */
const filenameOf = (res: Response) => /filename="([^"]+)"/.exec(res.headers.get('content-disposition') ?? '')?.[1] ?? 'notice-reply.pdf';

const PHONE = '(max-width: 767px)';
function onPhoneChange(onChange: () => void) {
  const mq = window.matchMedia(PHONE);
  mq.addEventListener('change', onChange);
  return () => mq.removeEventListener('change', onChange);
}
/** Under 768 px; follows resizing. The server renders the desktop layout, whose approval box sits in the side card. */
const usePhone = () => useSyncExternalStore(onPhoneChange, () => window.matchMedia(PHONE).matches, () => false);

/**
 * The Exorcise screen below the back link: the title and draft state with the one primary pill (`Export PDF`),
 * the draft on paper, and the approval card. On phone the checkbox row and the pill move to a sticky bottom stack.
 *
 * Approval comes from the server: the page loads it from the stored record and only a tick that the server
 * accepts for the current full hash sets it. Any keystroke in the draft clears it, here and on the server.
 */
export function DraftWorkspace({
  initial,
  subtitle,
  skipped = [],
  notice,
}: {
  initial: DraftView;
  subtitle: string;
  skipped?: Skipped[];
  /** The notice the ritual plays on (DESIGN.md 3.3), with its title. */
  notice?: { ritual: Ritual; title: string };
}) {
  const [draft, setDraft] = useState(initial);
  const [ticking, setTicking] = useState(false);
  const [exporting, setExporting] = useState(false);
  // The last PDF made, bound to the hash of its text: the status shows only while that exact text is approved.
  const [lastExport, setLastExport] = useState<Exported | null>(initial.exported ? { hash: initial.hash, ...initial.exported } : null);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  // Bumped when the server accepts an approval: each one sends out the exorcism ring once (DESIGN.md 3.1).
  const [exorcisms, setExorcisms] = useState(0);
  // The paragraph an edit toast follows in the DOM, so its Dismiss is the next Tab stop from there; else it is last.
  const [toastAt, setToastAt] = useState<number | null>(null);
  // Bumped by every edit and every untick, so an approval answered after one is not applied.
  const generation = useRef(0);
  // The save in flight, if any (F23): a tick waits for it instead of racing it.
  const saving = useRef<Promise<DraftView | null> | null>(null);
  const waitingForSave = useRef(false);
  const onSaving = (p: Promise<DraftView | null>) => {
    saving.current = p;
    void p.finally(() => {
      if (saving.current === p) saving.current = null;
    });
  };
  const approved = draft.state === 'approved' && !ticking;
  // What the screen shows now, for callbacks that finish after a later render (a save, an approval).
  const shown = useRef({ approvedOrTicking: false });
  shown.current.approvedOrTicking = draft.state === 'approved' || ticking;

  // F22 (DESIGN.md 3.3): the ritual on the notice after an accepted approval. `done` when it is not playing.
  const reduced = useReducedMotion();
  const phone = usePhone();
  const [run, setRun] = useState<RitualRun>('done');
  const cancelRun = useRef<() => void>(() => {});
  // F28: the ritual's sounds, timed from the same constants. sound.cue does nothing while sound is off.
  const cancelCues = useRef<() => void>(() => {});
  const card = useRef<HTMLDivElement>(null);
  useEffect(
    () => () => {
      cancelRun.current();
      cancelCues.current();
    },
    [],
  );
  const phase: RitualPhase = !approved ? 'haunted' : run === 'done' ? 'settled' : run;
  const played = useRef(false);
  // Phone: the sticky bar offers the approval only once the draft has come into view, so nobody approves unread text.
  const [draftSeen, setDraftSeen] = useState(false);
  useEffect(() => {
    if (draftSeen) return;
    const check = () => {
      const el = document.querySelector('section[aria-label="Reply draft"]');
      if (el && el.getBoundingClientRect().top < window.innerHeight) setDraftSeen(true);
    };
    check();
    window.addEventListener('scroll', check, { passive: true });
    return () => window.removeEventListener('scroll', check);
  }, [draftSeen]);
  // Phone: once the moment settles, its summary ("Total off by …") is brought into view above the returning bar.
  useEffect(() => {
    if (run !== 'done' || !played.current || !card.current || !window.matchMedia('(max-width: 767px)').matches) return;
    played.current = false;
    card.current.querySelector<HTMLElement>('[role=status]')?.scrollIntoView({ block: 'center', behavior: reduced ? 'auto' : 'smooth' });
  }, [run, reduced]);
  function startRitual() {
    cancelRun.current();
    cancelCues.current();
    if (!notice) return;
    cancelRun.current = runRitual(notice.ritual.count, notice.ritual.sealed, reduced, setRun);
    cancelCues.current = scheduleCues(ritualCues(notice.ritual, reduced), (k) => sound.cue(k));
    // Phone: the card is taller than the screen, so the first seal is brought to the middle, clear of the bar,
    // which hides while the moment plays. Wider screens keep the gentle reveal of the whole card.
    const seal = card.current?.querySelector<HTMLElement>('[data-seal]');
    if (seal && window.matchMedia('(max-width: 767px)').matches) seal.scrollIntoView({ block: 'center', behavior: reduced ? 'auto' : 'smooth' });
    else if (card.current) revealGently(card.current, reduced);
    played.current = true;
  }
  function stopRitual() {
    cancelRun.current();
    cancelCues.current();
    setRun('done');
  }

  const say = (m: Omit<ToastMessage, 'id'>, at: number | null = null) => {
    setToastAt(at);
    setToast({ ...m, id: Date.now() });
  };
  const dismiss = useCallback(() => {
    // Dismissed from the keyboard: back to the paragraph being edited, not to the top of the page.
    if (toastAt !== null && document.activeElement?.closest('[role=status]'))
      document.querySelector<HTMLElement>(`[role=textbox][aria-label="Paragraph ${toastAt + 1}"]`)?.focus();
    setToast(null);
  }, [toastAt]);

  function withdraw() {
    generation.current += 1;
    stopRitual();
    setTicking(false);
    setDraft((d) => ({ ...d, state: 'draft' }));
    void fetch(`/api/drafts/${draft.id}/approve`, { method: 'DELETE' }).catch(() => null);
  }

  async function approve() {
    const at = ++generation.current;
    setTicking(true);
    // F23: a tick that lands while an edit is still saving waits for the save, then approves the saved text. Sending
    // the old hash would race the save (a 409, or an approval the save then clears).
    let hash = draft.hash;
    const pending = saving.current;
    if (pending) {
      waitingForSave.current = true;
      const saved = await pending;
      waitingForSave.current = false;
      if (at !== generation.current) return;
      if (!saved) {
        setTicking(false);
        return say({ text: 'Not approved', detail: 'The last edit was not saved. Fix it, then approve.', persistent: true });
      }
      hash = saved.hash;
    }
    const res = await fetch(`/api/drafts/${draft.id}/approve`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ hash }),
    }).catch(() => null);
    // Read the body before clearing `ticking`: clearing it first rendered the box unticked until the body arrived.
    const approved = res?.ok ? ((await res.json().catch(() => null)) as DraftView | null) : null;
    if (at !== generation.current) return; // edited or unticked meanwhile: that already withdrew it
    setTicking(false);
    if (approved) {
      setExorcisms((n) => n + 1);
      setDraft(approved);
      // the approval is what the screen shows now: an older "not approved" or "changed" note is stale
      setToast(null);
      return startRitual();
    }
    if (res?.status === 409) {
      const now = await fetch(`/api/drafts/${draft.id}`).catch(() => null);
      if (now?.ok) setDraft((await now.json()) as DraftView);
      return say({ text: 'The draft changed', detail: 'It was edited before the approval reached the server. Read it again, then approve.', persistent: true });
    }
    say({ text: 'Not approved', detail: 'The approval could not be saved. Try again.', persistent: true });
  }

  function onEdit(i: number) {
    if (!shown.current.approvedOrTicking) return;
    withdraw();
    say(CLEARED, i);
  }

  /**
   * A save always clears the stored approval (PUT does). If the box was ticked meanwhile, say so, unless that tick is
   * waiting for this very save to approve the saved text.
   */
  function onSaved(v: DraftView, i: number) {
    if (shown.current.approvedOrTicking && !waitingForSave.current) {
      generation.current += 1;
      stopRitual();
      setTicking(false);
      say(CLEARED, i);
    }
    setDraft(v);
  }

  // A double click starts one export, not two (state updates only land on the next render).
  const exportBusy = useRef(false);
  async function exportPdf() {
    if (exportBusy.current) return;
    exportBusy.current = true;
    setExporting(true);
    try {
      const res = await fetch(`/api/drafts/${draft.id}/export`, { method: 'POST' }).catch(() => null);
      if (!res?.ok) {
        if (res?.status === 403) setDraft((d) => ({ ...d, state: 'draft' }));
        return say({ text: 'Not exported', detail: res?.status === 403 ? 'The server has no approval for this exact text. Approve it again.' : 'The PDF could not be made. Try again.', persistent: true });
      }
      const file = filenameOf(res);
      const url = URL.createObjectURL(await res.blob());
      const a = Object.assign(document.createElement('a'), { href: url, download: file });
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      setLastExport({ hash: draft.hash, file, at: res.headers.get('x-exported-at') ?? new Date().toISOString() });
      setToast(null);
    } finally {
      exportBusy.current = false;
      setExporting(false);
    }
  }

  // While a tick is on its way to the server, a second click does nothing (F23: no approve/withdraw race).
  const check = {
    checked: draft.state === 'approved' || ticking,
    busy: ticking,
    ring: exorcisms,
    onChange: (on: boolean) => {
      if (ticking) return;
      if (on) void approve();
      else withdraw();
    },
  };
  const pill = { approved, exporting, exported: exportedFile(approved, draft.hash, lastExport), onExport: () => void exportPdf() };
  const toastNode = <Toast message={toast} onDismiss={dismiss} />;

  return (
    <>
      {/* The draft is still haunted; the approved reply lifts the mist, once the ritual's ghost lets go of the paper. */}
      <Haunt level={0.6} exorcised={approved && run !== 'playing'} />
      <div className="mt-2 flex flex-col gap-4 md:flex-row md:items-start md:justify-between md:gap-6">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <h1 tabIndex={-1} className="text-title outline-none">
              Exorcise the notice
            </h1>
            <span data-testid="draft-state">
              <StatusPill draft={draft.state} />
            </span>
          </div>
          <p className="mt-2 font-mono text-mono text-text-muted">{subtitle}</p>
          <SkippedNote skipped={skipped} />
        </div>
        <ExportPill {...pill} variant="header" className="hidden shrink-0 md:flex md:flex-col md:items-end" />
      </div>

      <div className="mt-8 grid grid-cols-1 gap-4 md:mt-12 md:gap-6 lg:grid-cols-12 lg:items-start">
        <div className="flex flex-col gap-4 md:gap-6 lg:col-span-8">
          {notice ? (
            <div ref={card}>
              <NoticeRitual ritual={notice.ritual} title={notice.title} phase={phase} />
            </div>
          ) : null}
          <DraftEditor draft={draft} onSaved={onSaved} onSaving={onSaving} onEdit={onEdit} after={toastAt === null ? undefined : { index: toastAt, node: toastNode }} />
        </div>
        <aside aria-label="About this draft" className="lg:sticky lg:top-6 lg:col-span-4">
          <ApprovalCard draft={draft} check={check} showCheck={!phone} />
        </aside>
      </div>

      <div
        data-testid="thumb-bar"
        className={`fixed inset-x-0 bottom-0 z-20 bg-gradient-to-t from-canvas from-85% to-transparent px-4 pt-6 pb-[max(12px,env(safe-area-inset-bottom))] md:hidden ${approved && run !== 'done' ? 'invisible' : ''}`}
      >
        {!phone ? null : draftSeen || approved ? (
          <ApprovalCheck {...check} draft={draft} variant="bar" />
        ) : (
          <button
            type="button"
            className="flex h-12 w-full items-center justify-center rounded-full bg-surface text-body font-medium text-ink shadow-float"
            onClick={() => document.querySelector('section[aria-label="Reply draft"]')?.scrollIntoView({ block: 'start', behavior: reduced ? 'auto' : 'smooth' })}
          >
            Read the draft to approve it
          </button>
        )}
        <ExportPill {...pill} variant="bar" className="mt-2" />
      </div>

      {toastAt === null ? toastNode : null}
    </>
  );
}
