import "reflect-metadata";
import { describe, expect, it } from "bun:test";
import { Global, Inject, Injectable, Module, type Type } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { RedisService } from "@/common/services/redis.service";
import { GEOCODING_DRIVER_TOKEN } from "./geocoding.constant";
import { GeocodingModule } from "./geocoding.module";
import { GeocodingService } from "./geocoding.service";

@Global()
@Module({
  providers: [{ provide: RedisService, useValue: {} }],
  exports: [RedisService],
})
class StubRedisModule {}

@Injectable()
class ValidGeocodingConsumer {
  constructor(readonly geocodingService: GeocodingService) {}
}

@Injectable()
class LeakedDriverTokenConsumer {
  constructor(@Inject(GEOCODING_DRIVER_TOKEN) readonly driver: unknown) {}
}

@Module({
  imports: [GeocodingModule],
  providers: [ValidGeocodingConsumer],
})
class ValidConsumerModule {}

@Module({
  imports: [GeocodingModule],
  providers: [LeakedDriverTokenConsumer],
})
class LeakedTokenConsumerModule {}

async function compileGeocodingConsumer(consumerModule: Type<unknown>) {
  return Test.createTestingModule({
    imports: [StubRedisModule, consumerModule],
  }).compile();
}

describe("GeocodingModule", () => {
  describe("DI boundary", () => {
    it("resolves GeocodingService for an importing consumer module", async () => {
      const moduleRef = await compileGeocodingConsumer(ValidConsumerModule);
      try {
        const consumer = moduleRef.get(ValidGeocodingConsumer);
        expect(consumer.geocodingService).toBeInstanceOf(GeocodingService);
      } finally {
        await moduleRef.close();
      }
    });

    it("rejects an importing consumer module that injects internal GEOCODING_DRIVER_TOKEN", async () => {
      try {
        const moduleRef = await compileGeocodingConsumer(
          LeakedTokenConsumerModule,
        );
        await moduleRef.close();
        expect.unreachable(
          "Expected Nest DI compilation to fail for unexported GEOCODING_DRIVER_TOKEN",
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
