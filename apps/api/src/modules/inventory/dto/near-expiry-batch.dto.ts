import { createZodDto } from "nestjs-zod";
import { z } from "zod";
import {
  FLASH_SALE_DISCOUNT_MAX,
  FLASH_SALE_DISCOUNT_MIN,
} from "../inventory.constant";
import { batchSchema } from "./batch.dto";

export const nearExpiryBatchSchema = batchSchema.extend({
  basePriceVnd: z.number().int().nonnegative(),
  salePriceVnd: z.number().int().nonnegative().nullable(),
  effectiveDiscountPercent: z
    .number()
    .int()
    .min(FLASH_SALE_DISCOUNT_MIN)
    .max(FLASH_SALE_DISCOUNT_MAX),
  rescuePriceVnd: z.number().int().nonnegative(),
  hoursRemaining: z.number().nonnegative(),
});

export type NearExpiryBatchProjection = z.infer<typeof nearExpiryBatchSchema>;

export class NearExpiryBatchDto extends createZodDto(nearExpiryBatchSchema) {
  public static readonly zodSchema = nearExpiryBatchSchema;
}
