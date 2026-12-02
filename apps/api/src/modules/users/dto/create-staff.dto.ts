import { createZodDto } from "nestjs-zod";
import { z } from "zod";
import { UserRole } from "@greenroots/shared";
import {
  zEmail,
  zFullName,
  zPhoneNumber,
} from "@/common/schemas/zod-primitives";

export const createStaffSchema = z
  .object({
    email: zEmail(),
    fullName: zFullName(),
    phone: zPhoneNumber().nullable().optional(),
    role: z.enum(UserRole),
  })
  .strict();

export type CreateStaffInput = z.infer<typeof createStaffSchema>;

export class CreateStaffDto extends createZodDto(createStaffSchema) {
  public static readonly zodSchema = createStaffSchema;
}
