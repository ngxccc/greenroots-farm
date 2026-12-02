import { createZodDto } from "nestjs-zod";
import { z } from "zod";
import { BatchStatus } from "@greenroots/shared";
import { zUuidV7 } from "@/common/schemas/zod-primitives";
import { PICK_LIST_ALLOWED_STATUSES } from "../orders.constant";

export const pickListBatchItemSchema = z.object({
  batchId: zUuidV7(),
  batchCode: z.string(),
  expirationDate: z.iso.datetime(),
  batchStatus: z.enum(BatchStatus),
  isExpired: z.boolean(),
  productId: zUuidV7(),
  productName: z.string(),
  unit: z.string(),
  allocatedQuantity: z.number().positive(),
});

export const orderPickListSchema = z.object({
  orderId: zUuidV7(),
  orderCode: z.string(),
  orderStatus: z.enum(PICK_LIST_ALLOWED_STATUSES),
  generatedAt: z.iso.datetime(),
  batches: z.array(pickListBatchItemSchema).min(1),
});

export type PickListBatchItemProjection = z.infer<
  typeof pickListBatchItemSchema
>;

export type OrderPickListProjection = z.infer<typeof orderPickListSchema>;

export class PickListBatchItemDto extends createZodDto(
  pickListBatchItemSchema,
) {
  public static readonly zodSchema = pickListBatchItemSchema;
}

export class OrderPickListDto extends createZodDto(orderPickListSchema) {
  public static readonly zodSchema = orderPickListSchema;
}
