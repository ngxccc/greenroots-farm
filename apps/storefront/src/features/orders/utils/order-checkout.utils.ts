import { BUSINESS_RULES, PaymentMethod } from "@greenroots/shared";
import { roundQuantity } from "@/lib/format";
import type { CartItem } from "@/stores/cart.store";
import type {
  ValidateCartItem,
  ValidateCartResponse,
} from "../schemas/order.schema";

export interface MovProgress {
  readonly minOrderValueVnd: number;
  readonly currentSubtotalVnd: number;
  readonly remainingVnd: number;
  readonly progressPercent: number;
  readonly meetsMinOrderValue: boolean;
}

export interface CartReconciliationResult {
  readonly priceChangedProductIds: readonly string[];
  readonly issueItems: readonly ValidateCartItem[];
  readonly hasBlockingItemIssues: boolean;
}

export function buildCheckoutPayloadSignature(params: {
  readonly items: readonly {
    readonly productId: string;
    readonly quantity: number;
  }[];
  readonly addressId?: string | null;
  readonly loyaltyPoints: number;
  readonly paymentMethod?: PaymentMethod;
}): string {
  const merged = new Map<string, number>();
  for (const item of params.items) {
    const prev = merged.get(item.productId) ?? 0;
    merged.set(item.productId, roundQuantity(prev + item.quantity));
  }

  const normalizedItems = Array.from(merged.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([productId, quantity]) => `${productId}:${quantity.toFixed(2)}`);

  return JSON.stringify({
    items: normalizedItems,
    addressId: params.addressId ?? null,
    loyaltyPoints: Math.max(0, Math.floor(params.loyaltyPoints)),
    paymentMethod: params.paymentMethod ?? PaymentMethod.COD,
  });
}

export function clampLoyaltyPoints(
  requested: number,
  available: number,
  subtotalVnd: number,
): number {
  if (!Number.isFinite(requested) || requested <= 0) {
    return 0;
  }
  const maxApplicable = Math.max(
    0,
    Math.min(Math.floor(available), Math.floor(subtotalVnd)),
  );
  return Math.min(Math.floor(requested), maxApplicable);
}

export function calculateMovProgress(subtotalVnd: number): MovProgress {
  const safeSubtotal = Math.max(0, Math.round(subtotalVnd));
  const remainingVnd = Math.max(
    0,
    BUSINESS_RULES.MIN_ORDER_VALUE_VND - safeSubtotal,
  );
  const progressPercent = Math.min(
    100,
    Math.round((safeSubtotal / BUSINESS_RULES.MIN_ORDER_VALUE_VND) * 100),
  );

  return {
    minOrderValueVnd: BUSINESS_RULES.MIN_ORDER_VALUE_VND,
    currentSubtotalVnd: safeSubtotal,
    remainingVnd,
    progressPercent,
    meetsMinOrderValue: safeSubtotal >= BUSINESS_RULES.MIN_ORDER_VALUE_VND,
  };
}

export function reconcileValidatedCart(
  localItems: readonly CartItem[],
  response: ValidateCartResponse,
): CartReconciliationResult {
  const localById = new Map(localItems.map((item) => [item.productId, item]));
  const priceChangedProductIds: string[] = [];
  const issueItems: ValidateCartItem[] = [];

  for (const serverItem of response.items) {
    if (serverItem.issue !== null || !serverItem.isAvailable) {
      issueItems.push(serverItem);
    }

    const local = localById.get(serverItem.productId);
    if (
      local &&
      serverItem.issue !== "PRODUCT_UNAVAILABLE" &&
      serverItem.unitPriceVnd !== local.unitPriceVnd
    ) {
      priceChangedProductIds.push(serverItem.productId);
    }
  }

  return {
    priceChangedProductIds,
    issueItems,
    hasBlockingItemIssues: issueItems.length > 0,
  };
}
