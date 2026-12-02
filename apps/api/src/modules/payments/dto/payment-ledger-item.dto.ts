import { createZodDto } from "nestjs-zod";
import { z } from "zod";
import {
  PaymentMethod,
  PaymentStatus,
  PaymentTransactionType,
} from "@greenroots/shared";
import { zUuidV7 } from "@/common/schemas/zod-primitives";

export const paymentLedgerItemSchema = z.object({
  id: zUuidV7(),
  orderId: zUuidV7().nullable(),
  orderCode: z.string().nullable(),
  subscriptionId: zUuidV7().nullable(),
  subscriptionCode: z.string().nullable(),
  amountVnd: z.number().int().nonnegative(),
  paymentMethod: z.enum(PaymentMethod),
  status: z.enum(PaymentStatus),
  transactionType: z.enum(PaymentTransactionType),
  payosOrderCode: z.number().int().nullable(),
  referenceCode: z.string().nullable(),
  verifiedBy: zUuidV7().nullable(),
  verifiedByName: z.string().nullable(),
  paidAt: z.iso.datetime().nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

export type PaymentLedgerItemProjection = z.infer<
  typeof paymentLedgerItemSchema
>;

export class PaymentLedgerItemDto extends createZodDto(
  paymentLedgerItemSchema,
) {
  public static readonly zodSchema = paymentLedgerItemSchema;
}
