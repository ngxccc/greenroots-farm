import "reflect-metadata";
import { describe, expect, it } from "bun:test";
import { Global, Inject, Injectable, Module, type Type } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { RedisService } from "@/common/services/redis.service";
import { FarmSettingsService } from "@/modules/farms/farm-settings.service";
import { FarmsModule } from "@/modules/farms/farms.module";
import { TraceCacheService } from "@/modules/farms/trace-cache.service";
import { GeocodingModule } from "@/modules/geocoding/geocoding.module";
import { GeocodingService } from "@/modules/geocoding/geocoding.service";
import { AddressService } from "@/modules/users/address.service";
import { UsersModule } from "@/modules/users/users.module";
import { SHIPPING_DRIVER_TOKEN } from "./shipping.constant";
import { ShippingModule } from "./shipping.module";
import { ShippingService } from "./shipping.service";

@Global()
@Module({
  providers: [{ provide: RedisService, useValue: {} }],
  exports: [RedisService],
})
class StubRedisModule {}

@Module({
  providers: [{ provide: AddressService, useValue: {} }],
  exports: [AddressService],
})
class StubUsersModule {}

@Module({
  providers: [
    { provide: FarmSettingsService, useValue: {} },
    { provide: TraceCacheService, useValue: {} },
  ],
  exports: [FarmSettingsService, TraceCacheService],
})
class StubFarmsModule {}

@Module({
  providers: [{ provide: GeocodingService, useValue: {} }],
  exports: [GeocodingService],
})
class StubGeocodingModule {}

@Injectable()
class ValidShippingConsumer {
  constructor(readonly shippingService: ShippingService) {}
}

@Injectable()
class LeakedDriverTokenConsumer {
  constructor(@Inject(SHIPPING_DRIVER_TOKEN) readonly driver: unknown) {}
}

@Module({
  imports: [ShippingModule],
  providers: [ValidShippingConsumer],
})
class ValidConsumerModule {}

@Module({
  imports: [ShippingModule],
  providers: [LeakedDriverTokenConsumer],
})
class LeakedTokenConsumerModule {}

async function compileShippingConsumer(consumerModule: Type<unknown>) {
  return Test.createTestingModule({
    imports: [StubRedisModule, consumerModule],
  })
    .overrideModule(UsersModule)
    .useModule(StubUsersModule)
    .overrideModule(FarmsModule)
    .useModule(StubFarmsModule)
    .overrideModule(GeocodingModule)
    .useModule(StubGeocodingModule)
    .compile();
}

describe("ShippingModule", () => {
  describe("DI boundary", () => {
    it("resolves ShippingService for an importing consumer module", async () => {
      const moduleRef = await compileShippingConsumer(ValidConsumerModule);
      try {
        const consumer = moduleRef.get(ValidShippingConsumer);
        expect(consumer.shippingService).toBeInstanceOf(ShippingService);
      } finally {
        await moduleRef.close();
      }
    });

    it("rejects an importing consumer module that injects internal SHIPPING_DRIVER_TOKEN", async () => {
      try {
        const moduleRef = await compileShippingConsumer(
          LeakedTokenConsumerModule,
        );
        await moduleRef.close();
        expect.unreachable(
          "Expected Nest DI compilation to fail for unexported SHIPPING_DRIVER_TOKEN",
        );
      } catch (error) {
        expect(error).toBeInstanceOf(Error);
        expect((error as Error).message).toMatch(
          /Nest can't resolve dependencies of the LeakedDriverTokenConsumer/,
        );
      }
    });
  });
});
