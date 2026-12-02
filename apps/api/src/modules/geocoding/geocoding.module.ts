import { Module } from "@nestjs/common";
import { env } from "@/common/config/env.config";
import { GoongGeocodingDriver } from "./internal/drivers/goong-geocoding.driver";
import { MockGeocodingDriver } from "./internal/drivers/mock-geocoding.driver";
import { VietmapGeocodingDriver } from "./internal/drivers/vietmap-geocoding.driver";
import { GEOCODING_DRIVER_TOKEN } from "./geocoding.constant";
import { GeocodingController } from "./geocoding.controller";
import { GeocodingService } from "./geocoding.service";

/**
 * Provides place autocomplete and server-side `placeId` coordinate resolution.
 */
@Module({
  controllers: [GeocodingController],
  providers: [
    MockGeocodingDriver,
    GoongGeocodingDriver,
    VietmapGeocodingDriver,
    {
      provide: GEOCODING_DRIVER_TOKEN,
      useFactory: (
        mockDriver: MockGeocodingDriver,
        goongDriver: GoongGeocodingDriver,
        vietmapDriver: VietmapGeocodingDriver,
      ) => {
        if (env.GEOCODING_DRIVER === "goong") {
          return goongDriver;
        }
        if (env.GEOCODING_DRIVER === "vietmap") {
          return vietmapDriver;
        }
        return mockDriver;
      },
      inject: [
        MockGeocodingDriver,
        GoongGeocodingDriver,
        VietmapGeocodingDriver,
      ],
    },
    GeocodingService,
  ],
  exports: [GeocodingService],
})
export class GeocodingModule {}
