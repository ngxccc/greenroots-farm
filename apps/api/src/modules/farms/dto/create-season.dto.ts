import { createZodDto } from "nestjs-zod";
import { z } from "zod";
import { MESSAGES } from "@/common/constants/messages.constant";
import {
  zIsoDate,
  zSanitizedString,
  zUuidV7,
} from "@/common/schemas/zod-primitives";

export const createSeasonSchema = z
  .object({
    plotId: zUuidV7(),
    seasonName: zSanitizedString({ min: 1, max: 255 }),
    startDate: zIsoDate(),
    expectedHarvestDate: zIsoDate(),
  })
  .strict()
  .refine((data) => data.startDate <= data.expectedHarvestDate, {
    path: ["expectedHarvestDate"],
    message: MESSAGES.VALIDATION.SEASON_DATE_RANGE_INVALID,
  });

export type CreateSeasonInput = z.infer<typeof createSeasonSchema>;

export class CreateSeasonDto extends createZodDto(createSeasonSchema) {
  public static readonly zodSchema = createSeasonSchema;
}
