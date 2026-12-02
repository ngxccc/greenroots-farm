import { createZodDto } from "nestjs-zod";
import { z } from "zod";
import {
  ComplaintCategory,
  ComplaintRefundChannel,
  ComplaintResolution,
  ComplaintStatus,
  PaymentMethod,
} from "@greenroots/shared";
import { zUuidV7 } from "@/common/schemas/zod-primitives";

export const staffComplaintSchema = z.object({
  id: zUuidV7(),
  orderId: zUuidV7(),
  orderCode: z.string(),
  orderTotalVnd: z.number().int().nonnegative(),
  orderPaymentMethod: z.enum(PaymentMethod),
  orderDeliveredAt: z.iso.datetime().nullable(),
  customerId: zUuidV7(),
  customerName: z.string(),
  customerPhone: z.string().nullable(),
  category: z.enum(ComplaintCategory),
  affectedOrderItemIds: z.array(zUuidV7()),
  reason: z.string(),
  proofImageUrls: z.array(z.string()),
  proofVideoUrl: z.string().nullable(),
  status: z.enum(ComplaintStatus),
  resolution: z.enum(ComplaintResolution).nullable(),
  triagedBy: zUuidV7().nullable(),
  triagedAt: z.iso.datetime().nullable(),
  triageNote: z.string().nullable(),
  resolvedBy: zUuidV7().nullable(),
  resolvedAt: z.iso.datetime().nullable(),
  resolutionNote: z.string().nullable(),
  refundChannel: z.enum(ComplaintRefundChannel).nullable(),
  refundAmountVnd: z.number().int().positive().nullable(),
  replacementOrderId: zUuidV7().nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

export type StaffComplaintProjection = z.infer<typeof staffComplaintSchema>;

export class StaffComplaintDto extends createZodDto(staffComplaintSchema) {
  public static readonly zodSchema = staffComplaintSchema;
}
