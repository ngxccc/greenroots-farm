import type { Logger } from "@nestjs/common";
import type { ProductImageUrls } from "@greenroots/shared";
import type { DrizzleDB } from "@/database/database.module";
import { orders } from "@/database/schemas";
import type { FarmSettingsService } from "@/modules/farms/farm-settings.service";
import type { PaymentDriver } from "@/modules/payments/payments.interface";
import type { ShippingService } from "@/modules/shipping/shipping.service";
import type { AddressService } from "@/modules/users/address.service";
import type { CartItemIssue } from "../orders.constant";
import type { NormalizedCartItem } from "../orders.interface";

export const ORDER_COLUMNS = {
  id: orders.id,
  customerId: orders.customerId,
  subscriptionId: orders.subscriptionId,
  orderCode: orders.orderCode,
  orderStatus: orders.orderStatus,
  paymentMethod: orders.paymentMethod,
  paymentStatus: orders.paymentStatus,
  reservationExpiresAt: orders.reservationExpiresAt,
  deliveredAt: orders.deliveredAt,
  receiverName: orders.receiverName,
  receiverPhone: orders.receiverPhone,
  shippingAddress: orders.shippingAddress,
  shippingDistanceKm: orders.shippingDistanceKm,
  shippingFee: orders.shippingFee,
  subtotal: orders.subtotal,
  discountAmount: orders.discountAmount,
  loyaltyPointsUsed: orders.loyaltyPointsUsed,
  totalAmount: orders.totalAmount,
  createdAt: orders.createdAt,
  updatedAt: orders.updatedAt,
} as const;

export type OrderRow = Pick<
  typeof orders.$inferSelect,
  keyof typeof ORDER_COLUMNS
>;

export interface OrderItemWithProductRow {
  readonly id: string;
  readonly orderId: string;
  readonly productId: string;
  readonly quantity: string;
  readonly unitPrice: number;
  readonly productName: string;
  readonly productSlug: string;
  readonly productImageUrls: ProductImageUrls | null;
  readonly unit: string;
}

export interface CatalogProductStockRow {
  readonly id: string;
  readonly name: string;
  readonly slug: string;
  readonly imageUrls: ProductImageUrls | null;
  readonly unit: string;
  readonly basePrice: number;
  readonly salePrice: number | null;
  readonly isActive: boolean;
  readonly deletedAt: Date | null;
  readonly categoryIsActive: boolean;
  readonly categoryDeletedAt: Date | null;
  readonly availableQuantity: string | number;
}

export interface EvaluatedCartItem {
  readonly normalized: NormalizedCartItem;
  readonly row: CatalogProductStockRow | undefined;
  readonly isSellableSku: boolean;
  readonly availableQuantity: number;
  readonly availableCents: number;
  readonly unitPriceVnd: number;
  readonly lineTotalVnd: number;
  readonly isAvailable: boolean;
  readonly issue: CartItemIssue | null;
}

export interface ComputedOrderTotals {
  readonly subtotalVnd: number;
  readonly loyaltyPointsUsed: number;
  readonly discountAmountVnd: number;
  readonly totalAmountVnd: number;
}

export interface OrdersModuleDeps {
  readonly db: DrizzleDB;
  readonly logger: Logger;
  readonly addressService: AddressService;
  readonly shippingService: ShippingService;
  readonly farmSettingsService: FarmSettingsService;
  readonly paymentDriver: PaymentDriver;
}
