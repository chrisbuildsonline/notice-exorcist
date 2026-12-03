'use client';

import { useRouter } from 'next/navigation';
import { useId, useState } from 'react';
import type { Flag } from '../lib/assess';
import { checkConfirmValue, fieldKind } from '../lib/confirm-value';

type Post = (url: string, init: RequestInit) => Promise<Response>;
type Value = { path: string; value: string };

/** What a send gives the form. `refresh` means nothing was saved and the page must show what is flagged now. */
export type SendResult =
  | { ok: true }
  | { ok: false; error: string; refresh?: boolean; conflict?: { path: string; label: string; confirmed: string } };

/** The alert for a value confirmed elsewhere: the field, the value as stored there, and what to press. */
export const conflictMessage = (label: string, value: string, title: string) =>
  `${label} was already confirmed as ${value} in another tab or window, so nothing was saved. Check the values below and press ${title} again.`;

/**
 * Confirms the values on the server, all or none. A 409 means nothing was saved: `already_confirmed` (another tab
 * confirmed a different value) and `not_flagged` (the field no longer needs confirming) both say so and ask for a
 * refresh, so the form shows what is still flagged. A double submit of the same values is a 200 on the server.
 */
export async function sendConfirmation(noticeId: string, values: Value[], flags: Flag[], post: Post = fetch, title = 'Confirm values'): Promise<SendResult> {
  let res: Response;
  try {
    res = await post(`/api/notices/${noticeId}/confirm`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ values }),
    });
  } catch {
    return { ok: false, error: 'Could not be saved. Check your connection and try again.' };
  }
  if (res.ok) return { ok: true };
  const body = (await res.json().catch(() => ({}))) as { error?: string; path?: string; confirmed?: { value?: unknown } };
  const label = flags.find((f) => f.path === body.path)?.label;
  if (res.status === 409 && body.error === 'already_confirmed' && body.path && typeof body.confirmed?.value === 'string') {
    const name = label ?? 'This value';
    const confirmed = body.confirmed.value;
    return { ok: false, error: conflictMessage(name, confirmed, title), refresh: true, conflict: { path: body.path, label: name, confirmed } };
  }
  if (res.status === 409 && body.error === 'not_flagged') {
    return { ok: false, error: `${label ?? 'A value'}: this value no longer needs confirming, so nothing was saved. Check the values below and press ${title} again.`, refresh: true };
  }
  const msg = body.error ?? 'Could not be saved.';
  return { ok: false, error: label ? `${label}: ${msg}` : msg };
}

/** After a send: saved refreshes the page; refused shows the error, and refreshes too when the server says so. */
export function afterSend(r: SendResult, router: { refresh: () => void }, setError: (e: string | null) => void) {
  if (r.ok) return router.refresh();
  setError(r.error);
  if (r.refresh) router.refresh();
}

/** The fields whose typed value would be refused, each with what to type instead. Checked before anything is sent. */
export function invalidFields(flags: Flag[], values: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const f of flags) {
    const r = checkConfirmValue(fieldKind(f.path), values[f.path] ?? '');
    if (!r.ok) out[f.path] = r.error;
  }
  return out;
}

/**
 * Flagged fields with what the reader saw, editable. Submitting confirms each value (as typed) on the server,
 * which re-checks the notice with duty-engine. Nothing is calculated from a flagged value before this.
 * After a refused send the page refreshes; the fields still flagged keep what the user typed.
 */
export function ConfirmForm({ noticeId, flags, title = 'Confirm values' }: { noticeId: string; flags: Flag[]; title?: string }) {
  const router = useRouter();
  const id = useId();
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [typed, setTyped] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  async function submit(form: HTMLFormElement) {
    setError(null);
    const data = new FormData(form);
    const values = Object.fromEntries(flags.map((f) => [f.path, String(data.get(f.path) ?? '')]));
    setTyped((t) => ({ ...t, ...values }));
    // Checked here first, so a bad value is named on its own field and nothing is sent.
    const bad = invalidFields(flags, values);
    setFieldErrors(bad);
    const first = flags.find((f) => bad[f.path]);
    if (first) {
      document.getElementById(`${id}-${first.path}`)?.focus();
      return;
    }
    setBusy(true);
    // All or none: one bad value saves nothing.
    const r = await sendConfirmation(noticeId, flags.map((f) => ({ path: f.path, value: values[f.path]! })), flags, fetch, title);
    setBusy(false);
    afterSend(r, router, setError);
  }

  return (
    <ConfirmFields
      id={id}
      flags={flags}
      typed={typed}
      error={error}
      fieldErrors={fieldErrors}
      title={title}
      busy={busy}
      onSubmit={(form) => void submit(form)}
      onFieldChange={(path) => {
        setError(null);
        setFieldErrors((errs) => {
          if (!(path in errs)) return errs;
          const { [path]: _, ...rest } = errs;
          return rest;
        });
      }}
    />
  );
}

/**
 * The form's markup. Each input shows what the user typed last (`typed`), else the value as read. A field the reader
 * did not read (nothing read, or the courier read where the importer belongs) starts empty and is labelled not read;
 * a suggestion is a hint under it, never a value (juror 8: a pre-filled guess looks staged). `id` prefixes the
 * input ids. The alert stays until the next submit or a change to a field.
 */
/** What a field starts with: the value as read, unless nothing was read or the reader took the courier's name. */
const prefill = (f: Flag) => (f.read && !f.note?.startsWith('The reader read the courier') ? f.read : '');

export function ConfirmFields(props: {
  id: string;
  flags: Flag[];
  typed: Record<string, string>;
  error: string | null;
  fieldErrors: Record<string, string>;
  title: string;
  busy: boolean;
  onSubmit?: (form: HTMLFormElement) => void;
  onFieldChange?: (path: string) => void;
}) {
  const { id, flags, typed, error, fieldErrors, title, busy } = props;
  const inputId = (f: Flag) => `${id}-${f.path}`;
  return (
    <form
      aria-label={title}
      noValidate
      className="rounded-md bg-confirm-bg/60 p-4"
      onSubmit={(e) => {
        e.preventDefault();
        props.onSubmit?.(e.currentTarget);
      }}
    >
      <p className="text-body font-medium text-ink">
        <span aria-hidden="true" className="mr-1.5 text-confirm-fg">
          ◐
        </span>
        Check {flags.length === 1 ? 'this value' : `these ${flags.length} values`} against the notice
      </p>
      <p className="mt-1 text-caption text-text-muted">The reader was not sure. Nothing is calculated from them until you confirm.</p>
      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
        {/* The label is the value's plain name; where it was read is the input's description (DESIGN.md 4). */}
        {flags.map((f) => {
          const bad = fieldErrors[f.path];
          const numeric = fieldKind(f.path) !== 'text';
          return (
            <div key={f.path}>
              <label htmlFor={inputId(f)} className="block text-body font-medium text-ink">
                {f.label}
                {prefill(f) ? null : <span className="ml-1.5 text-caption font-normal text-text-muted">· not read</span>}
              </label>
              <input
                id={inputId(f)}
                name={f.path}
                defaultValue={typed[f.path] ?? prefill(f)}
                autoComplete="off"
                inputMode={numeric ? 'decimal' : undefined}
                aria-invalid={bad ? true : undefined}
                aria-describedby={bad ? `${inputId(f)}-error ${inputId(f)}-hint` : `${inputId(f)}-hint`}
                onChange={() => props.onFieldChange?.(f.path)}
                className={`mt-1 block h-11 w-full rounded-sm bg-surface px-3 font-mono text-mono text-ink shadow-float ${bad ? 'outline outline-2 outline-haunt-edge' : ''}`}
              />
              {bad ? (
                <p id={`${inputId(f)}-error`} data-testid="field-error" className="mt-1 text-caption text-ink">
                  <span aria-hidden="true" className="mr-1 font-semibold text-haunt-fg">
                    !
                  </span>
                  {bad}
                </p>
              ) : null}
              <p id={`${inputId(f)}-hint`} className="mt-1 text-caption text-text-muted">
                {[f.note, f.suggestion ? `Usually “${f.suggestion}”.` : null, prefill(f) ? `${f.note ? 'read' : 'Read'} from ${f.source}` : null].filter(Boolean).join(' · ')}
              </p>
            </div>
          );
        })}
      </div>
      {error ? (
        <p role="alert" className="mt-3 text-caption text-ink">
          <span aria-hidden="true" className="mr-1 font-semibold text-haunt-fg">
            !
          </span>
          {error}
        </p>
      ) : null}
      <button
        type="submit"
        disabled={busy}
        className="mt-4 inline-flex h-11 items-center justify-center rounded-full bg-surface px-5 text-body font-medium text-ink shadow-float transition duration-120 ease-out hover:shadow-raised active:scale-[.98] disabled:opacity-60"
      >
        {busy ? 'Checking…' : title}
      </button>
    </form>
  );
}
