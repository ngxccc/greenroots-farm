import { createZodDto } from "nestjs-zod";
import { z } from "zod";
import { STAFF_ROLES, UserStatus } from "@greenroots/shared";
import { zUuidV7 } from "@/common/schemas/zod-primitives";

export const staffMemberSchema = z.object({
  id: zUuidV7(),
  email: z.string(),
  fullName: z.string().min(1).max(100),
  phone: z.string().nullable(),
  role: z.enum(STAFF_ROLES),
  status: z.enum(UserStatus),
  emailVerified: z.boolean(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

export type StaffMember = z.infer<typeof staffMemberSchema>;

export class StaffMemberDto extends createZodDto(staffMemberSchema) {
  public static readonly zodSchema = staffMemberSchema;
}
