import { htsCandidates, type LineDb, rulingsFor } from '@notice-exorcist/tariff-data/line';
import { z } from 'zod';
import { getDb } from '../context';
import { ok } from '../result';
import { QUOTE_FIGURES, type Tool } from './tool';

const schema = z.object({
  hts: z.string().max(20).nullable().describe('The HTS code printed on the notice line, or null when none is printed'),
  description: z.string().max(2000).nullable().describe('The goods description printed on the line, or null'),
});

/** bun:sqlite's cached `query` as the shared module's database object. */
const asLineDb = (db: ReturnType<typeof getDb>): LineDb => ({ prepare: (sql) => db.query(sql) });

/** What the web app's line panel lists and its reply draft cites, by the same code the web app runs in-process. */
export const lineCandidates: Tool<typeof schema> = {
  name: 'line_candidates',
  description:
    'For one notice line (its printed HTS code and goods description), the candidate HTS lines with their General rate text ' +
    'verbatim, source and edition (the printed code first), and up to three CBP CROSS rulings whose subject names the same goods. ' +
    `Candidates and citations to review, not a classification and not legal advice. ${QUOTE_FIGURES}`,
  schema,
  handler: ({ hts, description }) => {
    const db = asLineDb(getDb());
    const q = { hts, description };
    return ok({ candidates: htsCandidates(db, q), rulings: rulingsFor(db, q) });
  },
};
