import { createZodDto } from "nestjs-zod";
import { z } from "zod";

export const placeSuggestionSchema = z.object({
  placeId: z.string().min(1),
  description: z.string().min(1),
  ward: z.string().min(1),
  streetName: z.string().optional(),
});

export type PlaceSuggestionDtoType = z.infer<typeof placeSuggestionSchema>;

export class PlaceSuggestionDto extends createZodDto(placeSuggestionSchema) {
  public static readonly zodSchema = placeSuggestionSchema;
}
