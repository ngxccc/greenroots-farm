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

  async listStaffOrders(
    query: ListStaffOrdersQuery,
  ): Promise<{ items: StaffOrderProjection[]; meta: PaginationMetaDto }> {
    return listStaffOrders(this.db, query);
  }

  async listMyOrders(
    sub: string,
    query: ListMyOrdersQuery,
  ): Promise<{ items: OrderProjection[]; meta: PaginationMetaDto }> {
    return listMyOrders(this.db, sub, query);
  }

  async getMyOrderById(sub: string, orderId: string): Promise<OrderProjection> {
    return getMyOrderById(this.db, sub, orderId, (orderRow) =>
      reconcilePendingPayosOrder(this.deps, orderRow),
    );
  }

  async cancelMyOrder(sub: string, orderId: string): Promise<OrderProjection> {
    return cancelMyOrder(this.deps, sub, orderId);
  }

  async confirmOrder(orderId: string): Promise<StaffOrderProjection> {
    return confirmOrder(this.db, orderId);
  }

  async updateOrderStatus(
    orderId: string,
    targetStatus: OrderStatus,
  ): Promise<StaffOrderProjection> {
    return updateOrderStatus(this.deps, orderId, targetStatus);
  }

  async expireStaleReservations(now: Date = new Date()): Promise<number> {
    return expireStaleReservations(this.deps, now);
  }

  async getOrderPickList(orderId: string): Promise<OrderPickListProjection> {
    return getOrderPickList(this.db, orderId);
  }

  async validateCart(
    sub: string,
    input: ValidateCartRequestInput,
  ): Promise<ValidateCartResponse> {
    return validateCart(this.deps, sub, input);
  }

  async checkout(
    sub: string,
    input: CheckoutRequestInput,
  ): Promise<OrderProjection> {
    return executeCheckout(this.deps, sub, input);
  }
}
