import { DeliveryDay } from "@greenroots/shared";
import { z } from "zod";
import type { components } from "@/types/api-schema";

export type SubscriptionDto = components["schemas"]["SubscriptionDto"];

export type CreateSubscriptionCheckoutDto =
  components["schemas"]["CreateSubscriptionCheckoutDto"];

export const createSubscriptionCheckoutInputSchema = z
  .object({
    idempotencyKey: z.uuid(),
    planId: z.uuid(),
    addressId: z.uuid().optional(),
    deliveryDay: z.enum([
      DeliveryDay.TUESDAY,
      DeliveryDay.FRIDAY,
      DeliveryDay.BOTH,
    ]),
  })
  .strict();

export type CreateSubscriptionCheckoutInput = z.infer<
  typeof createSubscriptionCheckoutInputSchema
>;

export const mockConfirmSubscriptionPayosInputSchema = z
  .object({
    subscriptionId: z.uuid("Mã gói đăng ký không hợp lệ."),
    paymentUrl: z.url("Liên kết thanh toán không hợp lệ."),
    amountVnd: z.number().int().positive("Số tiền thanh toán phải lớn hơn 0."),
    subscriptionCode: z.string().min(1, "Mã gói đăng ký không được để trống."),
  })
  .strict();

export type MockConfirmSubscriptionPayosInput = z.input<
  typeof mockConfirmSubscriptionPayosInputSchema
>;
