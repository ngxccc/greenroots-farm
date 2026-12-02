import { createZodDto } from "nestjs-zod";
import { z } from "zod";
import { MESSAGES } from "@/common/constants/messages.constant";
import {
  FLASH_SALE_DISCOUNT_MAX,
  FLASH_SALE_DISCOUNT_MIN,
} from "../inventory.constant";

export const toggleBatchFlashSaleSchema = z
  .object({
    enabled: z.boolean(),
    discountPercent: z
      .number()
      .int({ message: MESSAGES.VALIDATION.INTEGER })
      .min(FLASH_SALE_DISCOUNT_MIN, { message: MESSAGES.VALIDATION.MIN_VALUE })
      .max(FLASH_SALE_DISCOUNT_MAX, { message: MESSAGES.VALIDATION.MAX_VALUE })
      .optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (!data.enabled && data.discountPercent !== undefined) {
      ctx.addIssue({
        code: "custom",
        path: ["discountPercent"],
        message: MESSAGES.VALIDATION.DISCOUNT_PERCENT_WHEN_DISABLED,
      });
    }
  });

export type ToggleBatchFlashSaleInput = z.infer<
  typeof toggleBatchFlashSaleSchema
>;

export class ToggleBatchFlashSaleDto extends createZodDto(
  toggleBatchFlashSaleSchema,
) {
  public static readonly zodSchema = toggleBatchFlashSaleSchema;
}
