import { api } from "@/lib/api-client";
import type {
  StorefrontSubscriptionPlan,
  SubscriptionPlanDto,
  SubscriptionPlansResult,
} from "@/types/subscription.types";

export interface SubscriptionPlansDeps {
  readonly fetchPlans: () => Promise<{
    readonly data?: {
      readonly success?: boolean;
      readonly data?: readonly SubscriptionPlanDto[];
    };
    readonly error?: unknown;
    readonly response?: { readonly status: number };
  }>;
}

const defaultSubscriptionPlansDeps: SubscriptionPlansDeps = {
  fetchPlans: () => api.GET("/api/v1/subscription-plans"),
};

export function mapSubscriptionPlanDtoToStorefront(
  dto: SubscriptionPlanDto,
): StorefrontSubscriptionPlan {
  const unitPriceVnd =
    dto.totalDeliveries > 0
      ? Math.round(dto.priceVnd / dto.totalDeliveries)
      : dto.priceVnd;

  return {
    id: dto.id,
    slug: dto.slug,
    name: dto.name,
    description: dto.description,
    priceVnd: dto.priceVnd,
    totalDeliveries: dto.totalDeliveries,
    weightPerDeliveryKg: dto.weightPerDeliveryKg,
    basketDescription: dto.basketDescription,
    isActive: dto.isActive,
    unitPriceVnd,
  };
}

export async function fetchLiveSubscriptionPlans(
  deps: SubscriptionPlansDeps = defaultSubscriptionPlansDeps,
): Promise<SubscriptionPlansResult> {
  try {
    const result = await deps.fetchPlans();
    if (result.error || !result.data?.data) {
      return { plans: [], apiReachable: false };
    }

    const plans = result.data.data
      .filter((plan) => plan.isActive)
      .map(mapSubscriptionPlanDtoToStorefront);

    return { plans, apiReachable: true };
  } catch {
    return { plans: [], apiReachable: false };
  }
}
