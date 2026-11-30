import { env } from "@/common/config/env.config";
import { hashPassword } from "@/common/utils/crypto.util";
import type { DrizzleDB } from "@/database/database.module";
import { truncateAllTables } from "@/database/utils/truncate.util";
import { SEED_ACCOUNT_PASSWORD } from "./constants/seed-passwords.constant";
import { seedTier1Reference } from "./tiers/tier1-reference.seeder";
import { seedTier2Catalog } from "./tiers/tier2-catalog.seeder";
import { seedTier3Operational } from "./tiers/tier3-operational.seeder";
import { EMPTY_TIER4_RESULT, seedTier4Rich } from "./tiers/tier4-rich.seeder";
import type { SeedOptions, SeedProfile, SeedSummary } from "./types/seed.type";
import { DEFAULT_RICH_SEED } from "./utils/seed-prng.util";

function normalizeScale(scale?: number): number {
  if (scale === undefined) return 1;
  if (!Number.isInteger(scale) || scale < 1) {
    throw new Error(
      `Invalid seed scale "${String(scale)}". Must be an integer >= 1.`,
    );
  }
  return scale;
}

function normalizeProfile(profile?: string): SeedProfile {
  if (profile === undefined) return "baseline";
  if (profile !== "baseline" && profile !== "rich") {
    throw new Error(
      `Invalid seed profile "${String(profile)}". Expected "baseline" or "rich".`,
    );
  }
  return profile;
}

/**
 * Runs the database seed pipeline in dependency order.
 *
 * Refuses to execute in `production` because Tier 1–4 contain local/QA demo
 * credentials and synthetic operational rows.
 *
 * `clean: true` truncates all application tables inside the same transaction
 * before reseeding so any failure rolls back the entire database state.
 */
export async function seedDatabase(
  db: DrizzleDB,
  options: SeedOptions = {},
): Promise<SeedSummary> {
  if (env.NODE_ENV === "production") {
    throw new Error(
      "Safety guard: database seeding is strictly prohibited in production.",
    );
  }

  const profile = normalizeProfile(options.profile);
  const requestedScale = normalizeScale(options.scale);
  const scale = profile === "rich" ? requestedScale : 1;
  const seed = options.seed ?? DEFAULT_RICH_SEED;
  const startedAt = Date.now();

  // Compute scrypt password hash before opening the DB transaction so no heavy
  // CPU work holds open locks during seeding.
  const passwordHash = await hashPassword(SEED_ACCOUNT_PASSWORD);

  return db.transaction(async (tx) => {
    const txDb = tx as unknown as DrizzleDB;

    if (options.clean) {
      await truncateAllTables(txDb);
    }

    const tier1 = await seedTier1Reference(txDb, passwordHash);
    const tier2 = await seedTier2Catalog(txDb);
    const tier3 = await seedTier3Operational(txDb);

    const rich =
      profile === "rich"
        ? await seedTier4Rich(txDb, { scale, seed, passwordHash })
        : EMPTY_TIER4_RESULT;

    return {
      profile,
      scale,
      seed,
      farms: tier1.farms,
      users: tier1.users + rich.users,
      plots: tier2.plots + rich.plots,
      seasons: tier2.seasons + rich.seasons,
      categories: tier2.categories + rich.categories,
      products: tier2.products + rich.products,
      batches: tier2.batches + rich.batches,
      farmingLogs: tier2.farmingLogs + rich.farmingLogs,
      wasteLogs: tier2.wasteLogs + rich.wasteLogs,
      subscriptionPlans: tier2.subscriptionPlans + rich.subscriptionPlans,
      userAddresses: tier3.userAddresses + rich.userAddresses,
      orders: tier3.orders + rich.orders,
      orderItems: tier3.orderItems + rich.orderItems,
      batchAllocations: tier3.batchAllocations + rich.batchAllocations,
      subscriptions: tier3.subscriptions + rich.subscriptions,
      payments: tier3.payments + rich.payments,
      complaints: tier3.complaints + rich.complaints,
      durationMs: Date.now() - startedAt,
    };
  });
}
