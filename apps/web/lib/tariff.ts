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

export { aboutTheGoods, goodsWords, type HtsCandidate, htsCandidates, type LineQuery, type RulingRef, rulingsFor } from '@notice-exorcist/tariff-data/line';

export const tariffIndexPath = () => process.env.TARIFF_INDEX_PATH || join(repoRoot(), 'packages', 'tariff-data', '.cache', 'tariff.sqlite');

/** The index, or null when it has not been built (`bun run data:build` in packages/tariff-data). */
export function openTariff(path = tariffIndexPath()): DatabaseSync | null {
  // a runtime path: Turbopack must not try to trace the index into the build
  if (!existsSync(/* turbopackIgnore: true */ path)) return null;
  return new DatabaseSync(path, { readOnly: true });
}
