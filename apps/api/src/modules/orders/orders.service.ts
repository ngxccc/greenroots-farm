import { Inject, Injectable, Logger } from "@nestjs/common";
import type { OrderStatus } from "@greenroots/shared";
import type { PaginationMetaDto } from "@/common/dto/api-response.dto";
import {
  DATABASE_CONNECTION,
  type DrizzleDB,
} from "@/database/database.module";
import { FarmSettingsService } from "@/modules/farms/farm-settings.service";
import { PAYMENT_DRIVER_TOKEN } from "@/modules/payments/payments.constant";
import type { PaymentDriver } from "@/modules/payments/payments.interface";
import { ShippingService } from "@/modules/shipping/shipping.service";
import { AddressService } from "@/modules/users/address.service";
import type {
  CheckoutRequestInput,
  ListMyOrdersQuery,
  ListStaffOrdersQuery,
  OrderPickListProjection,
  OrderProjection,
  StaffOrderProjection,
  ValidateCartRequestInput,
  ValidateCartResponse,
} from "./dto";
import { executeCheckout, validateCart } from "./internal/order-checkout";
import {
  cancelMyOrder,
  confirmOrder,
  expireStaleReservations,
  reconcilePendingPayosOrder,
  updateOrderStatus,
} from "./internal/order-lifecycle";
import {
  getMyOrderById,
  getOrderPickList,
  listMyOrders,
  listStaffOrders,
} from "./internal/order-queries";
import type { OrdersModuleDeps } from "./internal/order-types";

/**
 * Public facade for customer cart validation, retail checkout, order history,
 * and staff fulfillment (`ADR-0031`, `ADR-0032`, `ADR-0033`, `ADR-0038`).
 */
@Injectable()
export class OrdersService {
  private readonly logger = new Logger(OrdersService.name);

  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly db: DrizzleDB,
    private readonly addressService: AddressService,
    private readonly shippingService: ShippingService,
    private readonly farmSettingsService: FarmSettingsService,
    @Inject(PAYMENT_DRIVER_TOKEN)
    private readonly paymentDriver: PaymentDriver,
  ) {}

  private get deps(): OrdersModuleDeps {
    return {
      db: this.db,
      logger: this.logger,
      addressService: this.addressService,
      shippingService: this.shippingService,
      farmSettingsService: this.farmSettingsService,
      paymentDriver: this.paymentDriver,
    };
  }

  /**
   * Lists all customer and subscription orders for backoffice staff fulfillment (`GET /api/v1/orders`).
   */
  async listStaffOrders(
    query: ListStaffOrdersQuery,
  ): Promise<{ items: StaffOrderProjection[]; meta: PaginationMetaDto }> {
    return listStaffOrders(this.db, query);
  }

  /**
   * Lists the authenticated customer's orders with pagination, status filtering,
   * and deterministic sorting (`ADR-0032`).
   */
  async listMyOrders(
    sub: string,
    query: ListMyOrdersQuery,
  ): Promise<{ items: OrderProjection[]; meta: PaginationMetaDto }> {
    return listMyOrders(this.db, sub, query);
  }

  /**
   * Retrieves a single owned customer order with line items and totals (`ADR-0032`).
   */
  async getMyOrderById(sub: string, orderId: string): Promise<OrderProjection> {
    return getMyOrderById(this.db, sub, orderId, (orderRow) =>
      reconcilePendingPayosOrder(this.deps, orderRow),
    );
  }

  /**
   * Cancels an owned retail order prior to staff confirmation (`ADR-0038`, `INV-ORD-21`).
   */
  async cancelMyOrder(sub: string, orderId: string): Promise<OrderProjection> {
    return cancelMyOrder(this.deps, sub, orderId);
  }

  /**
   * Confirms a `pending_confirmation` order that already holds checkout-time FEFO allocations (`ADR-0038`).
   */
  async confirmOrder(orderId: string): Promise<StaffOrderProjection> {
    return confirmOrder(this.db, orderId);
  }

  /**
   * Advances or cancels an order strictly along the 8-state `OrderStatus` FSM (`ADR-0033`).
   */
  async updateOrderStatus(
    orderId: string,
    targetStatus: OrderStatus,
  ): Promise<StaffOrderProjection> {
    return updateOrderStatus(this.deps, orderId, targetStatus);
  }

  /**
   * Cancels up to `EXPIRY_SWEEP_BATCH_SIZE` expired reservations (`INV-ORD-22`).
   */
  async expireStaleReservations(now: Date = new Date()): Promise<number> {
    return expireStaleReservations(this.deps, now);
  }

  /**
   * Returns a read-only FEFO batch-grouped pick list for a confirmed, packing, or shipping order (`#87`).
   */
  async getOrderPickList(orderId: string): Promise<OrderPickListProjection> {
    return getOrderPickList(this.db, orderId);
  }

  /**
   * Validates cart items, live sellable stock, delivery quote, loyalty cap,
   * and minimum order value without mutating persisted state.
   */
  async validateCart(
    sub: string,
    input: ValidateCartRequestInput,
  ): Promise<ValidateCartResponse> {
    return validateCart(this.deps, sub, input);
  }

  /**
   * Executes retail checkout for COD or PayOS (`ADR-0031`, `ADR-0038`, `ADR-0042`).
   */
  async checkout(
    sub: string,
    input: CheckoutRequestInput,
  ): Promise<OrderProjection> {
    return executeCheckout(this.deps, sub, input);
  }
}
