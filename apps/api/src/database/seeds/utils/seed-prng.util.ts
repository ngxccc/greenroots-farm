export const DEFAULT_RICH_SEED = 2026;
export const SEED_INSERT_CHUNK_SIZE = 500;

/**
 * Deterministic 32-bit PRNG (`mulberry32`) for reproducible rich datasets.
 */
export interface SeedPrng {
  next(): number;
  int(min: number, max: number): number;
  float(min: number, max: number, decimals?: number): number;
  pick<T>(items: readonly T[]): T;
  chance(probability: number): boolean;
  uuid(namespace: number, sequence: number): string;
}

/**
 * Creates a seeded pseudo-random generator so repeated runs with the same
 * seed produce identical entity graphs, dates, and relational distributions.
 */
export function createSeedPrng(seed = DEFAULT_RICH_SEED): SeedPrng {
  let state = seed >>> 0;

  const next = (): number => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  const int = (min: number, max: number): number => {
    if (max < min) {
      throw new Error(`Invalid int range: [${String(min)}, ${String(max)}]`);
    }
    return Math.floor(next() * (max - min + 1)) + min;
  };

  const float = (min: number, max: number, decimals = 2): number => {
    const value = min + next() * (max - min);
    const factor = 10 ** decimals;
    return Math.round(value * factor) / factor;
  };

  const pick = <T>(items: readonly T[]): T => {
    if (items.length === 0) {
      throw new Error("Cannot pick from an empty array.");
    }
    const index = int(0, items.length - 1);
    const item = items[index];
    if (item === undefined) {
      throw new Error("Selected seed item is undefined.");
    }
    return item;
  };

  const chance = (probability: number): boolean => next() < probability;

  // Keeps rich-profile UUIDs in a dedicated `0193f100-...` range so they never
  // collide with `SEED_IDS` (`0193f000-...`).
  const uuid = (namespace: number, sequence: number): string => {
    const nsHex = (namespace & 0xffff).toString(16).padStart(4, "0");
    const seqHex = sequence.toString(16).padStart(12, "0");
    return `0193f100-${nsHex}-7000-8000-${seqHex}`;
  };

  return { next, int, float, pick, chance, uuid };
}

/**
 * Inserts rows in fixed-size chunks to avoid PostgreSQL bind-parameter limits
 * on large `--scale` runs while remaining idempotent.
 */
export async function insertInChunks<T extends Record<string, unknown>>(
  rows: readonly T[],
  insertChunk: (chunk: T[]) => Promise<unknown>,
  chunkSize = SEED_INSERT_CHUNK_SIZE,
): Promise<number> {
  if (rows.length === 0) return 0;

  for (let offset = 0; offset < rows.length; offset += chunkSize) {
    const chunk = rows.slice(offset, offset + chunkSize);
    await insertChunk(chunk);
  }

  return rows.length;
}
