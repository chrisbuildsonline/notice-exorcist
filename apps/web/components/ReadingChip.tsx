import type { Reading } from '../lib/reading';

/**
 * F27: where a reading came from. A label, not a status and not a control: the provenance-chip tokens (opaque muted
 * fill, secondary text, a 1px line ring), which the séance swaps on its own. Sighted users see the label; a screen
 * reader also reads the detail.
 */
export function ReadingChip({ reading }: { reading: Reading }) {
  return (
    <span
      data-testid="reading-chip"
      data-reading={reading.kind}
      className="inline-flex items-center whitespace-nowrap rounded-xs bg-surface-muted px-1.5 text-[11px] leading-4 font-semibold text-text-secondary ring-1 ring-line"
    >
      {reading.label}
      <span className="sr-only"> ({reading.detail})</span>
    </span>
  );
}
