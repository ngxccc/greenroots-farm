import { createZodDto } from "nestjs-zod";
import { z } from "zod";
import { OrderStatus, PaymentMethod, PaymentStatus } from "@greenroots/shared";
import { zUuidV7 } from "@/common/schemas/zod-primitives";

export const orderItemSchema = z.object({
  id: zUuidV7(),
  productId: zUuidV7(),
  productName: z.string(),
  productSlug: z.string(),
  productImageUrl: z.string().nullable(),
  unit: z.string(),
  quantity: z.number().positive(),
  unitPriceVnd: z.number().int().nonnegative(),
  lineTotalVnd: z.number().int().nonnegative(),
});

export const orderSchema = z.object({
  id: zUuidV7(),
  orderCode: z.string(),
  orderStatus: z.enum(OrderStatus),
  paymentMethod: z.enum(PaymentMethod),
  paymentStatus: z.enum(PaymentStatus),
  receiverName: z.string(),
  receiverPhone: z.string(),
  shippingAddress: z.string(),
  shippingDistanceKm: z.number().nonnegative(),
  shippingFeeVnd: z.number().int().nonnegative(),
  subtotalVnd: z.number().int().nonnegative(),
  discountAmountVnd: z.number().int().nonnegative(),
  loyaltyPointsUsed: z.number().int().nonnegative(),
  totalAmountVnd: z.number().int().nonnegative(),
  paymentUrl: z.string().nullable(),
  reservationExpiresAt: z.iso.datetime().nullable(),
  deliveredAt: z.iso.datetime().nullable(),
  items: z.array(orderItemSchema),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

export type OrderItemProjection = z.infer<typeof orderItemSchema>;

export type OrderProjection = z.infer<typeof orderSchema>;

export class OrderItemDto extends createZodDto(orderItemSchema) {
  public static readonly zodSchema = orderItemSchema;
}

export class OrderDto extends createZodDto(orderSchema) {
  public static readonly zodSchema = orderSchema;
}
