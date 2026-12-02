import { UserRole, WasteLogStatus } from "@greenroots/shared";
import type { components } from "@/types/api-schema";

export type WasteLogDto = components["schemas"]["WasteLogDto"];
export type RejectWasteLogDto = components["schemas"]["RejectWasteLogDto"];

export type WasteStatusFilter = WasteLogStatus | "all";

export const REJECTION_REASON_MAX_LENGTH = 500;

export const WASTE_STATUS_TABS: readonly {
  readonly value: WasteStatusFilter;
  readonly label: string;
}[] = [
  { value: WasteLogStatus.PENDING_APPROVAL, label: "Chờ duyệt" },
  { value: WasteLogStatus.APPROVED, label: "Đã duyệt" },
  { value: WasteLogStatus.REJECTED, label: "Từ chối" },
  { value: "all", label: "Tất cả" },
];

export interface WasteStatusMeta {
  readonly label: string;
  readonly badgeClassName: string;
}

export const WASTE_STATUS_META: Record<WasteLogStatus, WasteStatusMeta> = {
  [WasteLogStatus.PENDING_APPROVAL]: {
    label: "Chờ duyệt",
    badgeClassName: "border-amber-200 bg-amber-50 text-amber-800",
  },
  [WasteLogStatus.APPROVED]: {
    label: "Đã duyệt",
    badgeClassName: "border-emerald-200 bg-emerald-50 text-brand-dark",
  },
  [WasteLogStatus.REJECTED]: {
    label: "Từ chối",
    badgeClassName: "border-red-200 bg-red-50 text-red-700",
  },
};

export interface WasteReviewGuardResult {
  readonly canReview: boolean;
  readonly isSelfProposal: boolean;
  readonly reason: string | null;
}

export function evaluateWasteReviewGuard(
  wasteLog: Pick<WasteLogDto, "status" | "reporter">,
  currentUser:
    | { readonly id: string; readonly role: UserRole }
    | null
    | undefined,
): WasteReviewGuardResult {
  if (wasteLog.status !== WasteLogStatus.PENDING_APPROVAL) {
    return {
      canReview: false,
      isSelfProposal: false,
      reason: null,
    };
  }

  if (!currentUser) {
    return {
      canReview: false,
      isSelfProposal: false,
      reason: "Không xác định được tài khoản quản trị hiện tại.",
    };
  }

  if (
    currentUser.role !== UserRole.ADMIN &&
    currentUser.role !== UserRole.SUPER_ADMIN
  ) {
    return {
      canReview: false,
      isSelfProposal: false,
      reason:
        "Chỉ Quản trị viên mới có quyền phê duyệt hoặc từ chối phiếu xuất hủy.",
    };
  }

  if (currentUser.id === wasteLog.reporter.id) {
    return {
      canReview: false,
      isSelfProposal: true,
      reason:
        "Nguyên tắc 4 mắt: Bạn là người đề xuất phiếu xuất hủy này nên không thể tự phê duyệt hoặc từ chối.",
    };
  }

  return {
    canReview: true,
    isSelfProposal: false,
    reason: null,
  };
}

export type RejectionReasonValidation =
  | { readonly valid: true; readonly value: string }
  | { readonly valid: false; readonly error: string };

export function validateRejectionReason(
  rawReason: string,
): RejectionReasonValidation {
  const trimmed = rawReason.trim();
  if (trimmed.length === 0) {
    return {
      valid: false,
      error: "Vui lòng nhập lý do từ chối phiếu xuất hủy.",
    };
  }

  if (trimmed.length > REJECTION_REASON_MAX_LENGTH) {
    return {
      valid: false,
      error: `Lý do từ chối tối đa ${REJECTION_REASON_MAX_LENGTH} ký tự.`,
    };
  }

  return {
    valid: true,
    value: trimmed,
  };
}

export function isSafeProofMediaUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return false;
  }

  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export function filterSafeProofMediaUrls(
  mediaUrls: readonly string[],
): string[] {
  return mediaUrls.map((url) => url.trim()).filter(isSafeProofMediaUrl);
}

export function calculateRemainingAfterWaste(
  availableQuantity: number,
  discardedQuantity: number,
): {
  readonly remainingQuantity: number;
  readonly exceedsAvailable: boolean;
} {
  return {
    remainingQuantity: Math.max(0, availableQuantity - discardedQuantity),
    exceedsAvailable: discardedQuantity > availableQuantity,
  };
}

const WASTE_TIMESTAMP_FORMATTER = new Intl.DateTimeFormat("vi-VN", {
  dateStyle: "short",
  timeStyle: "short",
});

export function formatWasteTimestamp(iso: string | null): string {
  if (!iso) {
    return "—";
  }
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return "—";
  }
  return WASTE_TIMESTAMP_FORMATTER.format(date);
}
