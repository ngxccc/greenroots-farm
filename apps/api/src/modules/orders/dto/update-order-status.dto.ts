import { createZodDto } from "nestjs-zod";
import { z } from "zod";
import { OrderStatus } from "@greenroots/shared";

export const updateOrderStatusRequestSchema = z
  .object({
    status: z.enum(OrderStatus),
  })
  .strict();

export type UpdateOrderStatusRequestInput = z.infer<
  typeof updateOrderStatusRequestSchema
>;

export class UpdateOrderStatusRequestDto extends createZodDto(
  updateOrderStatusRequestSchema,
) {
  public static readonly zodSchema = updateOrderStatusRequestSchema;
}
