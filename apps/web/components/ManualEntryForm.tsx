'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { type ManualInput, type ManualLineInput, MAX_LINES, manualErrors } from '../lib/manual-entry';

// F27: the user types in a notice no model could read. Values are posted as typed; the server checks them with the
// same function (manualErrors) and duty-engine recomputes every duty and fee. Nothing here formats or computes a value.

type Line = ManualLineInput & { key: number };

const PILL = 'items-center justify-center gap-2 rounded-full px-6 text-body font-medium';
const SECONDARY = `${PILL} inline-flex h-11 bg-surface text-text-secondary shadow-float transition duration-120 hover:bg-surface-muted active:scale-[.98] disabled:cursor-not-allowed disabled:bg-disabled-bg disabled:text-disabled-fg disabled:shadow-none`;
const INPUT = 'mt-1 block h-11 w-full min-w-0 rounded-sm bg-surface px-3 text-body text-ink shadow-float';
const SAVE_ERROR = 'Could not save. Check the connection and press Check these figures again.';
const SERVER_FIELD_ERROR = 'This value was not accepted. Check it against the notice.';

const KINDS = [
  { value: 'cbp_form_29', label: 'CBP Form 29, Notice of Action' },
  { value: 'courier_duty_invoice', label: 'Courier duty invoice' },
] as const;

const LINE_FIELDS: { k: keyof ManualLineInput; label: string; hint?: string; money?: boolean; mono?: boolean; wide?: boolean }[] = [
  { k: 'description', label: 'Description of the goods', wide: true },
  { k: 'hts', label: 'HTS code', hint: 'As printed, like 6109.10.00.12', mono: true },
  { k: 'value', label: 'Value of the goods', money: true, mono: true },
  { k: 'rateText', label: 'Duty rate as printed', hint: 'For example 16.5%', mono: true },
  { k: 'duty', label: 'Duty amount as printed', money: true, mono: true },
];

const emptyLine = (key: number): Line => ({ key, description: '', hts: '', value: '', rateText: '', duty: '' });

const fid = (field: string) => `f-${field}`;
const eid = (field: string) => `err-${field}`;
const hid = (field: string) => `hint-${field}`;

/** Errors after line `removed` is taken out: its own go, the later lines move up one. */
function shiftErrors(errors: Record<string, string>, removed: number): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [f, e] of Object.entries(errors)) {
    const m = /^lines\[(\d+)\]\.(.+)$/.exec(f);
    // a line index, not a figure
    const i = m ? Number(m[1]) : -1;
    if (!m) out[f] = e;
    else if (i < removed) out[f] = e;
    else if (i > removed) out[`lines[${i - 1}].${m[2]}`] = e;
  }
  return out;
}

function ErrorText({ field, error }: { field: string; error: string | undefined }) {
  if (!error) return null;
  return (
    <p id={eid(field)} data-testid="field-error" className="mt-1 text-caption text-ink">
      <span aria-hidden="true" className="mr-1 font-semibold text-haunt-fg">
        !
      </span>
      {error}
    </p>
  );
}

export function ManualEntryForm({ noticeId }: { noticeId: string }) {
  const router = useRouter();
  const [kind, setKind] = useState<string | null>(null);
  const [entryNumber, setEntryNumber] = useState('');
  const [lines, setLines] = useState<Line[]>([emptyLine(0)]);
  const [mpf, setMpf] = useState('');
  const [hmf, setHmf] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [alert, setAlert] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const nextKey = useRef(1);
  const inFlight = useRef(false);
  const refs = useRef<Record<string, HTMLInputElement | null>>({});
  const pendingFocus = useRef<string | null>(null);

  // Focus moves after the render that adds, removes or marks a field.
  useEffect(() => {
    if (!pendingFocus.current) return;
    refs.current[pendingFocus.current]?.focus();
    pendingFocus.current = null;
  });

  const clear = (field: string) => {
    if (errors[field]) setErrors(({ [field]: _, ...rest }) => rest);
  };

  const values = (): ManualInput => ({
    kind,
    entryNumber,
    lines: lines.map(({ description, hts, value, rateText, duty }) => ({ description, hts, value, rateText, duty })),
    mpf: mpf === '' ? null : mpf,
    hmf: hmf === '' ? null : hmf,
  });

  function addLine() {
    if (lines.length >= MAX_LINES) return;
    pendingFocus.current = `lines[${lines.length}].description`;
    setLines((ls) => [...ls, emptyLine(nextKey.current++)]);
  }

  function removeLine(i: number) {
    pendingFocus.current = `lines[${i - 1}].description`;
    setLines((ls) => ls.filter((_, j) => j !== i));
    setErrors((es) => shiftErrors(es, i));
  }

  function setLine(i: number, k: keyof ManualLineInput, v: string) {
    clear(`lines[${i}].${k}`);
    setLines((ls) => ls.map((l, j) => (j === i ? { ...l, [k]: v } : l)));
  }

  async function submit() {
    if (inFlight.current) return;
    setAlert(null);
    const body = values();
    const bad = manualErrors(body);
    setErrors(Object.fromEntries(bad.map((e) => [e.field, e.error])));
    if (bad.length) {
      // the first bad field in page order; nothing is posted
      refs.current[bad[0]!.field]?.focus();
      return;
    }
    inFlight.current = true;
    setBusy(true);
    let res: Response | null = null;
    try {
      res = await fetch(`/api/notices/${noticeId}/manual`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    } catch {
      res = null;
    }
    if (res && (res.status === 200 || res.status === 409)) {
      router.push(`/notices/${noticeId}`);
      router.refresh();
      return;
    }
    inFlight.current = false;
    setBusy(false);
    if (res && res.status === 400) {
      const field = ((await res.json().catch(() => ({}))) as { field?: unknown }).field;
      if (typeof field === 'string' && field in refs.current && refs.current[field]) {
        setErrors({ [field]: SERVER_FIELD_ERROR });
        pendingFocus.current = field;
        return;
      }
    }
    setAlert(SAVE_ERROR);
  }

  const described = (field: string, hint?: boolean) => [errors[field] ? eid(field) : null, hint ? hid(field) : null].filter(Boolean).join(' ') || undefined;
  const invalid = (field: string) => (errors[field] ? true : undefined);
  const full = lines.length >= MAX_LINES;

  return (
    <form
      noValidate
      aria-label="Type in the notice"
      className="mt-6 space-y-4 md:mt-8 md:space-y-6"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <fieldset className="min-w-0 rounded-lg bg-surface p-5 shadow-float md:p-6">
        <legend className="float-left mb-3 w-full text-body font-semibold text-ink">Notice kind</legend>
        <div className="clear-both flex flex-col gap-2 sm:flex-row sm:gap-6">
          {KINDS.map((k, i) => (
            <label key={k.value} className="flex min-h-11 cursor-pointer items-center gap-3 text-body text-ink">
              <input
                ref={(el) => {
                  if (i === 0) refs.current.kind = el;
                }}
                type="radio"
                name="kind"
                value={k.value}
                checked={kind === k.value}
                aria-invalid={invalid('kind')}
                aria-describedby={described('kind')}
                onChange={() => {
                  clear('kind');
                  setKind(k.value);
                }}
                className="size-5 shrink-0 accent-ink"
              />
              <span>{k.label}</span>
            </label>
          ))}
        </div>
        <ErrorText field="kind" error={errors.kind} />
      </fieldset>

      <div className="rounded-lg bg-surface p-5 shadow-float md:p-6">
        <label htmlFor={fid('entryNumber')} className="block text-body font-medium text-ink">
          Entry number
        </label>
        <input
          ref={(el) => {
            refs.current.entryNumber = el;
          }}
          id={fid('entryNumber')}
          name="entryNumber"
          value={entryNumber}
          autoComplete="off"
          aria-invalid={invalid('entryNumber')}
          aria-describedby={described('entryNumber')}
          onChange={(e) => {
            clear('entryNumber');
            setEntryNumber(e.target.value);
          }}
          className={`${INPUT} font-mono text-mono md:max-w-sm ${errors.entryNumber ? 'outline outline-2 outline-haunt-edge' : ''}`}
        />
        <ErrorText field="entryNumber" error={errors.entryNumber} />
      </div>

      {lines.map((l, i) => (
        <fieldset key={l.key} className="min-w-0 rounded-lg bg-surface p-5 shadow-float md:p-6">
          <legend className="float-left mb-3 w-full text-body font-semibold text-ink">{`Line ${i + 1}`}</legend>
          <div className="clear-both grid grid-cols-1 gap-3 md:grid-cols-2 md:gap-4">
            {LINE_FIELDS.map((f) => {
              const field = `lines[${i}].${f.k}`;
              return (
                <div key={f.k} className={`min-w-0 ${f.wide ? 'md:col-span-2' : ''}`}>
                  <label htmlFor={fid(field)} className="block text-body font-medium text-ink">
                    {f.label}
                  </label>
                  <input
                    ref={(el) => {
                      refs.current[field] = el;
                    }}
                    id={fid(field)}
                    name={field}
                    value={l[f.k]}
                    autoComplete="off"
                    inputMode={f.money ? 'decimal' : undefined}
                    aria-invalid={invalid(field)}
                    aria-describedby={described(field, !!f.hint)}
                    onChange={(e) => setLine(i, f.k, e.target.value)}
                    className={`${INPUT} ${f.mono ? 'font-mono text-mono' : ''} ${errors[field] ? 'outline outline-2 outline-haunt-edge' : ''}`}
                  />
                  <ErrorText field={field} error={errors[field]} />
                  {f.hint ? (
                    <p id={hid(field)} className="mt-1 text-caption text-text-muted">
                      {f.hint}
                    </p>
                  ) : null}
                </div>
              );
            })}
          </div>
          {i > 0 ? (
            <div className="mt-4">
              <button type="button" onClick={() => removeLine(i)} className={SECONDARY}>
                {`Remove line ${i + 1}`}
              </button>
            </div>
          ) : null}
        </fieldset>
      ))}

      <div>
        <button type="button" onClick={addLine} disabled={full} aria-describedby={full ? 'lines-max' : undefined} className={SECONDARY}>
          Add a line
        </button>
        {full ? (
          <p id="lines-max" className="mt-2 text-caption text-text-muted">
            {`${MAX_LINES} lines is the most a notice can have here.`}
          </p>
        ) : null}
      </div>

      <fieldset className="min-w-0 rounded-lg bg-surface p-5 shadow-float md:p-6">
        <legend className="float-left mb-1 w-full text-body font-semibold text-ink">Fees as printed</legend>
        <p className="clear-both mb-3 text-caption text-text-muted">Leave a fee empty when the notice does not print it.</p>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 md:gap-4">
          {(
            [
              ['mpf', 'MPF amount as printed (optional)', mpf, setMpf],
              ['hmf', 'HMF amount as printed (optional)', hmf, setHmf],
            ] as const
          ).map(([field, label, value, set]) => (
            <div key={field} className="min-w-0">
              <label htmlFor={fid(field)} className="block text-body font-medium text-ink">
                {label}
              </label>
              <input
                ref={(el) => {
                  refs.current[field] = el;
                }}
                id={fid(field)}
                name={field}
                value={value}
                autoComplete="off"
                inputMode="decimal"
                aria-invalid={invalid(field)}
                aria-describedby={described(field)}
                onChange={(e) => {
                  clear(field);
                  set(e.target.value);
                }}
                className={`${INPUT} font-mono text-mono ${errors[field] ? 'outline outline-2 outline-haunt-edge' : ''}`}
              />
              <ErrorText field={field} error={errors[field]} />
            </div>
          ))}
        </div>
      </fieldset>

      {alert ? (
        <p role="alert" className="text-caption text-ink">
          <span aria-hidden="true" className="mr-1 font-semibold text-haunt-fg">
            !
          </span>
          {alert}
        </p>
      ) : null}

      <button
        type="submit"
        disabled={busy}
        className={`${PILL} flex h-14 w-full bg-ink text-white shadow-pill transition duration-120 hover:-translate-y-px hover:bg-ink-hover active:scale-[.98] disabled:cursor-wait disabled:opacity-60 md:inline-flex md:h-13 md:w-auto`}
      >
        Check these figures
      </button>
    </form>
  );
}
