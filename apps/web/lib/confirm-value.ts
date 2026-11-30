/** What a confirm field holds: a money amount, a plain number (a quantity) or text as printed. */
export type FieldKind = 'money' | 'decimal' | 'text';

export type Checked = { ok: true; value: string } | { ok: false; error: string };

/** The kind of the field at a notice-extract path (`lines[0].dutyStated`). Shared by the form and the server. */
export function fieldKind(path: string): FieldKind {
  if (/^lines\[\d+\]\.(value|dutyStated)$|^(fees|statedTotals)\[\d+\]\.stated$/.test(path)) return 'money';
  if (/^lines\[\d+\]\.quantity$/.test(path)) return 'decimal';
  return 'text';
}

const MONEY_ERROR = 'Enter an amount like 44.50: digits, 0 or more.';
const DECIMAL_ERROR = 'Enter a number like 320: digits, 0 or more.';

/**
 * Checks what the user typed for a flagged field. An amount may carry a $ and comma grouping and is stored with two
 * decimals ("44.5" becomes "44.50"); it is never negative. A quantity is digits with an optional decimal part.
 */
export function checkConfirmValue(kind: FieldKind, raw: string): Checked {
  const s = raw.trim();
  if (kind === 'money') {
    const m = /^\$?\s*(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?$/.exec(s);
    if (!m) return { ok: false, error: MONEY_ERROR };
    return { ok: true, value: `${m[1]!.replace(/,/g, '')}.${(m[2] ?? '').padEnd(2, '0')}` };
  }
  if (kind === 'decimal') return /^\d+(\.\d+)?$/.test(s) ? { ok: true, value: s } : { ok: false, error: DECIMAL_ERROR };
  if (!s) return { ok: false, error: 'Enter the value as it is printed on the notice.' };
  if (s.length > 200) return { ok: false, error: 'That is longer than anything on the notice (200 characters at most).' };
  return { ok: true, value: s };
}
