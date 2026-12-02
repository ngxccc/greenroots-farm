import { createZodDto } from "nestjs-zod";
import { z } from "zod";
import { SubscriptionStatus } from "@greenroots/shared";
import { zNumericString } from "@/common/schemas/zod-primitives";

export const listMySubscriptionsQuerySchema = z
  .object({
    status: z.enum(SubscriptionStatus).optional(),
    page: zNumericString({ integer: true, min: 1 }).default(1),
    limit: zNumericString({ integer: true, min: 1, max: 100 }).default(20),
  })
  .strict();

export type ListMySubscriptionsQuery = z.infer<
  typeof listMySubscriptionsQuerySchema
>;

export class ListMySubscriptionsQueryDto extends createZodDto(
  listMySubscriptionsQuerySchema,
) {
  public static readonly zodSchema = listMySubscriptionsQuerySchema;
}
