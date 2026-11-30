'use client';

import { useRouter } from 'next/navigation';
import { useId, useState } from 'react';
import type { Flag } from '../lib/assess';
import { checkConfirmValue, fieldKind } from '../lib/confirm-value';

type Post = (url: string, init: RequestInit) => Promise<Response>;
type Value = { path: string; value: string };

/**
 * Confirms the values on the server, all or none. A 409 `not_flagged` means a value was confirmed already (another tab,
 * a double submit): it is on the server, so this counts as saved and the page refreshes to what is still flagged.
 */
export async function sendConfirmation(noticeId: string, values: Value[], flags: Flag[], post: Post = fetch): Promise<{ ok: true } | { ok: false; error: string }> {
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
  const body = (await res.json().catch(() => ({}))) as { error?: string; path?: string };
  if (res.status === 409 && body.error === 'not_flagged') return { ok: true };
  const label = flags.find((f) => f.path === body.path)?.label;
  const msg = body.error ?? 'Could not be saved.';
  return { ok: false, error: label ? `${label}: ${msg}` : msg };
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
 */
export function ConfirmForm({ noticeId, flags, title = 'Confirm values' }: { noticeId: string; flags: Flag[]; title?: string }) {
  const router = useRouter();
  const id = useId();
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const inputId = (f: Flag) => `${id}-${f.path}`;

  async function submit(form: HTMLFormElement) {
    setError(null);
    const data = new FormData(form);
    const values = Object.fromEntries(flags.map((f) => [f.path, String(data.get(f.path) ?? '')]));
    // Checked here first, so a bad value is named on its own field and nothing is sent.
    const bad = invalidFields(flags, values);
    setFieldErrors(bad);
    const first = flags.find((f) => bad[f.path]);
    if (first) {
      document.getElementById(inputId(first))?.focus();
      return;
    }
    setBusy(true);
    // All or none: one bad value saves nothing.
    const r = await sendConfirmation(noticeId, flags.map((f) => ({ path: f.path, value: values[f.path]! })), flags);
    setBusy(false);
    if (!r.ok) return setError(r.error);
    router.refresh();
  }

  return (
    <form
      aria-label={title}
      noValidate
      className="rounded-md bg-confirm-bg/60 p-4"
      onSubmit={(e) => {
        e.preventDefault();
        void submit(e.currentTarget);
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
              </label>
              <input
                id={inputId(f)}
                name={f.path}
                defaultValue={f.read ?? ''}
                autoComplete="off"
                inputMode={numeric ? 'decimal' : undefined}
                aria-invalid={bad ? true : undefined}
                aria-describedby={bad ? `${inputId(f)}-error ${inputId(f)}-hint` : `${inputId(f)}-hint`}
                onChange={() => {
                  if (bad) setFieldErrors(({ [f.path]: _, ...rest }) => rest);
                }}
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
                {f.note ? `${f.note} · read from ${f.source}` : `Read from ${f.source}`}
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
