import { SubscriptionStatus } from "@greenroots/shared";
import type { SubscriptionDto } from "../schemas/subscription.schema";

export type SubscriptionPayosPanelPhase =
  | "pending"
  | "success"
  | "expired"
  | "none";

export const SUBSCRIPTION_STATUS_LABELS: Record<SubscriptionStatus, string> = {
  [SubscriptionStatus.PENDING_PAYMENT]: "Chờ thanh toán",
  [SubscriptionStatus.ACTIVE]: "Đang hoạt động",
  [SubscriptionStatus.PAUSED]: "Tạm dừng",
  [SubscriptionStatus.COMPLETED]: "Đã hoàn thành",
  [SubscriptionStatus.CANCELLED]: "Đã hủy",
};

export function resolveSubscriptionPayosPanelPhase(
  subscription: Pick<SubscriptionDto, "status">,
): SubscriptionPayosPanelPhase {
  switch (subscription.status) {
    case SubscriptionStatus.PENDING_PAYMENT:
      return "pending";
    case SubscriptionStatus.ACTIVE:
      return "success";
    case SubscriptionStatus.CANCELLED:
      return "expired";
    case SubscriptionStatus.PAUSED:
    case SubscriptionStatus.COMPLETED:
      return "none";
  }
}

export function computeSubscriptionShippingTotalVnd(
  subscription: Pick<
    SubscriptionDto,
    "shippingFeePerDeliveryVnd" | "totalDeliveries"
  >,
): number {
  return subscription.shippingFeePerDeliveryVnd * subscription.totalDeliveries;
}
