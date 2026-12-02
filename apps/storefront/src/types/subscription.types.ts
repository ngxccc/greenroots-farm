import type { components } from "@/types/api-schema";

export type SubscriptionPlanDto = components["schemas"]["SubscriptionPlanDto"];

export interface StorefrontSubscriptionPlan {
  readonly id: string;
  readonly slug: string;
  readonly name: string;
  readonly description: string;
  readonly priceVnd: number;
  readonly totalDeliveries: number;
  readonly weightPerDeliveryKg: number;
  readonly basketDescription: string;
  readonly isActive: boolean;
  readonly unitPriceVnd: number;
}

export interface SubscriptionPlansResult {
  readonly plans: readonly StorefrontSubscriptionPlan[];
  readonly apiReachable: boolean;
}
