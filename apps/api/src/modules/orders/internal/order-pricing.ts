import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from "@nestjs/common";
import { API_ERROR_CODES } from "@greenroots/shared";
import { MESSAGES } from "@/common/constants/messages.constant";
import {
  formatQuantityFromCents,
  resolveBatchUnitPriceVnd,
  type PlannedBatchAllocation,
} from "../fefo-allocation.util";
import { ORDER_ITEM_MAX_QUANTITY } from "../orders.constant";
import type { NormalizedCartItem } from "../orders.interface";
import type {
  CatalogProductStockRow,
  ComputedOrderTotals,
  EvaluatedCartItem,
} from "./order-types";

export function computeLineTotalVnd(
  quantityCents: number,
  unitPriceVnd: number,
): number {
  return Math.round((quantityCents * unitPriceVnd) / 100);
}

export function normalizeCartItems(
  rawItems: readonly { productId: string; quantity: number }[],
): NormalizedCartItem[] {
  const mergedCentsByProduct = new Map<string, number>();

  for (const item of rawItems) {
    const cents = Math.round(item.quantity * 100);
    mergedCentsByProduct.set(
      item.productId,
      (mergedCentsByProduct.get(item.productId) ?? 0) + cents,
    );
  }

  const maxCents = Math.round(ORDER_ITEM_MAX_QUANTITY * 100);
  const normalized: NormalizedCartItem[] = [];

  for (const [productId, quantityCents] of mergedCentsByProduct.entries()) {
    if (quantityCents <= 0 || quantityCents > maxCents) {
      throw new BadRequestException({
        code: API_ERROR_CODES.VALIDATION_FAILED,
        detail: MESSAGES.VALIDATION.MAX_VALUE,
        invalidParams: [
          {
            name: "items",
            code: API_ERROR_CODES.TOO_BIG,
            reason: MESSAGES.VALIDATION.MAX_VALUE,
            params: {
              productId,
              maximum: ORDER_ITEM_MAX_QUANTITY,
            },
          },
        ],
      });
    }

    const quantity = quantityCents / 100;
    normalized.push({
      productId,
      quantityCents,
      quantity,
      quantityFormatted: quantity.toFixed(2),
    });
  }

  normalized.sort((a, b) => a.productId.localeCompare(b.productId));
  return normalized;
}

export function evaluateCartItems(
  normalizedItems: readonly NormalizedCartItem[],
  productRows: ReadonlyMap<string, CatalogProductStockRow>,
): EvaluatedCartItem[] {
  return normalizedItems.map((normalized) => {
    const row = productRows.get(normalized.productId);
    const isSellableSku =
      row?.deletedAt === null &&
      row.isActive &&
      row.categoryDeletedAt === null &&
      row.categoryIsActive;

    if (!row || !isSellableSku) {
      return {
        normalized,
        row,
        isSellableSku: false,
        availableQuantity: 0,
        availableCents: 0,
        unitPriceVnd: 0,
        lineTotalVnd: 0,
        isAvailable: false,
        issue: "PRODUCT_UNAVAILABLE",
      };
    }

    const availableQuantity = Number(row.availableQuantity);
    const availableCents = Math.round(availableQuantity * 100);
    const unitPriceVnd = row.salePrice ?? row.basePrice;
    const lineTotalVnd = computeLineTotalVnd(
      normalized.quantityCents,
      unitPriceVnd,
    );
    const isStockEnough = availableCents >= normalized.quantityCents;

    return {
      normalized,
      row,
      isSellableSku: true,
      availableQuantity,
      availableCents,
      unitPriceVnd,
      lineTotalVnd,
      isAvailable: isStockEnough,
      issue: isStockEnough ? null : "INSUFFICIENT_STOCK",
    };
  });
}

export function splitEvaluatedItemsByFefoPricing(
  evaluated: readonly EvaluatedCartItem[],
  allocations: readonly PlannedBatchAllocation[],
): EvaluatedCartItem[] {
  const result: EvaluatedCartItem[] = [];

  for (const item of evaluated) {
    if (!item.isAvailable || !item.row) {
      result.push(item);
      continue;
    }

    const productAllocations = allocations.filter(
      (allocation) => allocation.productId === item.normalized.productId,
    );
    if (productAllocations.length === 0) {
      result.push(item);
      continue;
    }

    const centsByUnitPrice = new Map<number, number>();
    for (const allocation of productAllocations) {
      const unitPriceVnd = resolveBatchUnitPriceVnd(item.row, allocation);
      centsByUnitPrice.set(
        unitPriceVnd,
        (centsByUnitPrice.get(unitPriceVnd) ?? 0) + allocation.allocatedCents,
      );
    }

    for (const [unitPriceVnd, quantityCents] of centsByUnitPrice.entries()) {
      result.push({
        ...item,
        normalized: {
          productId: item.normalized.productId,
          quantityCents,
          quantity: quantityCents / 100,
          quantityFormatted: formatQuantityFromCents(quantityCents),
        },
        unitPriceVnd,
        lineTotalVnd: computeLineTotalVnd(quantityCents, unitPriceVnd),
      });
    }
  }

  return result;
}

export function assertCheckoutItemsValid(
  evaluated: readonly EvaluatedCartItem[],
): void {
  const missingItems = evaluated.filter((item) => !item.isSellableSku);
  if (missingItems.length > 0) {
    throw new NotFoundException({
      code: API_ERROR_CODES.PRODUCT_NOT_FOUND,
      detail: MESSAGES.PRODUCTS.NOT_FOUND,
      invalidParams: missingItems.map((item) => ({
        name: "items",
        code: API_ERROR_CODES.PRODUCT_NOT_FOUND,
        reason: MESSAGES.PRODUCTS.NOT_FOUND,
        params: { productId: item.normalized.productId },
      })),
    });
  }

  const shortItems = evaluated.filter(
    (item) => item.issue === "INSUFFICIENT_STOCK",
  );
  if (shortItems.length > 0) {
    throw new ConflictException({
      code: API_ERROR_CODES.INSUFFICIENT_STOCK,
      detail: MESSAGES.ORDERS.INSUFFICIENT_STOCK,
      invalidParams: shortItems.map((item) => ({
        name: "items",
        code: API_ERROR_CODES.INSUFFICIENT_STOCK,
        reason: MESSAGES.ORDERS.INSUFFICIENT_STOCK,
        params: {
          productId: item.normalized.productId,
          requested: item.normalized.quantity,
          available: item.availableQuantity,
        },
      })),
    });
  }
}

export function computeOrderTotals(params: {
  readonly evaluated: readonly EvaluatedCartItem[];
  readonly requestedLoyaltyPoints: number;
  readonly availableRewardPoints: number;
  readonly shippingFeeVnd: number;
}): ComputedOrderTotals {
  const subtotalVnd = params.evaluated.reduce(
    (sum, item) => sum + item.lineTotalVnd,
    0,
  );
  // Cap loyalty redemption strictly at merchandise subtotal; never subsidize 3PL shipping fees.
  const loyaltyPointsUsed = Math.min(
    params.requestedLoyaltyPoints,
    params.availableRewardPoints,
    subtotalVnd,
  );
  const discountAmountVnd = loyaltyPointsUsed;
  const totalAmountVnd =
    subtotalVnd - discountAmountVnd + params.shippingFeeVnd;

  return {
    subtotalVnd,
    loyaltyPointsUsed,
    discountAmountVnd,
    totalAmountVnd,
  };
}
