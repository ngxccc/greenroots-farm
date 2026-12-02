import { createZodDto } from "nestjs-zod";
import { z } from "zod";
import { zNumericString } from "@/common/schemas/zod-primitives";

export const listNearExpiryQuerySchema = z
  .object({
    page: zNumericString({ integer: true, min: 1 }).default(1),
    limit: zNumericString({ integer: true, min: 1, max: 100 }).default(20),
  })
  .strict();

export type ListNearExpiryQuery = z.infer<typeof listNearExpiryQuerySchema>;

export class ListNearExpiryQueryDto extends createZodDto(
  listNearExpiryQuerySchema,
) {
  public static readonly zodSchema = listNearExpiryQuerySchema;
}
