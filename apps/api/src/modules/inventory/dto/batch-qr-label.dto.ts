import { createZodDto } from "nestjs-zod";
import { z } from "zod";

export const batchQrLabelPayloadSchema = z.object({
  batchCode: z.string(),
  productName: z.string(),
  unit: z.string(),
  harvestDate: z.iso.datetime(),
  expirationDate: z.iso.datetime(),
  qrValue: z.url(),
});

export const batchQrLabelSchema = z.object({
  batchCode: z.string(),
  traceUrl: z.url(),
  labelPayload: batchQrLabelPayloadSchema,
});

export type BatchQrLabelPayload = z.infer<typeof batchQrLabelPayloadSchema>;

export type BatchQrLabelProjection = z.infer<typeof batchQrLabelSchema>;

export class BatchQrLabelDto extends createZodDto(batchQrLabelSchema) {
  public static readonly zodSchema = batchQrLabelSchema;
}
