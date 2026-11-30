import { parseArgs } from "node:util";
import type { Pool } from "pg";
import {
  createDatabasePool,
  createDrizzleClient,
} from "@/database/database.connection";
import type { DrizzleDB } from "@/database/database.module";
import { SEED_ACCOUNT_PASSWORD } from "./constants/seed-passwords.constant";
import { seedDatabase } from "./seed.orchestrator";
import type { SeedProfile } from "./types/seed.type";
import { DEFAULT_RICH_SEED } from "./utils/seed-prng.util";

function createCliDatabaseConnection(): { pool: Pool; db: DrizzleDB } {
  const pool = createDatabasePool();
  const db = createDrizzleClient(pool);
  return { pool, db };
}

function printHelp(): void {
  console.log(`
GreenRoots Farm - Database Seeding Engine

Usage:
  bun run db:seed [options]
  doppler run -- bun run db:seed [options]

Options:
  -c, --clean             Truncate all application tables before seeding (blocked in production)
  -r, --reset             Alias for --clean
  -p, --profile <name>    Seed dataset profile: "baseline" (default) or "rich"
                          - baseline: Minimal Tier 1-3 dataset used by CI and integration specs
                          - rich:     Baseline + Tier 4 QA/Analytics/SQL dataset (25+ customers,
                                      18 products, ~54 batches, 250+ orders over 90 days,
                                      subscriptions, payments, complaints, waste & farming logs)
  -s, --scale <number>    Multiplier for the "rich" profile (integer >= 1, default: 1)
                          Example: --scale 5 generates ~1,250 orders for EXPLAIN ANALYZE
      --seed <number>     Deterministic PRNG seed for the "rich" profile (default: ${String(DEFAULT_RICH_SEED)})
  -h, --help              Show this help message and exit

Examples:
  bun run db:seed --clean
      Reset DB and seed minimal baseline fixtures (CI / fast local reset).

  bun run db:seed --clean --profile=rich
      Reset DB and seed full QA, analytics, and raw-SQL practice dataset.

  bun run db:seed --clean --profile=rich --scale=4 --seed=42
      Reset DB and seed 4x rich volume (~1,000 orders) with deterministic seed 42.

Seeded Demo Credentials (local/dev only):
  Password for every seeded account: ${SEED_ACCOUNT_PASSWORD}
  - superadmin@greenroots.farm  (super_admin)
  - admin@greenroots.farm       (admin)
  - farmstaff@greenroots.farm   (farm_staff)
  - sales@greenroots.farm       (sales)
  - customer@greenroots.farm    (customer)
  - customer2@greenroots.farm   (customer)
  - qa.customer.1..N@greenroots.farm (customer, created in "rich" profile)

Safety Guardrails:
  - Execution is strictly blocked when NODE_ENV=production (both clean and append modes).
  - All seed inserts run inside a single transaction and roll back on any failure.
`);
}

function parsePositiveInt(
  raw: string | undefined,
  flagName: string,
): number | undefined {
  if (raw === undefined) return undefined;
  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed < 1) {
    throw new Error(
      `Invalid ${flagName} "${raw}". Expected a positive integer.`,
    );
  }
  return parsed;
}

function parseSeedInt(raw: string | undefined): number | undefined {
  if (raw === undefined) return undefined;
  const parsed = Number(raw);
  if (!Number.isInteger(parsed)) {
    throw new Error(`Invalid --seed "${raw}". Expected an integer.`);
  }
  return parsed;
}

async function main(): Promise<void> {
  const { values } = parseArgs({
    args: process.argv.slice(2),
    options: {
      clean: { type: "boolean", short: "c", default: false },
      reset: { type: "boolean", short: "r", default: false },
      profile: { type: "string", short: "p", default: "baseline" },
      scale: { type: "string", short: "s" },
      seed: { type: "string" },
      help: { type: "boolean", short: "h", default: false },
    },
    allowPositionals: false,
    strict: true,
  });

  if (values.help) {
    printHelp();
    return;
  }

  const clean = Boolean(values.clean) || Boolean(values.reset);
  const profile = values.profile as SeedProfile;
  const scale = parsePositiveInt(values.scale, "--scale");
  const seed = parseSeedInt(values.seed);

  const { pool, db } = createCliDatabaseConnection();

  try {
    console.log(
      `\n[SEED] Starting seeding (profile: ${profile}, scale: ${String(scale ?? 1)}, seed: ${String(seed ?? DEFAULT_RICH_SEED)}, clean: ${String(clean)})...`,
    );

    const summary = await seedDatabase(db, { clean, profile, scale, seed });

    console.log(
      `\n[SUCCESS] Seeding completed in ${String(summary.durationMs)}ms:\n`,
    );
    console.table({
      "Profile / Scale": `${summary.profile} (${String(summary.scale)}x, seed=${String(summary.seed)})`,
      "Farms (Tier 1)": summary.farms,
      "Users (Tier 1+4)": summary.users,
      "Plots (Tier 2+4)": summary.plots,
      "Seasons (Tier 2+4)": summary.seasons,
      "Categories (Tier 2+4)": summary.categories,
      "Products (Tier 2+4)": summary.products,
      "Batches (Tier 2+4)": summary.batches,
      "Farming Logs (Tier 2+4)": summary.farmingLogs,
      "Waste Logs (Tier 2+4)": summary.wasteLogs,
      "Subscription Plans (Tier 2+4)": summary.subscriptionPlans,
      "Addresses (Tier 3+4)": summary.userAddresses,
      "Orders (Tier 3+4)": summary.orders,
      "Order Items (Tier 3+4)": summary.orderItems,
      "Batch Allocations (Tier 3+4)": summary.batchAllocations,
      "Subscriptions (Tier 3+4)": summary.subscriptions,
      "Payments (Tier 3+4)": summary.payments,
      "Complaints (Tier 3+4)": summary.complaints,
    });
  } catch (error) {
    console.error(
      `\n[FAILURE] Database seeding failed: ${error instanceof Error ? error.message : String(error)}\n`,
    );
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}

void main();
