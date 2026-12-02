import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { repoRoot } from './db';

/**
 * Read-only queries over the tariff-data index (packages/tariff-data/.cache/tariff.sqlite).
 * tariff-data itself runs on bun:sqlite; the web app runs under Node, so it opens the same file with node:sqlite and runs
 * the selection logic from @notice-exorcist/tariff-data/line, the module the tariff-mcp server runs over bun:sqlite.
 * This is the in-process path; lib/tariff-mcp.ts asks the server first.
 */

import { htsCandidates } from '@notice-exorcist/tariff-data/line';

export { aboutTheGoods, goodsWords, type HtsCandidate, htsCandidates, type LineQuery, type RulingRef, rulingsFor } from '@notice-exorcist/tariff-data/line';

/** The general rate of a printed HTS code in the snapshot, verbatim, with the snapshot's edition. */
export type GeneralRate = { code: string; text: string; edition: string };

export const tariffIndexPath = () => process.env.TARIFF_INDEX_PATH || join(repoRoot(), 'packages', 'tariff-data', '.cache', 'tariff.sqlite');

/** The index, or null when it has not been built (`bun run data:build` in packages/tariff-data). */
export function openTariff(path = tariffIndexPath()): DatabaseSync | null {
  // a runtime path: Turbopack must not try to trace the index into the build
  if (!existsSync(/* turbopackIgnore: true */ path)) return null;
  return new DatabaseSync(path, { readOnly: true });
}

/**
 * F34 R1: the general rate of the printed code, or null when the index is missing or the code is not in it.
 * Uses the printed-code row of htsCandidates, so a 10-digit code with no rate of its own gets its 8-digit parent's.
 */
export function generalRate(code: string | null): GeneralRate | null {
  if (!code) return null;
  const db = openTariff();
  if (!db) return null;
  try {
    const own = htsCandidates(db, { hts: code, description: null }, 1).find((c) => c.printed);
    return own?.rate ? { code: own.code, text: own.rate, edition: own.edition } : null;
  } finally {
    db.close();
  }
}
