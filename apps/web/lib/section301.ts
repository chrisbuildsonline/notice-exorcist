import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { repoRoot } from './db';

// F35 section-301: lookups over the Section 301 snapshot copied from HTS chapter 99.
// The snapshot is data only. No figure is computed here.

export type Section301List = {
  list: string;
  heading: string;
  rate: string;
  note: string;
  codes: string[];
};

type Snapshot = {
  edition: string;
  retrievedOn: string;
  sources: unknown;
  lists: Section301List[];
};

let snapshot: Snapshot | null = null;

/** Reads the snapshot once, synchronously, and keeps it. */
function load(): Snapshot {
  if (!snapshot) {
    const path = join(repoRoot(), 'packages', 'tariff-data', 'data', 'section301.json');
    snapshot = JSON.parse(readFileSync(path, 'utf8')) as Snapshot;
  }
  return snapshot;
}

/** The list whose codes hold the first 8 digits of the code, written NNNN.NN.NN. Else null. */
export function listOf(code: string): Section301List | null {
  const digits = code.replace(/\D/g, '');
  if (digits.length < 8) return null;
  const key = `${digits.slice(0, 4)}.${digits.slice(4, 6)}.${digits.slice(6, 8)}`;
  return load().lists.find((l) => l.codes.includes(key)) ?? null;
}

/** The list for a 9903.88 heading. Else null. */
export function listByHeading(heading: string): Section301List | null {
  const h = heading.trim();
  return load().lists.find((l) => l.heading === h) ?? null;
}

/** The country X in "(origin: X)". Else null. */
export function originOf(description: string): string | null {
  const m = /\(origin:\s*([^)]+?)\s*\)/i.exec(description);
  const origin = m?.[1]?.trim();
  return origin ? origin : null;
}

/** The snapshot's edition. */
export function section301Edition(): string {
  return load().edition;
}

/** The snapshot's edition, read when the module loads. */
export const edition: string = section301Edition();
