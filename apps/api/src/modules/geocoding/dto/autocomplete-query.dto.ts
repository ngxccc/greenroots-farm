import { createZodDto } from "nestjs-zod";
import { z } from "zod";
import { MESSAGES } from "@/common/constants/messages.constant";

export const autocompleteQuerySchema = z
  .object({
    q: z
      .string()
      .trim()
      .min(3, { message: MESSAGES.VALIDATION.MIN_LENGTH })
      .max(200, { message: MESSAGES.VALIDATION.MAX_LENGTH }),
  })
  .strict();

export type AutocompleteQueryInput = z.infer<typeof autocompleteQuerySchema>;

export class AutocompleteQueryDto extends createZodDto(
  autocompleteQuerySchema,
) {
  public static readonly zodSchema = autocompleteQuerySchema;
}
