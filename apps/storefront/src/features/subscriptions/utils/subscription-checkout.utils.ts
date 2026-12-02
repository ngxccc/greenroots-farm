import { DeliveryDay } from "@greenroots/shared";
import type { ShippingQuote } from "@/features/shipping/types/shipping.types";
import type { StorefrontSubscriptionPlan } from "@/types/subscription.types";

export interface SubscriptionCheckoutTotals {
  readonly isFreeShipping: boolean;
  readonly shippingFeePerDeliveryVnd: number | null;
  readonly totalShippingFeeVnd: number | null;
  readonly totalAmountVnd: number | null;
}

export function buildSubscriptionCheckoutSignature(params: {
  readonly planId: string;
  readonly addressId?: string | null;
  readonly deliveryDay: DeliveryDay;
}): string {
  return JSON.stringify({
    planId: params.planId,
    addressId: params.addressId ?? null,
    deliveryDay: params.deliveryDay,
  });
}

export function calculateSubscriptionCheckoutTotals(
  plan: Pick<StorefrontSubscriptionPlan, "priceVnd" | "totalDeliveries">,
  quote: ShippingQuote | null,
): SubscriptionCheckoutTotals {
  if (!quote || !quote.isDeliverable || quote.feeVnd === null) {
    return {
      isFreeShipping: false,
      shippingFeePerDeliveryVnd: null,
      totalShippingFeeVnd: null,
      totalAmountVnd: null,
    };
  }

  const isFreeShipping = quote.isFreeShipping || quote.feeVnd === 0;
  const shippingFeePerDeliveryVnd = isFreeShipping ? 0 : quote.feeVnd;
  const totalShippingFeeVnd = shippingFeePerDeliveryVnd * plan.totalDeliveries;

  return {
    isFreeShipping,
    shippingFeePerDeliveryVnd,
    totalShippingFeeVnd,
    totalAmountVnd: plan.priceVnd + totalShippingFeeVnd,
  };
}
