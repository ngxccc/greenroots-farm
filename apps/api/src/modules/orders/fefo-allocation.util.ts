import { randomBytes } from "node:crypto";
import { asc, and, eq, gt, inArray, sql } from "drizzle-orm";
import { BatchStatus, computeFlashSaleUnitPriceVnd } from "@greenroots/shared";
import { CROCKFORD_BASE32_ALPHABET } from "@/common/constants/encoding.constant";
import { PG_ERROR_CODE } from "@/common/constants/error.constant";
import { extractDatabaseErrorDetails } from "@/common/utils/error.util";
import { formatVnCompactDate } from "@/common/utils/time.util";
import type { DrizzleDB, DrizzleTx } from "@/database/database.module";
import { batchAllocations, batches } from "@/database/schemas";
import { ORDER_CODE_PREFIX, ORDER_CODE_RANDOM_LENGTH } from "./orders.constant";

// Keep sellable statuses as SQL literals so PostgreSQL proves predicate implication for batches_sellable_stock_idx.
const SELLABLE_BATCH_STATUS_SQL = sql.raw(
  `'${BatchStatus.IN_STOCK}', '${BatchStatus.NEAR_EXPIRY}'`,
);

export interface LockedSellableBatch {
  readonly id: string;
  readonly productId: string;
  readonly batchCode: string;
  readonly expirationDate: Date;
  readonly availableQuantity: string;
  readonly status: BatchStatus;
  readonly isFlashSale: boolean;
  readonly flashSaleDiscountPercent: number | null;
}

export interface FefoAllocationItemInput {
  readonly productId: string;
  readonly quantityCents: number;
}

export interface PlannedBatchAllocation {
  readonly productId: string;
  readonly batchId: string;
  readonly allocatedCents: number;
  readonly allocatedQuantity: string;
  readonly isFlashSale: boolean;
  readonly flashSaleDiscountPercent: number | null;
}

export interface PlannedBatchUpdate {
  readonly batchId: string;
  readonly availableQuantity: string;
  readonly status: BatchStatus;
}

export interface FefoAllocationPlan {
  readonly allocations: readonly PlannedBatchAllocation[];
  readonly batchUpdates: readonly PlannedBatchUpdate[];
}

export interface FefoStockShortage {
  readonly productId: string;
  readonly requested: number;
  readonly available: number;
}

export type FefoPlanOutcome =
  | { readonly ok: true; readonly plan: FefoAllocationPlan }
  | {
      readonly ok: false;
      readonly shortages: readonly FefoStockShortage[];
      readonly allocations: readonly PlannedBatchAllocation[];
    };

export function toQuantityCents(value: string | number): number {
  return Math.round(Number(value) * 100);
}

export function formatQuantityFromCents(cents: number): string {
  return (cents / 100).toFixed(2);
}

export function formatOrderCalendarDateVn(date: Date): string {
  return formatVnCompactDate(date);
}

export function buildOrderCode(yyyymmdd: string): string {
  const bytes = randomBytes(ORDER_CODE_RANDOM_LENGTH);
  let suffix = "";
  for (const byte of bytes) {
    suffix += CROCKFORD_BASE32_ALPHABET[byte % 32];
  }
  return `${ORDER_CODE_PREFIX}-${yyyymmdd}-${suffix}`;
}

export function isOrderCodeUniqueViolation(error: unknown): boolean {
  const details = extractDatabaseErrorDetails(error);
  return (
    details.isDatabaseError &&
    details.code === PG_ERROR_CODE.UNIQUE_VIOLATION &&
    details.constraint === "orders_order_code_uidx"
  );
}

function buildSellableBatchesQuery(
  executor: DrizzleDB | DrizzleTx,
  productIds: readonly string[],
  now: Date,
) {
  const sortedProductIds = Array.from(new Set(productIds)).sort((a, b) =>
    a.localeCompare(b),
  );

  return executor
    .select({
      id: batches.id,
      productId: batches.productId,
      batchCode: batches.batchCode,
      expirationDate: batches.expirationDate,
      availableQuantity: batches.availableQuantity,
      status: batches.status,
      isFlashSale: batches.isFlashSale,
      flashSaleDiscountPercent: batches.flashSaleDiscountPercent,
    })
    .from(batches)
    .where(
      and(
        inArray(batches.productId, sortedProductIds),
        sql`${batches.status} IN (${SELLABLE_BATCH_STATUS_SQL})`,
        gt(batches.expirationDate, now),
        sql`${batches.availableQuantity} > 0`,
      ),
    )
    .orderBy(asc(batches.id));
}

export async function queryCandidateSellableBatches(
  executor: DrizzleDB | DrizzleTx,
  productIds: readonly string[],
  now: Date,
): Promise<LockedSellableBatch[]> {
  if (productIds.length === 0) {
    return [];
  }
  return buildSellableBatchesQuery(executor, productIds, now);
}

export async function lockCandidateSellableBatches(
  tx: DrizzleTx,
  productIds: readonly string[],
  now: Date,
): Promise<LockedSellableBatch[]> {
  // Lock all candidate sellable batches across every order item in one ascending-ID query to eliminate crossed-item deadlocks.
  return buildSellableBatchesQuery(tx, productIds, now).for("update");
}

export function resolveBatchUnitPriceVnd(
  product: { readonly basePrice: number; readonly salePrice: number | null },
  batch: {
    readonly isFlashSale: boolean;
    readonly flashSaleDiscountPercent: number | null;
  },
): number {
  if (batch.isFlashSale && batch.flashSaleDiscountPercent !== null) {
    return computeFlashSaleUnitPriceVnd(
      product.basePrice,
      batch.flashSaleDiscountPercent,
    );
  }
  return product.salePrice ?? product.basePrice;
}

export function planFefoAllocations(
  items: readonly FefoAllocationItemInput[],
  candidateBatches: readonly LockedSellableBatch[],
): FefoPlanOutcome {
  const batchesByProduct = new Map<string, LockedSellableBatch[]>();
  const remainingCentsByBatchId = new Map<string, number>();

  for (const batch of candidateBatches) {
    remainingCentsByBatchId.set(
      batch.id,
      toQuantityCents(batch.availableQuantity),
    );
    const list = batchesByProduct.get(batch.productId);
    if (list) {
      list.push(batch);
    } else {
      batchesByProduct.set(batch.productId, [batch]);
    }
  }

  for (const list of batchesByProduct.values()) {
    list.sort((a, b) => {
      const expDiff = a.expirationDate.getTime() - b.expirationDate.getTime();
      return expDiff !== 0 ? expDiff : a.id.localeCompare(b.id);
    });
  }

  const allocations: PlannedBatchAllocation[] = [];
  const touchedBatches = new Map<string, LockedSellableBatch>();
  const shortages: FefoStockShortage[] = [];

  for (const item of items) {
    const requestedCents = item.quantityCents;
    let remainingNeededCents = requestedCents;
    const productBatches = batchesByProduct.get(item.productId) ?? [];

    const availableForProductCents = productBatches.reduce(
      (sum, batch) => sum + (remainingCentsByBatchId.get(batch.id) ?? 0),
      0,
    );

    if (availableForProductCents < requestedCents) {
      shortages.push({
        productId: item.productId,
        requested: requestedCents / 100,
        available: availableForProductCents / 100,
      });
      continue;
    }

    for (const batch of productBatches) {
      if (remainingNeededCents === 0) {
        break;
      }

      const batchRemainingCents = remainingCentsByBatchId.get(batch.id) ?? 0;
      if (batchRemainingCents <= 0) {
        continue;
      }

      const takeCents = Math.min(remainingNeededCents, batchRemainingCents);
      remainingCentsByBatchId.set(batch.id, batchRemainingCents - takeCents);
      remainingNeededCents -= takeCents;
      touchedBatches.set(batch.id, batch);

      allocations.push({
        productId: item.productId,
        batchId: batch.id,
        allocatedCents: takeCents,
        allocatedQuantity: formatQuantityFromCents(takeCents),
        isFlashSale: batch.isFlashSale,
        flashSaleDiscountPercent: batch.flashSaleDiscountPercent,
      });
    }
  }

  if (shortages.length > 0) {
    return { ok: false, shortages, allocations };
  }

  const batchUpdates: PlannedBatchUpdate[] = [];
  for (const batch of touchedBatches.values()) {
    const nextAvailableCents = remainingCentsByBatchId.get(batch.id) ?? 0;
    batchUpdates.push({
      batchId: batch.id,
      availableQuantity: formatQuantityFromCents(nextAvailableCents),
      status: nextAvailableCents === 0 ? BatchStatus.SOLD_OUT : batch.status,
    });
  }

  return { ok: true, plan: { allocations, batchUpdates } };
}

export async function applyFefoAllocations(
  tx: DrizzleTx,
  plan: FefoAllocationPlan,
  insertedItemIdByKey: ReadonlyMap<string, string>,
  now: Date,
  resolveOrderItemKey: (allocation: PlannedBatchAllocation) => string = (
    allocation,
  ) => allocation.productId,
): Promise<void> {
  if (plan.allocations.length > 0) {
    await tx.insert(batchAllocations).values(
      plan.allocations.map((allocation) => {
        const key = resolveOrderItemKey(allocation);
        const orderItemId = insertedItemIdByKey.get(key);
        if (!orderItemId) {
          throw new Error(
            `Missing inserted order item for allocation key ${key}.`,
          );
        }

        return {
          orderItemId,
          batchId: allocation.batchId,
          allocatedQuantity: allocation.allocatedQuantity,
          allocatedAt: now,
          releasedAt: null,
        };
      }),
    );
  }

  for (const update of plan.batchUpdates) {
    await tx
      .update(batches)
      .set({
        availableQuantity: update.availableQuantity,
        status: update.status,
        ...(update.status === BatchStatus.SOLD_OUT
          ? { isFlashSale: false, flashSaleDiscountPercent: null }
          : {}),
        updatedAt: now,
      })
      .where(eq(batches.id, update.batchId));
  }
}
