/** Supported seed dataset profiles. */
export type SeedProfile = "baseline" | "rich";

/** Summary counts and metadata returned after a seed run completes. */
export interface SeedSummary {
  profile: SeedProfile;
  scale: number;
  seed: number;
  farms: number;
  users: number;
  plots: number;
  seasons: number;
  categories: number;
  products: number;
  batches: number;
  farmingLogs: number;
  wasteLogs: number;
  subscriptionPlans: number;
  userAddresses: number;
  orders: number;
  orderItems: number;
  batchAllocations: number;
  subscriptions: number;
  payments: number;
  complaints: number;
  durationMs: number;
}

/** Options controlling how `seedDatabase` executes. */
export interface SeedOptions {
  clean?: boolean;
  profile?: SeedProfile;
  scale?: number;
  seed?: number;
}

/** HCMC address template used for deterministic QA customer addresses. */
export interface HcmcAddressTemplate {
  street: string;
  ward: string;
  district: string;
  placeId: string;
  latitude: string;
  longitude: string;
}

/** Catalog product template used by the rich QA seed profile. */
export interface RichProductTemplate {
  slug: string;
  name: string;
  categoryKey: string;
  basePrice: number;
  salePrice: number | null;
  unit: string;
  description: string;
  storageInstructions: string;
  isVietGap: boolean;
  isUsda: boolean;
  isSubscriptionEligible: boolean;
  isActive: boolean;
}
