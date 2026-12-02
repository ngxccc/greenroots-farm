import { createZodDto } from "nestjs-zod";
import { z } from "zod";

export const shippingQuoteSchema = z.object({
  straightLineKm: z.number().nonnegative(),
  roadDistanceKm: z.number().nonnegative(),
  feeVnd: z.number().int().nonnegative().nullable(),
  isDeliverable: z.boolean(),
  isFreeShipping: z.boolean(),
  maxRadiusKm: z.number().positive(),
  subscriptionFreeRadiusKm: z.number().positive(),
});

export type ShippingQuote = z.infer<typeof shippingQuoteSchema>;

export class ShippingQuoteDto extends createZodDto(shippingQuoteSchema) {
  public static readonly zodSchema = shippingQuoteSchema;
}
