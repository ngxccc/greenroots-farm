import { createZodDto } from "nestjs-zod";
import { z } from "zod";
import { zUuidV7 } from "@/common/schemas/zod-primitives";
import { orderItemSchema, orderSchema } from "./order.dto";

export const batchAllocationSummarySchema = z.object({
  id: zUuidV7(),
  batchId: zUuidV7(),
  batchCode: z.string(),
  expirationDate: z.iso.datetime(),
  allocatedQuantity: z.number().positive(),
  releasedAt: z.iso.datetime().nullable(),
});

export const staffOrderItemSchema = orderItemSchema.extend({
  allocations: z.array(batchAllocationSummarySchema),
});

export const staffOrderSchema = orderSchema.extend({
  customerId: zUuidV7(),
  subscriptionId: zUuidV7().nullable(),
  items: z.array(staffOrderItemSchema),
});

export type BatchAllocationSummaryProjection = z.infer<
  typeof batchAllocationSummarySchema
>;

export type StaffOrderItemProjection = z.infer<typeof staffOrderItemSchema>;

export type StaffOrderProjection = z.infer<typeof staffOrderSchema>;

export class BatchAllocationSummaryDto extends createZodDto(
  batchAllocationSummarySchema,
) {
  public static readonly zodSchema = batchAllocationSummarySchema;
}

export class StaffOrderItemDto extends createZodDto(staffOrderItemSchema) {
  public static readonly zodSchema = staffOrderItemSchema;
}

export class StaffOrderDto extends createZodDto(staffOrderSchema) {
  public static readonly zodSchema = staffOrderSchema;
}
