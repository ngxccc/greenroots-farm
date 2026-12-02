import { BUSINESS_RULES } from "@greenroots/shared";
import { createZodDto } from "nestjs-zod";
import { z } from "zod";
import { MESSAGES } from "@/common/constants/messages.constant";
import { zDecimalQuantity, zUuidV7 } from "@/common/schemas/zod-primitives";
import { shippingQuoteSchema } from "@/modules/shipping/dto";
import {
  CART_ITEM_ISSUES,
  MAX_CART_LINE_ITEMS,
  ORDER_ITEM_MAX_QUANTITY,
} from "../orders.constant";

export const cartLineItemInputSchema = z
  .object({
    productId: zUuidV7(),
    quantity: zDecimalQuantity({
      min: BUSINESS_RULES.ORDER_ITEM_MIN_QUANTITY,
      max: ORDER_ITEM_MAX_QUANTITY,
    }),
  })
  .strict();

export const validateCartRequestSchema = z
  .object({
    items: z
      .array(cartLineItemInputSchema)
      .min(1, { message: MESSAGES.VALIDATION.MIN_VALUE })
      .max(MAX_CART_LINE_ITEMS, { message: MESSAGES.VALIDATION.MAX_VALUE }),
    addressId: zUuidV7().optional(),
    placeId: z
      .string()
      .trim()
      .min(1, { message: MESSAGES.VALIDATION.REQUIRED })
      .max(255, { message: MESSAGES.VALIDATION.MAX_LENGTH })
      .optional(),
    loyaltyPoints: z.number().int().nonnegative().default(0),
    clientTotalVnd: z.number().int().nonnegative().optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.addressId !== undefined && data.placeId !== undefined) {
      ctx.addIssue({
        code: "custom",
        path: ["placeId"],
        message: MESSAGES.VALIDATION.SHIPPING_QUOTE_TARGET_XOR,
      });
    }
  });

export const validatedCartItemSchema = z.object({
  productId: zUuidV7(),
  name: z.string().nullable(),
  slug: z.string().nullable(),
  unit: z.string().nullable(),
  requestedQuantity: z.number().positive(),
  availableQuantity: z.number().nonnegative(),
  unitPriceVnd: z.number().int().nonnegative(),
  lineTotalVnd: z.number().int().nonnegative(),
  isAvailable: z.boolean(),
  issue: z.enum(CART_ITEM_ISSUES).nullable(),
});

export const validateCartResponseSchema = z.object({
  isValid: z.boolean(),
  meetsMinOrderValue: z.boolean(),
  minOrderValueVnd: z.number().int().positive(),
  items: z.array(validatedCartItemSchema),
  subtotalVnd: z.number().int().nonnegative(),
  shipping: shippingQuoteSchema.nullable(),
  requestedLoyaltyPoints: z.number().int().nonnegative(),
  appliedLoyaltyPoints: z.number().int().nonnegative(),
  availableLoyaltyPoints: z.number().int().nonnegative(),
  discountAmountVnd: z.number().int().nonnegative(),
  totalAmountVnd: z.number().int().nonnegative(),
});

export type ValidateCartRequestInput = z.infer<
  typeof validateCartRequestSchema
>;

export type ValidateCartResponse = z.infer<typeof validateCartResponseSchema>;

export type ValidatedCartItem = z.infer<typeof validatedCartItemSchema>;

export class ValidateCartRequestDto extends createZodDto(
  validateCartRequestSchema,
) {
  public static readonly zodSchema = validateCartRequestSchema;
}

export class ValidateCartResponseDto extends createZodDto(
  validateCartResponseSchema,
) {
  public static readonly zodSchema = validateCartResponseSchema;
}
