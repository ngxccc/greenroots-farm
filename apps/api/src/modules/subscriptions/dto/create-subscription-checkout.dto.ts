import { createZodDto } from "nestjs-zod";
import { z } from "zod";
import { DeliveryDay } from "@greenroots/shared";
import { zUuidV7 } from "@/common/schemas/zod-primitives";

export const createSubscriptionCheckoutSchema = z
  .object({
    planId: zUuidV7(),
    addressId: zUuidV7().optional(),
    deliveryDay: z.enum(DeliveryDay),
  })
  .strict();

export type CreateSubscriptionCheckoutInput = z.infer<
  typeof createSubscriptionCheckoutSchema
>;

export class CreateSubscriptionCheckoutDto extends createZodDto(
  createSubscriptionCheckoutSchema,
) {
  public static readonly zodSchema = createSubscriptionCheckoutSchema;
}
