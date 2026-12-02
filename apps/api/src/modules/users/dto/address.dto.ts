import { createZodDto } from "nestjs-zod";
import { z } from "zod";
import { zUuidV7 } from "@/common/schemas/zod-primitives";

export const addressSchema = z.object({
  id: zUuidV7(),
  receiverName: z.string().min(1).max(100),
  phoneNumber: z.string(),
  streetAddress: z.string().min(1).max(500),
  placeId: z.string().min(1).max(255),
  ward: z.string().min(1).max(100),
  city: z.string().min(1).max(100),
  isDefault: z.boolean(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

export type Address = z.infer<typeof addressSchema>;

export type AddressDtoType = Address;

export class AddressDto extends createZodDto(addressSchema) {
  public static readonly zodSchema = addressSchema;
}
