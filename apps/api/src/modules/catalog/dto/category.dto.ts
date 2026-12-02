import { createZodDto } from "nestjs-zod";
import { z } from "zod";
import { zUuidV7 } from "@/common/schemas/zod-primitives";

export const categorySchema = z.object({
  id: zUuidV7(),
  name: z.string(),
  slug: z.string(),
  description: z.string().nullable(),
  parentId: zUuidV7().nullable(),
  sortOrder: z.number().int(),
  isActive: z.boolean(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

export type CategoryProjection = z.infer<typeof categorySchema>;

export class CategoryDto extends createZodDto(categorySchema) {
  public static readonly zodSchema = categorySchema;
}
