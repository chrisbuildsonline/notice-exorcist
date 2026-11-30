import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ApprovalCheck, ExportPill, exportedFile } from './ApprovalCard';
import type { DraftView } from '../lib/draft';

const pill = (exporting: boolean) => renderToStaticMarkup(<ExportPill approved exporting={exporting} onExport={() => {}} variant="header" />);

describe('ExportPill while exporting', () => {
  it('says Exporting… in words, with an indicator that only spins when motion is allowed (R3.4)', () => {
    const html = pill(true);
    expect(html).toContain('Exporting…');
    expect(html).not.toContain('Export PDF');
    const indicator = /<span[^>]*data-testid="export-indicator"[^>]*>/.exec(html)?.[0] ?? '';
    expect(indicator).toContain('aria-hidden="true"');
    const classes = /class="([^"]*)"/.exec(indicator)?.[1]?.split(/\s+/) ?? [];
    expect(classes).toContain('motion-safe:animate-spin');
    expect(classes).not.toContain('animate-spin');
  });

  it('reads Export PDF when idle', () => {
    expect(pill(false)).toContain('Export PDF');
    expect(pill(false)).not.toContain('export-indicator');
  });
});

describe('ExportPill after export (F20 R2)', () => {
  const FILE = 'notice-reply-9f3c1a2b.pdf';
  const exported = (approved: boolean, file: string | null) =>
    renderToStaticMarkup(<ExportPill approved={approved} exporting={false} exported={file} onExport={() => {}} variant="header" />);

  it('turns the helper line into a status: a check, "PDF exported" in calm, the file name in mono', () => {
    const html = exported(true, FILE);
    const status = /<p[^>]*role="status"[^>]*>(.*?)<\/p>/.exec(html);
    expect(status).not.toBeNull();
    expect(status![1]!.replace(/<[^>]+>/g, '')).toBe(`✓ PDF exported · ${FILE}`);
    expect(status![1]).toMatch(/class="[^"]*text-calm-fg[^"]*">.*PDF exported/);
    expect(status![1]).toMatch(new RegExp(`class="[^"]*font-mono[^"]*">${FILE.replace('.', '\\.')}<`));
    expect(html).not.toContain('Exports this exact text');
    // still the one primary pill, still able to export again
    expect(html).toContain('Export PDF');
    expect(html).not.toContain('aria-disabled');
  });

  it('shows the helper, not the status, before any export', () => {
    expect(exported(true, null)).toContain('Exports this exact text, nothing else');
    expect(exported(true, null)).not.toContain('PDF exported');
    expect(exported(false, null)).toContain('Approve the draft to export');
  });

  it('keeps the status only for the exact text that was exported, while it is approved', () => {
    const last = { hash: 'a'.repeat(64), file: FILE };
    expect(exportedFile(true, 'a'.repeat(64), last)).toBe(FILE);
    // an edit makes a new hash; an untick or a refused export leaves it unapproved; a failed export records nothing
    expect(exportedFile(true, 'b'.repeat(64), last)).toBeNull();
    expect(exportedFile(false, 'a'.repeat(64), last)).toBeNull();
    expect(exportedFile(true, 'a'.repeat(64), null)).toBeNull();
    // a second export names its own file
    expect(exportedFile(true, 'a'.repeat(64), { ...last, file: 'notice-reply-00000000.pdf' })).toBe('notice-reply-00000000.pdf');
  });
});

describe('ApprovalCheck before hydration', () => {
  it('is drawn disabled by the server, so an early tick is never undone or shown unrecorded', () => {
    const draft = { hash: 'a'.repeat(64) } as DraftView;
    const html = renderToStaticMarkup(<ApprovalCheck draft={draft} checked={false} busy={false} onChange={() => {}} variant="card" />);
    expect(/<input[^>]*type="checkbox"[^>]*>/.exec(html)?.[0]).toMatch(/\bdisabled=""/);
  });
});
