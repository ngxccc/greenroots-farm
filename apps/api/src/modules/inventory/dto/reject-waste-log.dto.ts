import { createZodDto } from "nestjs-zod";
import { z } from "zod";
import { zSanitizedString } from "@/common/schemas/zod-primitives";
import { WASTE_LOG_REJECTION_REASON_MAX_LENGTH } from "../inventory.constant";

export const rejectWasteLogSchema = z
  .object({
    rejectionReason: zSanitizedString({
      min: 1,
      max: WASTE_LOG_REJECTION_REASON_MAX_LENGTH,
    }),
  })
  .strict();

export type RejectWasteLogInput = z.infer<typeof rejectWasteLogSchema>;

export class RejectWasteLogDto extends createZodDto(rejectWasteLogSchema) {
  public static readonly zodSchema = rejectWasteLogSchema;
}
