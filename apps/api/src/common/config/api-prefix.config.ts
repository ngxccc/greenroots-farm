import {
  RequestMethod,
  VersioningType,
  type INestApplication,
} from "@nestjs/common";

export const GLOBAL_API_PREFIX = "api";

export const GLOBAL_PREFIX_EXCLUSIONS = [
  { path: "openapi.json", method: RequestMethod.GET },
  { path: "api/docs", method: RequestMethod.GET },
] as const;

export function setupGlobalPrefix(app: INestApplication): void {
  app.setGlobalPrefix(GLOBAL_API_PREFIX, {
    exclude: [...GLOBAL_PREFIX_EXCLUSIONS],
  });
  app.enableVersioning({
    type: VersioningType.URI,
    defaultVersion: "1",
  });
}
