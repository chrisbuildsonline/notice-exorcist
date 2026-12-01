import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { GhostGlyph } from '../../../../components/GhostGlyph';
import { ManualEntryForm } from '../../../../components/ManualEntryForm';
import { Page } from '../../../../components/Page';
import { getNotice } from '../../../../lib/intake';
import { noticeView } from '../../../../lib/notice-view';

export const dynamic = 'force-dynamic';

/**
 * F27: type in a notice whose reading failed. Only for a failed notice; any other goes back to the notice. No haunt:
 * a failed notice is not haunted, so the page stays on the light canvas.
 */
export default async function EnterPage(props: { params: Promise<{ id: string }> }) {
  const { id } = await props.params;
  const row = getNotice(id);
  if (!row) notFound();
  if (row.status !== 'failed') redirect(`/notices/${id}`);
  const v = noticeView(row);

  return (
    <div className="mx-auto max-w-[800px] px-4 pb-16 md:px-8">
      <header className="flex h-16 items-center justify-between">
        <Link href="/" className="flex h-11 items-center gap-2 text-body font-semibold tracking-tight">
          <GhostGlyph size={24} />
          Notice Exorcist
        </Link>
      </header>
      <Page>
        <Link href={`/notices/${id}`} className="-ml-2 inline-flex h-11 items-center gap-1 rounded-full px-2 text-body font-medium text-accent hover:text-accent-700">
          <span aria-hidden="true">←</span> Notice
        </Link>
        <h1 tabIndex={-1} className="mt-2 text-title outline-none">
          Type in the notice
        </h1>
        <p className="mt-2 text-body text-text-secondary">
          No model read this file. Type the values exactly as they are printed; the duty engine recomputes every duty and fee from them.
        </p>
        <p className="mt-1 truncate font-mono text-mono text-text-muted">{v.title}</p>
        <ManualEntryForm noticeId={id} />
      </Page>
    </div>
  );
}
