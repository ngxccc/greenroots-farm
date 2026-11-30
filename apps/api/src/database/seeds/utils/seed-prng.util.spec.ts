import { describe, expect, test } from "bun:test";
import { createSeedPrng, insertInChunks } from "./seed-prng.util";

describe("SeedPrng", () => {
  describe("createSeedPrng", () => {
    test("produces identical sequences for the same seed", () => {
      const a = createSeedPrng(2026);
      const b = createSeedPrng(2026);

      const seqA = Array.from({ length: 10 }, () => a.int(1, 1000));
      const seqB = Array.from({ length: 10 }, () => b.int(1, 1000));

      expect(seqA).toEqual(seqB);
    });

    test("produces distinct sequences for different seeds", () => {
      const a = createSeedPrng(2026);
      const b = createSeedPrng(9999);

      const seqA = Array.from({ length: 10 }, () => a.int(1, 100000));
      const seqB = Array.from({ length: 10 }, () => b.int(1, 100000));

      expect(seqA).not.toEqual(seqB);
    });

    test("generates deterministic UUIDv7-shaped identifiers outside SEED_IDS range", () => {
      const prng = createSeedPrng(1);
      const id = prng.uuid(0x0010, 42);

      expect(id).toBe("0193f100-0010-7000-8000-00000000002a");
      expect(id).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
      );
    });
  });

  describe("insertInChunks", () => {
    test("splits rows into bounded chunks and returns total count", async () => {
      const chunks: number[][] = [];
      const rows = Array.from({ length: 5 }, (_, idx) => ({ idx }));

      const inserted = await insertInChunks(
        rows,
        (chunk) => {
          chunks.push(chunk.map((item) => item.idx));
          return Promise.resolve();
        },
        2,
      );

      expect(inserted).toBe(5);
      expect(chunks).toEqual([[0, 1], [2, 3], [4]]);
    });
  });
});
