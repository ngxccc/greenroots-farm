import {
  ConflictException,
  type Logger,
  NotFoundException,
  UnprocessableEntityException,
} from "@nestjs/common";
import { and, asc, eq, inArray, isNull } from "drizzle-orm";
import {
  API_ERROR_CODES,
  BatchStatus,
  BUSINESS_RULES,
} from "@greenroots/shared";
import { env } from "@/common/config/env.config";
import { MESSAGES } from "@/common/constants/messages.constant";
import { TIME_IN_MS } from "@/common/constants/time.constant";
import type { DrizzleTx } from "@/database/database.module";
import { batchAllocations, batches, orderItems } from "@/database/schemas";
import type { FarmSettingsService } from "@/modules/farms/farm-settings.service";
import {
  formatQuantityFromCents,
  type lockCandidateSellableBatches,
  planFefoAllocations,
  toQuantityCents,
  type FefoAllocationPlan,
} from "../fefo-allocation.util";
import type { NormalizedCartItem } from "../orders.interface";

export function planFefoAllocationsOrThrow(
  items: readonly NormalizedCartItem[],
  candidateBatches: Awaited<ReturnType<typeof lockCandidateSellableBatches>>,
): FefoAllocationPlan {
  const outcome = planFefoAllocations(items, candidateBatches);
  if (!outcome.ok) {
    throw new ConflictException({
      code: API_ERROR_CODES.INSUFFICIENT_STOCK,
      detail: MESSAGES.ORDERS.INSUFFICIENT_STOCK,
      invalidParams: outcome.shortages.map((shortage) => ({
        name: "items",
        code: API_ERROR_CODES.INSUFFICIENT_STOCK,
        reason: MESSAGES.ORDERS.INSUFFICIENT_STOCK,
        params: shortage,
      })),
    });
  }

  return outcome.plan;
}

export async function releaseOrderAllocations(
  tx: DrizzleTx,
  orderId: string,
  hoursThreshold: number,
  now: Date,
): Promise<void> {
  const activeAllocations = await tx
    .select({
      id: batchAllocations.id,
      batchId: batchAllocations.batchId,
      allocatedQuantity: batchAllocations.allocatedQuantity,
    })
    .from(batchAllocations)
    .innerJoin(orderItems, eq(batchAllocations.orderItemId, orderItems.id))
    .where(
      and(eq(orderItems.orderId, orderId), isNull(batchAllocations.releasedAt)),
    );

  if (activeAllocations.length === 0) {
    return;
  }

  const restoredCentsByBatchId = new Map<string, number>();
  const allocationIds: string[] = [];

  for (const allocation of activeAllocations) {
    allocationIds.push(allocation.id);
    const cents = toQuantityCents(allocation.allocatedQuantity);
    restoredCentsByBatchId.set(
      allocation.batchId,
      (restoredCentsByBatchId.get(allocation.batchId) ?? 0) + cents,
    );
  }

  const sortedBatchIds = Array.from(restoredCentsByBatchId.keys()).sort(
    (a, b) => a.localeCompare(b),
  );

  // Lock batches in ascending ID order to avoid deadlocks with concurrent checkouts and expiry sweeps.
  const lockedBatches = await tx
    .select({
      id: batches.id,
      availableQuantity: batches.availableQuantity,
      expirationDate: batches.expirationDate,
      status: batches.status,
    })
    .from(batches)
    .where(inArray(batches.id, sortedBatchIds))
    .orderBy(asc(batches.id))
    .for("update");

  for (const batch of lockedBatches) {
    const restoredCents = restoredCentsByBatchId.get(batch.id) ?? 0;
    if (restoredCents <= 0) {
      continue;
    }

    const nextAvailableCents =
      toQuantityCents(batch.availableQuantity) + restoredCents;
    const nextStatus = resolveBatchStatusAfterRestore(
      batch.expirationDate,
      hoursThreshold,
      now,
    );

    await tx
      .update(batches)
      .set({
        availableQuantity: formatQuantityFromCents(nextAvailableCents),
        status: nextStatus,
        ...(nextStatus === BatchStatus.EXPIRED
          ? { isFlashSale: false, flashSaleDiscountPercent: null }
          : {}),
        updatedAt: now,
      })
      .where(eq(batches.id, batch.id));
  }

  await tx
    .update(batchAllocations)
    .set({ releasedAt: now })
    .where(
      and(
        inArray(batchAllocations.id, allocationIds),
        isNull(batchAllocations.releasedAt),
      ),
    );
}

export function resolveBatchStatusAfterRestore(
  expirationDate: Date,
  hoursThreshold: number,
  now: Date,
): BatchStatus {
  const remainingMs = expirationDate.getTime() - now.getTime();
  if (remainingMs <= 0) {
    return BatchStatus.EXPIRED;
  }
  if (remainingMs < hoursThreshold * TIME_IN_MS.HOUR) {
    return BatchStatus.NEAR_EXPIRY;
  }
  return BatchStatus.IN_STOCK;
}

export async function resolveHoursThreshold(
  farmSettingsService: FarmSettingsService,
  logger: Logger,
): Promise<number> {
  try {
    const settings = await farmSettingsService.getSettings();
    const hoursThreshold = settings.flashSaleConfig.hoursThreshold;

    if (!Number.isFinite(hoursThreshold) || hoursThreshold <= 0) {
      throw new UnprocessableEntityException({
        code: API_ERROR_CODES.FARM_FLASH_SALE_CONFIG_INVALID,
        detail: MESSAGES.FARMS.FLASH_SALE_CONFIG_INVALID,
      });
    }

    return hoursThreshold;
  } catch (error) {
    if (error instanceof NotFoundException && env.NODE_ENV !== "production") {
      logger.warn(
        `Farm settings not found in ${env.NODE_ENV}; falling back to default ${BUSINESS_RULES.FLASH_SALE_HOURS_THRESHOLD}h threshold.`,
      );
      return BUSINESS_RULES.FLASH_SALE_HOURS_THRESHOLD;
    }

    throw error;
  }
}
