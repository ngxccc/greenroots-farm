import { Module } from "@nestjs/common";
import { FarmsModule } from "@/modules/farms/farms.module";
import { PaymentsModule } from "@/modules/payments/payments.module";
import { ShippingModule } from "@/modules/shipping/shipping.module";
import { SubscriptionsModule } from "@/modules/subscriptions/subscriptions.module";
import { UsersModule } from "@/modules/users/users.module";
import { OrdersController } from "./orders.controller";
import { OrdersExpiryService } from "./orders-expiry.service";
import { OrdersService } from "./orders.service";

/**
 * Customer orders domain module hosting cart validation and retail checkout.
 */
@Module({
  imports: [
    UsersModule,
    FarmsModule,
    ShippingModule,
    PaymentsModule,
    SubscriptionsModule,
  ],
  controllers: [OrdersController],
  providers: [OrdersService, OrdersExpiryService],
  exports: [OrdersService],
})
export class OrdersModule {}
