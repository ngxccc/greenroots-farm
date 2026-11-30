import { afterEach, describe, expect, test } from "bun:test";
import { env } from "@/common/config/env.config";
import type { DrizzleDB } from "@/database/database.module";
import { seedDatabase } from "./seed.orchestrator";

const originalNodeEnv = env.NODE_ENV;

afterEach(() => {
  (env as { NODE_ENV: string }).NODE_ENV = originalNodeEnv;
});

function createSpyDb(options: { failOnInsertTableIndex?: number } = {}): {
  db: DrizzleDB;
  executedSqlCount: () => number;
  insertCount: () => number;
} {
  let sqlCalls = 0;
  let inserts = 0;

  const txClient = {
    execute: () => {
      sqlCalls++;
      return Promise.resolve({ rows: [{ tablename: "users" }] });
    },
    insert: () => ({
      values: () => ({
        onConflictDoNothing: () => {
          inserts++;
          if (
            options.failOnInsertTableIndex !== undefined &&
            inserts >= options.failOnInsertTableIndex
          ) {
            return Promise.reject(new Error("Simulated insert failure"));
          }
          return Promise.resolve();
        },
      }),
    }),
  };

  const db = {
    transaction: async (fn: (tx: unknown) => Promise<unknown>) => fn(txClient),
  } as unknown as DrizzleDB;

  return {
    db,
    executedSqlCount: () => sqlCalls,
    insertCount: () => inserts,
  };
}

describe("SeedOrchestrator", () => {
  describe("seedDatabase", () => {
    test("blocks execution in production even when clean is false", async () => {
      (env as { NODE_ENV: string }).NODE_ENV = "production";
      const { db } = createSpyDb();

      let caught: unknown;
      try {
        await seedDatabase(db, { clean: false, profile: "baseline" });
      } catch (error) {
        caught = error;
      }

      expect(caught).toBeInstanceOf(Error);
      expect((caught as Error).message).toContain("prohibited in production");
    });

    test("rejects unsupported profile names", async () => {
      const { db } = createSpyDb();

      let caught: unknown;
      try {
        await seedDatabase(db, { profile: "unknown" as "baseline" });
      } catch (error) {
        caught = error;
      }

      expect(caught).toBeInstanceOf(Error);
      expect((caught as Error).message).toContain("Invalid seed profile");
    });

    test("rejects non-positive scale multipliers", async () => {
      const { db } = createSpyDb();

      let caught: unknown;
      try {
        await seedDatabase(db, { profile: "rich", scale: 0 });
      } catch (error) {
        caught = error;
      }

      expect(caught).toBeInstanceOf(Error);
      expect((caught as Error).message).toContain("Invalid seed scale");
    });

    test("normalizes baseline scale to 1 and skips Tier 4 rows", async () => {
      const { db, executedSqlCount } = createSpyDb();

      const summary = await seedDatabase(db, {
        clean: false,
        profile: "baseline",
        scale: 4,
      });

      expect(summary.profile).toBe("baseline");
      expect(summary.scale).toBe(1);
      expect(summary.orders).toBe(3);
      expect(executedSqlCount()).toBe(0);
    });

    test("executes truncation inside the transaction when clean is true", async () => {
      const { db, executedSqlCount } = createSpyDb();

      const summary = await seedDatabase(db, {
        clean: true,
        profile: "rich",
        scale: 1,
        seed: 42,
      });

      expect(summary.profile).toBe("rich");
      expect(summary.seed).toBe(42);
      expect(summary.orders).toBeGreaterThan(250);
      expect(executedSqlCount()).toBeGreaterThanOrEqual(1);
    });

    test("propagates insert errors so transaction rolls back", async () => {
      const { db } = createSpyDb({ failOnInsertTableIndex: 3 });

      let caught: unknown;
      try {
        await seedDatabase(db, { clean: true, profile: "rich" });
      } catch (error) {
        caught = error;
      }

      expect(caught).toBeInstanceOf(Error);
      expect((caught as Error).message).toContain("Simulated insert failure");
    });
  });
});
