import {
  STAFF_ROLES,
  type StaffRole,
  type UserStatus,
} from "@greenroots/shared";
import type { components } from "@/types/api-schema";

type StaffMemberDto = components["schemas"]["StaffMemberDto"];

export type AdminRbacTab = "staff" | "farm";

export function parseAdminRbacTab(value: unknown): AdminRbacTab {
  return value === "farm" ? "farm" : "staff";
}

export const STAFF_ROLE_LABELS: Record<StaffRole, string> = {
  farm_staff: "Nhân viên nông trại",
  sales: "Nhân viên bán hàng",
  admin: "Quản trị viên",
  super_admin: "Quản trị cấp cao",
};

export const USER_STATUS_LABELS: Record<UserStatus, string> = {
  active: "Đang hoạt động",
  inactive: "Ngừng kích hoạt",
  suspended: "Đã khóa",
};

export const SELECTABLE_STAFF_ROLES: readonly StaffRole[] = STAFF_ROLES;

export interface StaffGuardResult {
  readonly allowed: boolean;
  readonly reason: string | null;
}

export function countActiveSuperAdmins(
  staffList: readonly Pick<StaffMemberDto, "role" | "status">[],
): number {
  return staffList.filter(
    (member) => member.role === "super_admin" && member.status === "active",
  ).length;
}

export function evaluateStaffRoleChangeGuard(params: {
  readonly actorId: string;
  readonly target: Pick<StaffMemberDto, "id" | "role" | "status">;
  readonly nextRole: StaffRole;
  readonly activeSuperAdminCount: number;
}): StaffGuardResult {
  const { actorId, target, nextRole, activeSuperAdminCount } = params;

  if (actorId === target.id && nextRole !== target.role) {
    return {
      allowed: false,
      reason: "Không thể tự thay đổi vai trò của chính mình.",
    };
  }

  const isLastActiveSuperAdmin =
    target.role === "super_admin" &&
    target.status === "active" &&
    activeSuperAdminCount <= 1;

  if (isLastActiveSuperAdmin && nextRole !== "super_admin") {
    return {
      allowed: false,
      reason:
        "Không thể hạ quyền Super Admin đang hoạt động cuối cùng của hệ thống.",
    };
  }

  return { allowed: true, reason: null };
}

export function evaluateStaffStatusChangeGuard(params: {
  readonly actorId: string;
  readonly target: Pick<StaffMemberDto, "id" | "role" | "status">;
  readonly nextStatus: UserStatus;
  readonly activeSuperAdminCount: number;
}): StaffGuardResult {
  const { actorId, target, nextStatus, activeSuperAdminCount } = params;

  if (actorId === target.id && nextStatus !== target.status) {
    return {
      allowed: false,
      reason: "Không thể tự khóa hoặc vô hiệu hóa tài khoản của chính mình.",
    };
  }

  const isLastActiveSuperAdmin =
    target.role === "super_admin" &&
    target.status === "active" &&
    activeSuperAdminCount <= 1;

  if (isLastActiveSuperAdmin && nextStatus !== "active") {
    return {
      allowed: false,
      reason:
        "Không thể khóa hoặc vô hiệu hóa Super Admin đang hoạt động cuối cùng.",
    };
  }

  return { allowed: true, reason: null };
}

export function evaluateResetCredentialsGuard(params: {
  readonly actorId: string;
  readonly target: Pick<StaffMemberDto, "id" | "status">;
}): StaffGuardResult {
  const { actorId, target } = params;

  if (actorId === target.id) {
    return {
      allowed: false,
      reason: "Không thể tự đặt lại thông tin đăng nhập cho chính mình.",
    };
  }

  if (target.status !== "active") {
    return {
      allowed: false,
      reason: "Chỉ có thể đặt lại mật khẩu cho tài khoản đang hoạt động.",
    };
  }

  return { allowed: true, reason: null };
}
