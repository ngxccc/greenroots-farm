import type { User } from "@/database/schemas/user.schema";
import { users } from "@/database/schemas/user.schema";

export const PROFILE_COLUMNS = {
  id: users.id,
  email: users.email,
  fullName: users.fullName,
  phone: users.phone,
  role: users.role,
  status: users.status,
  rewardPoints: users.rewardPoints,
  emailVerified: users.emailVerified,
  createdAt: users.createdAt,
  updatedAt: users.updatedAt,
} as const;

export const { rewardPoints: _rewardPoints, ...STAFF_USER_COLUMNS } =
  PROFILE_COLUMNS;

export type ProfileRow = Pick<User, keyof typeof PROFILE_COLUMNS>;
export type StaffUserRow = Pick<User, keyof typeof STAFF_USER_COLUMNS>;
