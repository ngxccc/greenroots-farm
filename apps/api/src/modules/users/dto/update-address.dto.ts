import { createZodDto } from "nestjs-zod";
import { z } from "zod";
import { MESSAGES } from "@/common/constants/messages.constant";
import { addressInputFields } from "./create-address.dto";

export const updateAddressSchema = z
  .object({
    receiverName: addressInputFields.receiverName.optional(),
    phoneNumber: addressInputFields.phoneNumber.optional(),
    streetAddress: addressInputFields.streetAddress.optional(),
    placeId: addressInputFields.placeId.optional(),
  })
  .strict()
  .refine(
    (data) =>
      data.receiverName !== undefined ||
      data.phoneNumber !== undefined ||
      data.streetAddress !== undefined ||
      data.placeId !== undefined,
    {
      message: MESSAGES.VALIDATION.AT_LEAST_ONE_ADDRESS_FIELD,
    },
  );

type AtLeastOne<T> = {
  [K in keyof T]-?: Required<Pick<T, K>> & Omit<T, K>;
}[keyof T];

export type UpdateAddressInput = AtLeastOne<
  z.infer<typeof updateAddressSchema>
>;

export type UpdateAddressDtoType = UpdateAddressInput;

export class UpdateAddressDto extends createZodDto(updateAddressSchema) {
  public static readonly zodSchema = updateAddressSchema;
}
