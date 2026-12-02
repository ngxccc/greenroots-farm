import { DELIVERY_DAY_LABELS, DeliveryDay } from "@greenroots/shared";

export const SUBSCRIPTION_DELIVERY_TIME_WINDOW = "06:30 – 09:00";

export interface SubscriptionDeliveryOption {
  readonly day: DeliveryDay;
  readonly label: string;
  readonly timeWindow: string;
}

export const SUBSCRIPTION_DELIVERY_OPTIONS: readonly SubscriptionDeliveryOption[] =
  [
    {
      day: DeliveryDay.TUESDAY,
      label: DELIVERY_DAY_LABELS[DeliveryDay.TUESDAY],
      timeWindow: SUBSCRIPTION_DELIVERY_TIME_WINDOW,
    },
    {
      day: DeliveryDay.FRIDAY,
      label: DELIVERY_DAY_LABELS[DeliveryDay.FRIDAY],
      timeWindow: SUBSCRIPTION_DELIVERY_TIME_WINDOW,
    },
    {
      day: DeliveryDay.BOTH,
      label: DELIVERY_DAY_LABELS[DeliveryDay.BOTH],
      timeWindow: SUBSCRIPTION_DELIVERY_TIME_WINDOW,
    },
  ];

export function calculateSubscriptionWeeks(
  totalDeliveries: number,
  deliveryDay: DeliveryDay,
): number {
  if (totalDeliveries <= 0) {
    return 0;
  }
  return deliveryDay === DeliveryDay.BOTH
    ? Math.ceil(totalDeliveries / 2)
    : totalDeliveries;
}

export function formatSubscriptionDurationLabel(
  totalDeliveries: number,
  deliveryDay: DeliveryDay,
): string {
  const weeks = calculateSubscriptionWeeks(totalDeliveries, deliveryDay);
  const tripsPerWeek = deliveryDay === DeliveryDay.BOTH ? 2 : 1;
  return `${weeks} tuần (${tripsPerWeek} chuyến/tuần)`;
}
