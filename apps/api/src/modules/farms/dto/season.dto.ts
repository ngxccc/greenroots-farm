import { createZodDto } from "nestjs-zod";
import { z } from "zod";
import { SeasonStatus } from "@greenroots/shared";
import { zIsoDate, zUuidV7 } from "@/common/schemas/zod-primitives";

export const seasonPlotSummarySchema = z.object({
  id: zUuidV7(),
  plotCode: z.string(),
  name: z.string(),
  areaSqm: z.number(),
  deletedAt: z.iso.datetime().nullable(),
});

export type SeasonPlotSummary = z.infer<typeof seasonPlotSummarySchema>;

export const seasonSchema = z.object({
  id: zUuidV7(),
  plotId: zUuidV7(),
  seasonName: z.string(),
  startDate: zIsoDate(),
  expectedHarvestDate: zIsoDate(),
  status: z.enum(SeasonStatus),
  plot: seasonPlotSummarySchema,
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

export type SeasonProjection = z.infer<typeof seasonSchema>;

export class SeasonDto extends createZodDto(seasonSchema) {
  public static readonly zodSchema = seasonSchema;
}
