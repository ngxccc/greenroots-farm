import { createZodDto } from "nestjs-zod";
import { z } from "zod";
import {
  zPhoneNumber,
  zSanitizedString,
} from "@/common/schemas/zod-primitives";

export const addressInputFields = {
  receiverName: zSanitizedString({ min: 1, max: 100 }),
  phoneNumber: zPhoneNumber(),
  streetAddress: zSanitizedString({ min: 1, max: 500 }),
  placeId: z.string().trim().min(1).max(255),
} as const;

export const createAddressSchema = z
  .object({
    ...addressInputFields,
    isDefault: z.boolean().optional(),
  })
  .strict();

export type CreateAddressInput = z.infer<typeof createAddressSchema>;

export type CreateAddressDtoType = CreateAddressInput;

export class CreateAddressDto extends createZodDto(createAddressSchema) {
  public static readonly zodSchema = createAddressSchema;
}
