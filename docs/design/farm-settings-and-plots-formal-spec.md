---
title: "Farm Settings & Plots Formal Specification"
docType: "feature-workflow"
status: "approved"
date: "2026-11-21"
author: "ngxccc"
version: "1.1.0"
---

# Farm settings and plots formal specification

## Overview and context

This document specifies the Farm Settings (`UC-21`) and Plots management endpoints introduced by #78 (split from #19, parent epic #8, Backoffice consumer #43) and amended by #106 (`ADR-0034`) for shipping radius invariants and Tier 1 seeding. Architectural decisions are recorded in ADR-0021 and ADR-0034. Soft-delete scope follows ADR-0003, database constraints follow ADR-0005, and signed media uploads follow ADR-0009 (as amended by ADR-0021). DTO co-location, envelopes, and RFC 9457 error contracts follow ADR-0011, ADR-0012, and ADR-0013.

`apps/api/src/database/schemas/farm.schema.ts` defines `farms`, `plots`, `seasons`, and `farmingLogs`. Under `v1.0.0` (#78), `FarmShippingConfig` and the Farm Settings DTOs kept `maxRadiusKm` and `subscriptionFreeRadiusKm` optional and `seedTier1Reference` omitted them. `v1.1.0` (#106, `ADR-0034`) promotes both radius fields to required across shared contracts, DTOs, Tier 1 seeding, and a pre-launch backfill migration, and enforces `subscriptionFreeRadiusKm <= maxRadiusKm` and `freeKmThreshold <= maxRadiusKm` at the `PATCH /api/v1/farms/settings` DTO boundary.

### Goals

- Expose `GET /api/v1/farms/settings` (`admin`, `super_admin`) backed by a 24-hour Redis cache (`farm:settings:v1`) with fail-open PostgreSQL fallback and stale-write race protection.
- Expose `PATCH /api/v1/farms/settings` (`super_admin` only) with strict validation (including required `maxRadiusKm` and `subscriptionFreeRadiusKm` and cross-field radius invariants `subscriptionFreeRadiusKm <= maxRadiusKm` and `freeKmThreshold <= maxRadiusKm` mapped to dedicated RFC 9457 codes), payment-method availability invariant (`isPayosEnabled || isCodEnabled`), and post-commit Redis `UNLINK` plus `invalidated_at` invalidation.
- Backfill pre-launch `farms.shipping_config` rows via a forward-only custom migration, populate `maxRadiusKm` and `subscriptionFreeRadiusKm` in `seedTier1Reference`, and remove redundant `?? BUSINESS_RULES.SHIPPING` fallbacks in `ShippingService` (`ADR-0034`).
- Expose `GET /api/v1/plots` (paginated, filtered, sorted) and `GET /api/v1/plots/:id` to internal staff (`STAFF_ROLES`), excluding soft-deleted rows (`deletedAt IS NULL`).
- Expose `POST /api/v1/plots` and `PATCH /api/v1/plots/:id` (`farm_staff`, `admin`, `super_admin`) enforcing `plotCode` active uniqueness, `areaSqm > 0`, and structured `SoilTestResult` and `WaterTestResult` JSONB validation.
- Expose `DELETE /api/v1/plots/:id` (`admin`, `super_admin`) performing transactional soft delete (`204 No Content`) while blocking deletion if any `planning` or `active` season references the plot.
- Expand `ALLOWED_MEDIA_FOLDERS` with `"plots"` and `"farms"` (image-only, 5 MB or less) and restrict persistable certificate URLs to the configured Cloudinary HTTPS image delivery origin.

### Non-goals

- Seasons CRUD (`GET/POST/PATCH /seasons`), farming logs, batch creation, or public traceability endpoints.
- Direct multipart image/PDF upload or `raw` PDF upload support in `#16`.
- Geospatial polygon mapping of plot boundaries.
- Farm settings audit log or version history table.
- Public storefront endpoint for dynamic delivery fees (Storefront `estimateDeliveryQuote()` continues using `BUSINESS_RULES` defaults until a dedicated storefront settings/quote integration is scheduled).

## Architecture

```mermaid
graph TD
    BO["Backoffice Console (#43)"]
    FarmCtrl["FarmSettingsController<br/>/api/v1/farms/settings"]
    PlotCtrl["PlotsController<br/>/api/v1/plots"]
    MediaCtrl["MediaController (#16)<br/>/api/v1/media/upload-signature"]
    FarmSvc["FarmSettingsService<br/>(Cache-Aside + Lua Guard)"]
    PlotSvc["PlotsService<br/>(CRUD + Season Lock Guard)"]
    RedisSvc["RedisService<br/>(farm:settings:v1 + invalidated_at)"]
    DB[("PostgreSQL 18<br/>farms, plots, seasons")]
    Cloud["Cloudinary Direct Upload<br/>(plots, farms folders)"]

    BO -->|"Bearer JWT + RolesGuard"| FarmCtrl
    BO -->|"Bearer JWT + RolesGuard"| PlotCtrl
    BO -->|"Request upload signature"| MediaCtrl
    BO -.->|"Direct image upload (<=5MB)"| Cloud
    FarmCtrl --> FarmSvc
    PlotCtrl --> PlotSvc
    FarmSvc -->|"GET / Lua SET / UNLINK"| RedisSvc
    FarmSvc -->|"Singleton SELECT / UPDATE"| DB
    PlotSvc -->|"Paginated SELECT / FOR UPDATE / Soft Delete"| DB
```

Symbols and module layout:

- `FARMS_ROUTES` in `apps/api/src/modules/farms/farms.routes.ts` defines frozen constants (`TAG`, `SETTINGS_BASE`: `"farms/settings"`, `PLOTS_BASE`: `"plots"`, `PLOT_BY_ID`: `":id"`).
- `FarmSettingsController` in `apps/api/src/modules/farms/farm-settings.controller.ts` exposes `GET` and `PATCH` `/api/v1/farms/settings` with class-level `@ApiBadRequestResponseRfc9457()` and `@ApiInternalServerErrorResponseRfc9457()`.
- `PlotsController` in `apps/api/src/modules/farms/plots.controller.ts` exposes `GET`, `POST`, `GET :id`, `PATCH :id`, and `DELETE :id` under `/api/v1/plots`.
- `FarmSettingsService` in `apps/api/src/modules/farms/farm-settings.service.ts` owns singleton resolution, `FARM_SETTINGS_COLUMNS` closed projection, 24-hour Redis read-through caching, Lua backfill guard, and post-commit `UNLINK` invalidation.
- `PlotsService` in `apps/api/src/modules/farms/plots.service.ts` owns `PLOT_COLUMNS` closed projection, paginated listing, active-season `FOR UPDATE` soft-delete guard, and `23505` / `23514` conflict mapping.
- `farms.interface.ts` holds compile-time interfaces, cache key/TTL constants, and sort/projection constants only (no Zod schemas per ADR-0011).
- `dto/` holds co-located Zod schemas, inferred input/output types, and `createZodDto()` classes (`farm-settings.dto.ts`, `update-farm-settings.dto.ts`, `plot.dto.ts`, `create-plot.dto.ts`, `update-plot.dto.ts`, `list-plots-query.dto.ts`).
- `CloudinaryService` and `media.interface.ts` in `apps/api/src/modules/media/` expand `ALLOWED_MEDIA_FOLDERS` and `FOLDER_PERMISSIONS` with `"plots"` and `"farms"`.
- `@greenroots/shared` (`packages/shared`) defines required `maxRadiusKm: number` and `subscriptionFreeRadiusKm: number` on `FarmShippingConfig` in `jsonb-contracts.type.ts` (`ADR-0034`), plus domain error codes in `error-dictionary.ts`.
- `ZodValidationPipe` (`apps/api/src/common/pipes/zod-validation.pipe.ts`) maps explicit `API_ERROR_CODES` issue messages via `VALIDATION_CODE_REASONS` so `invalidParams[].code` carries the specific domain validation code while `invalidParams[].reason` remains an English developer sentence.

## Operational flow

### 1. Read farm settings (24h cache-aside and stale-write guard)

```mermaid
sequenceDiagram
    autonumber
    actor Admin as Admin / SuperAdmin
    participant Ctrl as FarmSettingsController
    participant Svc as FarmSettingsService
    participant Redis as Redis 8
    participant DB as PostgreSQL 18

    Admin->>Ctrl: GET /api/v1/farms/settings
    Ctrl->>Svc: getSettings()
    Svc->>Redis: GET farm:settings:v1
    alt Cache Hit & Valid JSON
        Redis-->>Svc: serialized FarmSettingsDto
        Svc-->>Admin: 200 OK (cached)
    else Cache Miss or Redis Error (fail-open)
        Svc->>Svc: capture readStartedAtMs = Date.now()
        Svc->>DB: SELECT FARM_SETTINGS_COLUMNS FROM farms ORDER BY created_at ASC LIMIT 1
        alt Zero rows in farms
            Svc-->>Admin: 404 FARM_NOT_FOUND
        else Farm row found
            DB-->>Svc: row -> map to FarmSettingsDto
            opt Redis available
                Svc->>Redis: EVAL Lua backfill (only if key missing AND invalidated_at <= readStartedAtMs, EX 86400)
            end
            Svc-->>Admin: 200 OK (from PostgreSQL)
        end
    end
```

### 2. Update farm settings (`super_admin`, DTO radius validation, and `UNLINK` invalidation)

```mermaid
sequenceDiagram
    autonumber
    actor SuperAdmin
    participant Pipe as ZodValidationPipe
    participant Ctrl as FarmSettingsController
    participant Svc as FarmSettingsService
    participant DB as PostgreSQL 18
    participant Redis as Redis 8

    SuperAdmin->>Pipe: PATCH /api/v1/farms/settings { ...partialFields }
    Pipe->>Pipe: validate schema + shippingConfig radius invariants (<= maxRadiusKm)
    alt Invalid syntax, missing required shipping radius, or radius > maxRadiusKm
        Pipe-->>SuperAdmin: 400 VALIDATION_FAILED (with invalidParams[].code)
    else Valid DTO
        Pipe->>Ctrl: UpdateFarmSettingsDto
        Ctrl->>Svc: updateSettings(dto)
        Svc->>DB: BEGIN
        Svc->>DB: SELECT FARM_SETTINGS_COLUMNS FROM farms ORDER BY created_at ASC LIMIT 1 FOR UPDATE
        alt Zero rows in farms
            Svc-->>SuperAdmin: 404 FARM_NOT_FOUND (rollback)
        else Effective isPayosEnabled=false AND isCodEnabled=false
            Svc-->>SuperAdmin: 422 FARM_PAYMENT_METHOD_REQUIRED (rollback)
        else Valid update
            Svc->>DB: UPDATE farms SET ..., updated_at = NOW() WHERE id = farm.id RETURNING FARM_SETTINGS_COLUMNS
            Svc->>DB: COMMIT
            Svc->>Redis: Pipeline UNLINK farm:settings:v1 + SET farm:settings:invalidated_at <nowMs> EX 60
            alt Redis pipeline fails
                Svc->>Svc: logger.error (ops alert; do not fail committed request)
            end
            Svc-->>SuperAdmin: 200 OK (updated FarmSettingsDto)
        end
    end
```

### 3. Create and update plot

```mermaid
sequenceDiagram
    autonumber
    actor Staff as FarmStaff / Admin / SuperAdmin
    participant Ctrl as PlotsController
    participant Svc as PlotsService
    participant DB as PostgreSQL 18

    Staff->>Ctrl: POST /api/v1/plots { plotCode, name, areaSqm, soilTestResult?, waterTestResult? }
    Ctrl->>Svc: createPlot(dto)
    Svc->>Svc: validate Cloudinary HTTPS image URLs (if certificate_url present)
    Svc->>DB: SELECT id FROM farms ORDER BY created_at ASC LIMIT 1
    alt Zero rows in farms
        Svc-->>Staff: 404 FARM_NOT_FOUND
    else Singleton farm found
        Svc->>DB: INSERT INTO plots (...) RETURNING PLOT_COLUMNS
        alt Unique violation on plots_plot_code_uidx (23505)
            Svc-->>Staff: 409 PLOT_CODE_ALREADY_EXISTS
        else Inserted
            Svc-->>Staff: 201 Created (PlotDto)
        end
    end
```

### 4. Soft-delete plot with active-season lock guard

```mermaid
sequenceDiagram
    autonumber
    actor Admin as Admin / SuperAdmin
    participant Ctrl as PlotsController
    participant Svc as PlotsService
    participant DB as PostgreSQL 18

    Admin->>Ctrl: DELETE /api/v1/plots/:id
    Ctrl->>Svc: deletePlot(plotId)
    Svc->>DB: BEGIN
    Svc->>DB: SELECT id FROM plots WHERE id = :plotId AND deleted_at IS NULL FOR UPDATE
    alt Missing or already soft-deleted
        Svc-->>Admin: 404 PLOT_NOT_FOUND (rollback)
    else Live plot locked
        Svc->>DB: SELECT id FROM seasons WHERE plot_id = :plotId AND status IN ('planning', 'active') LIMIT 1
        alt Active or planning season exists
            Svc-->>Admin: 409 PLOT_HAS_ACTIVE_SEASONS (rollback)
        else No blocking seasons (only harvested/archived or none)
            Svc->>DB: UPDATE plots SET deleted_at = NOW(), updated_at = NOW() WHERE id = :plotId
            Svc->>DB: COMMIT
            Svc-->>Admin: 204 No Content
        end
    end
```

## API Contract

### Endpoints

| Method & Path                  | Allowed Roles                                                 | Success                                  | Additional RFC 9457 Errors                                                     | Notes                                    |
| :----------------------------- | :------------------------------------------------------------ | :--------------------------------------- | :----------------------------------------------------------------------------- | :--------------------------------------- |
| `GET /api/v1/farms/settings`   | `admin`, `super_admin`                                        | `200` `ApiResponseDto<FarmSettingsDto>`  | `401`, `403`, `404` (`FARM_NOT_FOUND`)                                         | 24h Redis cache-aside; Postgres fallback |
| `PATCH /api/v1/farms/settings` | `super_admin`                                                 | `200` `ApiResponseDto<FarmSettingsDto>`  | `401`, `403`, `404` (`FARM_NOT_FOUND`), `422` (`FARM_PAYMENT_METHOD_REQUIRED`) | Partial top-level update; `UNLINK` cache |
| `GET /api/v1/plots`            | `STAFF_ROLES` (`farm_staff`, `sales`, `admin`, `super_admin`) | `200` `PaginatedApiResponseDto<PlotDto>` | `401`, `403`                                                                   | Excludes `deletedAt IS NOT NULL`         |
| `GET /api/v1/plots/:id`        | `STAFF_ROLES`                                                 | `200` `ApiResponseDto<PlotDto>`          | `401`, `403`, `404` (`PLOT_NOT_FOUND`)                                         | UUIDv7 `:id`; excludes soft-deleted      |
| `POST /api/v1/plots`           | `farm_staff`, `admin`, `super_admin`                          | `201` `ApiResponseDto<PlotDto>`          | `401`, `403`, `404` (`FARM_NOT_FOUND`), `409` (`PLOT_CODE_ALREADY_EXISTS`)     | Injects singleton `farmId` server-side   |
| `PATCH /api/v1/plots/:id`      | `farm_staff`, `admin`, `super_admin`                          | `200` `ApiResponseDto<PlotDto>`          | `401`, `403`, `404` (`PLOT_NOT_FOUND`), `409` (`PLOT_CODE_ALREADY_EXISTS`)     | Allows clearing test JSONB with `null`   |
| `DELETE /api/v1/plots/:id`     | `admin`, `super_admin`                                        | `204` No Content                         | `401`, `403`, `404` (`PLOT_NOT_FOUND`), `409` (`PLOT_HAS_ACTIVE_SEASONS`)      | Soft delete guarded by `seasons` status  |

### DTOs, projections, and validation rules

All request DTOs use `.strict()` so unknown keys return `400 VALIDATION_FAILED` (`UNRECOGNIZED_KEYS`). Path parameter `:id` on `/plots/:id` uses `ZodValidationPipe(zUuidV7())` (`400 VALIDATION_FAILED`, `invalidParams[0].code = INVALID_FORMAT`).

1. **`FarmSettingsDto`** (`FARM_SETTINGS_COLUMNS` closed projection):
   - Exposes: `id`, `name`, `legalName`, `tagline`, `taxId`, `address`, `latitude` (number), `longitude` (number), `certificationUrl`, `hotlines`, `emails`, `workingHours`, `bankInfo`, `shippingConfig`, `flashSaleConfig`, `isPayosEnabled`, `isCodEnabled`, `createdAt`, `updatedAt`.
   - For numeric coordinates, `farms.latitude` and `farms.longitude` (`numeric(10,8)` and `numeric(11,8)`) are parsed to `number` in `FarmSettingsDto` and formatted back to fixed-precision decimal strings when persisting.
2. **`UpdateFarmSettingsDto`** (`.strict()`, requires at least one defined key, or returns `400` `MESSAGES.VALIDATION.AT_LEAST_ONE_FARM_SETTING_FIELD`):
   - `name`, `legalName`: `zSanitizedString({ min: 1, max: 255 })`.
   - `tagline`: `zSanitizedString({ min: 1, max: 255 }).nullable()`.
   - `taxId`: `zOptionalTaxId()` (`VN_TAX_ID_REGEX`).
   - `address`: `zSanitizedString({ min: 1, max: 500 })`.
   - `latitude`: number in `[-90, 90]`; `longitude`: number in `[-180, 180]`.
   - `certificationUrl`: nullable Cloudinary HTTPS image URL (see URL boundary below).
   - `hotlines`: `{ primary: zSanitizedString({ min: 1, max: 30 }), support?: zSanitizedString({ min: 1, max: 30 }) }` (strict).
   - `emails`: `{ primary: zEmail(), support?: zEmail() }` (strict).
   - `workingHours`: `{ weekdays: zSanitizedString({ min: 1, max: 100 }), weekend: zSanitizedString({ min: 1, max: 100 }) }` (strict).
   - `bankInfo`: `{ bankName: zSanitizedString({ min: 1, max: 100 }), accountNumber: zSanitizedString({ min: 1, max: 50 }), accountHolder: zSanitizedString({ min: 1, max: 150 }) }.nullable()` (strict).
   - `shippingConfig`: `{ baseFeeVnd: int >= 0, freeKmThreshold: number >= 0, perKmRateVnd: int >= 0, detourFactor: number >= 1, maxRadiusKm: number > 0, subscriptionFreeRadiusKm: number > 0 }` (strict, all six fields required whenever `shippingConfig` is sent, matching `farmShippingConfigSchema` in `farm-settings.dto.ts`).
   - `shippingConfig` cross-field `.superRefine()` invariants (`400 VALIDATION_FAILED`, equality `===` permitted, no cross-constraint between `freeKmThreshold` and `subscriptionFreeRadiusKm`, both violations reported independently when violated):
     - `subscriptionFreeRadiusKm > maxRadiusKm` produces an issue at `["subscriptionFreeRadiusKm"]` (`invalidParams[].name = "shippingConfig.subscriptionFreeRadiusKm"`, `code = API_ERROR_CODES.FARM_SHIPPING_SUBSCRIPTION_RADIUS_INVALID`, `reason = MESSAGES.VALIDATION.FARM_SHIPPING_SUBSCRIPTION_RADIUS_INVALID`).
     - `freeKmThreshold > maxRadiusKm` produces an issue at `["freeKmThreshold"]` (`invalidParams[].name = "shippingConfig.freeKmThreshold"`, `code = API_ERROR_CODES.FARM_SHIPPING_FREE_THRESHOLD_INVALID`, `reason = MESSAGES.VALIDATION.FARM_SHIPPING_FREE_THRESHOLD_INVALID`).
   - `flashSaleConfig`: `{ hoursThreshold: int >= 1 && <= 168, discountPercent: int >= 1 && <= 99 }` (strict).
   - `isPayosEnabled`, `isCodEnabled`: `boolean`.
3. **`PlotDto`** (`PLOT_COLUMNS` closed projection, omitting `deletedAt`):
   - `id`, `farmId`, `plotCode`, `name`, `areaSqm` (parsed `number` from PostgreSQL `numeric(10, 2)`), `soilTestResult` (`SoilTestResult | null`), `waterTestResult` (`WaterTestResult | null`), `createdAt`, `updatedAt`.
4. **`ListPlotsQueryDto`** (`.strict()`):
   - `q`: optional `zSanitizedString({ min: 1, max: 100 })` matching `plotCode` or `name` (`ILIKE` with `%`, `_`, `\` escaped).
   - `page`: `zNumericString({ integer: true, min: 1 }).default(1)`.
   - `limit`: `zNumericString({ integer: true, min: 1, max: 100 }).default(20)`.
   - `sort`: whitelist enum `createdAt:desc` (default), `createdAt:asc`, `plotCode:asc`, `plotCode:desc`, `areaSqm:asc`, `areaSqm:desc`, with deterministic tie-breaker `id DESC`.
5. **`CreatePlotDto`** and **`UpdatePlotDto`** (`.strict()`):
   - `CreatePlotDto`: `plotCode` (`zSanitizedString({ min: 1, max: 50 })`, trimmed and normalized), `name` (`zSanitizedString({ min: 1, max: 255 })`), `areaSqm` (`number >= 0.01 && <= 10_000_000`, finite, matching `numeric(10, 2)` precision), optional/nullable `soilTestResult` and `waterTestResult`.
   - `UpdatePlotDto`: all fields optional, requires at least one defined field (`MESSAGES.VALIDATION.AT_LEAST_ONE_PLOT_FIELD`), allowing `soilTestResult: null` and `waterTestResult: null` to clear lab records.
   - `soilTestResult` (`SoilTestResult`): strict object validating `ph` (`0..14`), `nitrogen_ppm >= 0`, `phosphorus_ppm >= 0`, `potassium_ppm >= 0`, `heavy_metals` (`{ lead_ppm >= 0, cadmium_ppm >= 0, pass: boolean }`), `tested_at` (ISO-8601 datetime string), `certificate_url?` (Cloudinary HTTPS image URL).
   - `waterTestResult` (`WaterTestResult`): strict object validating `ph` (`0..14`), `ec_ms_cm >= 0`, `dissolved_oxygen_ppm >= 0`, `e_coli_cfu_100ml >= 0`, `heavy_metals_pass: boolean`, `tested_at` (ISO-8601 datetime string), `certificate_url?` (Cloudinary HTTPS image URL).
6. **Cloudinary URL trust boundary**:
   - Helper `zCloudinaryMediaUrl({ resourceTypes: ["image"] })` in `apps/api/src/common/schemas/zod-primitives.ts` (or `farms` schema helper) enforces HTTPS (`url.protocol === "https:"`), host `res.cloudinary.com`, and pathname prefix `/<cloudName>/image/upload/` matching `env.CLOUDINARY_CLOUD_NAME` (defaulting to `"greenroots-dev"` in non-production and required in `production`), rejecting `http://`, external domains, query/fragment injection, or `/raw/upload/`. Non-matching URLs fail DTO validation with `400 VALIDATION_FAILED` (`INVALID_URL`).

### Shared contracts, error codes, and migration

- `@greenroots/shared`:
  - `packages/shared/src/jsonb-contracts.type.ts`: require `maxRadiusKm: number` and `subscriptionFreeRadiusKm: number` on `FarmShippingConfig` (`ADR-0034`).
  - `packages/shared/src/error-dictionary.ts`: add `FARM_NOT_FOUND` (`404`), `FARM_PAYMENT_METHOD_REQUIRED` (`422`), `FARM_SHIPPING_SUBSCRIPTION_RADIUS_INVALID` (`400` `invalidParams` code), `FARM_SHIPPING_FREE_THRESHOLD_INVALID` (`400` `invalidParams` code), `PLOT_NOT_FOUND` (`404`), `PLOT_CODE_ALREADY_EXISTS` (`409`), `PLOT_HAS_ACTIVE_SEASONS` (`409`) with Vietnamese copy in `API_ERROR_DICTIONARY`.
- `apps/api/src/common/constants/messages.constant.ts`: add `MESSAGES.FARMS` and `MESSAGES.PLOTS` English developer messages plus `AT_LEAST_ONE_FARM_SETTING_FIELD`, `AT_LEAST_ONE_PLOT_FIELD`, `FARM_SHIPPING_SUBSCRIPTION_RADIUS_INVALID`, and `FARM_SHIPPING_FREE_THRESHOLD_INVALID` under `MESSAGES.VALIDATION`.
- `apps/api/src/common/pipes/zod-validation.pipe.ts`: map explicit `API_ERROR_CODES` Zod issue messages via `VALIDATION_CODE_REASONS` to English `MESSAGES.VALIDATION.*` developer reasons so `invalidParams[].reason` never leaks raw error code strings.
- `apps/api/src/modules/orders/shipping/shipping.service.ts`: read `settings.shippingConfig.maxRadiusKm` and `settings.shippingConfig.subscriptionFreeRadiusKm` directly without `?? BUSINESS_RULES.SHIPPING` fallbacks (preserving `INV-SHIP-3` in `calculateDeliveryQuote()`).
- `apps/api/src/modules/media/media.interface.ts`: add `"plots"` (`[UserRole.FARM_STAFF, UserRole.ADMIN, UserRole.SUPER_ADMIN]`) and `"farms"` (`[UserRole.ADMIN, UserRole.SUPER_ADMIN]`) to `ALLOWED_MEDIA_FOLDERS` and `FOLDER_PERMISSIONS`.
- Database schema, migration, and seeding (`apps/api/src/database/schemas/farm.schema.ts`, `tier1-reference.seeder.ts`):
  - Add Drizzle `check("plots_area_sqm_positive_chk", sql\`${table.areaSqm} > 0\`)`on`plots`(#78), while intentionally keeping`farms.shipping_config`free of SQL JSONB`CHECK`constraints per`ADR-0034`(consistent with`flashSaleConfig`and preserving`INV-SHIP-3` E2E testability).
  - Generate one forward-only custom SQL migration (`docs/standards/database-and-migrations.md` §5) backfilling missing or null `maxRadiusKm` (`25`) and `subscriptionFreeRadiusKm` (`20`) keys in `farms.shipping_config`.
  - Update `tier1-reference.seeder.ts` (`certificationUrl` plus `shippingConfig.maxRadiusKm: BUSINESS_RULES.SHIPPING.MAX_RADIUS_KM` and `shippingConfig.subscriptionFreeRadiusKm: BUSINESS_RULES.SHIPPING.SUBSCRIPTION_FREE_RADIUS_KM`) and `tier2-catalog.seeder.ts` (`soilTestResult.certificate_url`).

## Security and reliability

### Role matrix

| Action                                    | `guest` / `customer` | `sales` | `farm_staff` | `admin` | `super_admin` |
| :---------------------------------------- | :------------------: | :-----: | :----------: | :-----: | :-----------: |
| `GET /api/v1/farms/settings`              |          No          |   No    |      No      |   Yes   |      Yes      |
| `PATCH /api/v1/farms/settings`            |          No          |   No    |      No      |   No    |      Yes      |
| `GET /api/v1/plots` & `GET /plots/:id`    |          No          |   Yes   |     Yes      |   Yes   |      Yes      |
| `POST /api/v1/plots` & `PATCH /plots/:id` |          No          |   No    |     Yes      |   Yes   |      Yes      |
| `DELETE /api/v1/plots/:id`                |          No          |   No    |      No      |   Yes   |      Yes      |
| Sign upload for folder `"plots"`          |          No          |   No    |     Yes      |   Yes   |      Yes      |
| Sign upload for folder `"farms"`          |          No          |   No    |      No      |   Yes   |      Yes      |

### Controls

- **Authorization.** Every route requires `@ApiAuth(...)` (`JwtAuthGuard` and `RolesGuard`). Unauthenticated calls receive `401`; unauthorized roles receive `403`.
- **Cache fail-open and stale-write mitigation.**
  - `FarmSettingsService` wraps Redis operations around `RedisService.getClient()` with short timeouts (`commandTimeout: 500` in `RedisService`). Any Redis read error or malformed JSON payload triggers a fallback read from PostgreSQL (`GET` never returns `500` due to Redis).
  - Lua backfill on `GET` compares `farm:settings:invalidated_at` (millisecond timestamp) against `readStartedAtMs` captured before querying PostgreSQL. If `invalidated_at >= readStartedAtMs` or `farm:settings:v1` already exists, Lua skips `SET` so a slow `GET` cannot overwrite a newer `PATCH` for 24 hours.
  - On `PATCH`, PostgreSQL commits first; `UNLINK farm:settings:v1` and `SET farm:settings:invalidated_at <nowMs> EX 60` run immediately post-commit. A Redis pipeline failure logs an error (`logger.error`) and still returns `200` so committed writes are never masked as `503`.
  - In E2E test runs, `FarmSettingsService` uses the injected Redis client and key-prefix hygiene compatible with `app.helper.ts` (`test:<workerSchema>:`) so parallel Jest or Bun workers never share `farm:settings:v1`.
- **Locking and race safety.**
  - `PATCH /api/v1/farms/settings` locks the singleton `farms` row (`FOR UPDATE`) so concurrent partial updates serialize under `READ COMMITTED` before evaluating `isPayosEnabled || isCodEnabled`.
  - `DELETE /api/v1/plots/:id` acquires `FOR UPDATE` on the target `plots` row before checking `seasons`. Any future `POST /seasons` implementation must lock the parent `plots` row (`WHERE id = :plotId AND deleted_at IS NULL FOR UPDATE`) before inserting a season (`plots` then `seasons` lock order) to prevent TOCTOU races and deadlocks.
- **Input sanitization and projection safety.** All string fields pass through `zSanitizedString` (`sanitizeString` and whitespace normalization). Queries and `RETURNING` clauses project explicit column subsets (`FARM_SETTINGS_COLUMNS`, `PLOT_COLUMNS`), never `SELECT *`.
- **Rate limiting.** Standard `CustomThrottlerGuard` `default` tier (`100 req / 60s`).

## Domain invariant taxonomy

| Invariant    | Name                         | Formal Statement                                                                                                                                                      | Enforcement Seam                                                     | Verification Test                                                                                                                                 |
| :----------- | :--------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------ |
| `INV-FARM-1` | Singleton Resolution         | Farm settings read/write targets the unique operational `farms` row without client `:farmId`; empty table yields `404 FARM_NOT_FOUND`                                 | `FarmSettingsService` singleton query                                | Unseeded DB `GET`/`PATCH` returns `404`                                                                                                           |
| `INV-FARM-2` | Cache Fallback & Consistency | `GET` reads Redis (`86400s` TTL) first, falls back to PostgreSQL on miss/Redis error without `500`, and `PATCH` invalidates via `UNLINK` + `invalidated_at` Lua guard | `FarmSettingsService` + Redis Lua script                             | Miss, Redis down, post-`PATCH` `UNLINK`, and stale-backfill guard                                                                                 |
| `INV-FARM-3` | At Least One Payment Method  | After every `PATCH /farms/settings`, `isPayosEnabled` or `isCodEnabled` must remain `true`                                                                            | `FarmSettingsService.updateSettings` under `FOR UPDATE`              | Disabling both PayOS and COD returns `422 FARM_PAYMENT_METHOD_REQUIRED`                                                                           |
| `INV-FARM-4` | Cloudinary Image Boundary    | Non-null `certificationUrl` and `certificate_url` values must use `https://res.cloudinary.com/<cloudName>/image/upload/...`                                           | `zCloudinaryMediaUrl` (`resourceTypes: ["image"]`) in DTO validation | Arbitrary, HTTP, or raw URLs return `400 VALIDATION_FAILED`                                                                                       |
| `INV-FARM-5` | Required Positive Radii      | `farms.shippingConfig` requires positive `maxRadiusKm` and `subscriptionFreeRadiusKm` across `@greenroots/shared`, Tier 1 seeding, and Farm Settings DTOs             | `FarmShippingConfig`, `seedTier1Reference`, Farm Settings DTOs       | Omitted or `<= 0` radius on `PATCH` returns `400 VALIDATION_FAILED`; seeded row contains defaults                                                 |
| `INV-FARM-6` | Shipping Radius Consistency  | Whenever `shippingConfig` is updated via `PATCH /farms/settings`, `subscriptionFreeRadiusKm <= maxRadiusKm` and `freeKmThreshold <= maxRadiusKm` must both hold       | `updateFarmShippingConfigSchema.superRefine()` + `ZodValidationPipe` | `subscriptionFreeRadiusKm > maxRadiusKm` or `freeKmThreshold > maxRadiusKm` returns `400 VALIDATION_FAILED` with dedicated `invalidParams[].code` |
| `INV-PLOT-1` | Soft-Delete Visibility       | Every `/api/v1/plots*` read and `PATCH`/`DELETE` lookup filters `deleted_at IS NULL`                                                                                  | `PlotsService` base predicates                                       | Soft-deleted plot absent from list and `404` on `GET :id`                                                                                         |
| `INV-PLOT-2` | Active Plot Code Uniqueness  | Among rows with `deleted_at IS NULL`, `plot_code` is unique; soft-deleted codes may be reused                                                                         | `plots_plot_code_uidx` + `23505` error mapping                       | Duplicate active `plotCode` returns `409 PLOT_CODE_ALREADY_EXISTS`; after soft delete returns `201`                                               |
| `INV-PLOT-3` | Positive Plot Area           | `plots.area_sqm > 0` enforced at both Zod DTO and PostgreSQL `CHECK` levels                                                                                           | `CreatePlotDto`/`UpdatePlotDto` + `plots_area_sqm_positive_chk`      | `areaSqm <= 0` returns `400`; direct SQL `<= 0` returns `23514` (`422`)                                                                           |
| `INV-PLOT-4` | Active-Season Delete Guard   | `DELETE /plots/:id` cannot soft-delete a plot linked to any season in `planning` or `active` status                                                                   | `PlotsService.deletePlot` (`FOR UPDATE` + `seasons` check)           | Plot with `active` or `planning` season returns `409 PLOT_HAS_ACTIVE_SEASONS`                                                                     |
| `INV-PLOT-5` | Structured Lab Telemetry     | `soilTestResult` and `waterTestResult` conform strictly to `SoilTestResult` and `WaterTestResult` contracts                                                           | `CreatePlotDto` / `UpdatePlotDto` `.strict()` schemas                | Missing metrics or unknown keys return `400 VALIDATION_FAILED`                                                                                    |

### Edge cases (`EDGE-1..22`)

| ID        | Case                                                                                                                       | Expected Behaviour                                                                                                                                                    |
| :-------- | :------------------------------------------------------------------------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `EDGE-1`  | `GET /api/v1/farms/settings` called by `farm_staff`, `sales`, or `customer`                                                | `403 FORBIDDEN`                                                                                                                                                       |
| `EDGE-2`  | `PATCH /api/v1/farms/settings` called by `admin`                                                                           | `403 FORBIDDEN` (`super_admin` only)                                                                                                                                  |
| `EDGE-3`  | `PATCH /api/v1/farms/settings` with `{}` (empty payload) or unknown key                                                    | `400 VALIDATION_FAILED` (`UNRECOGNIZED_KEYS` for extra keys)                                                                                                          |
| `EDGE-4`  | `PATCH /api/v1/farms/settings` setting `isPayosEnabled: false, isCodEnabled: false`                                        | `422 FARM_PAYMENT_METHOD_REQUIRED`                                                                                                                                    |
| `EDGE-5`  | `PATCH /api/v1/farms/settings` setting `bankInfo: null`                                                                    | Allowed (`200 OK`); clears `bankInfo`                                                                                                                                 |
| `EDGE-6`  | `GET /api/v1/farms/settings` when Redis contains corrupt non-JSON payload                                                  | Logs warning, treats as cache miss, reads PostgreSQL (`200 OK`)                                                                                                       |
| `EDGE-7`  | `GET /api/v1/farms/settings` when Redis connection is closed/unreachable                                                   | Falls back to PostgreSQL without returning `500` (`200 OK`)                                                                                                           |
| `EDGE-8`  | `GET /api/v1/plots?q=100%` (SQL wildcard characters in `q`)                                                                | `%`, `_`, `\` escaped; matches literal substring safely                                                                                                               |
| `EDGE-9`  | `GET /api/v1/plots?unknown=1` or invalid `sort`                                                                            | `400 VALIDATION_FAILED`                                                                                                                                               |
| `EDGE-10` | `GET /api/v1/plots/:id` with non-UUIDv7 `:id`                                                                              | `400 VALIDATION_FAILED` (`INVALID_FORMAT`)                                                                                                                            |
| `EDGE-11` | `POST /api/v1/plots` with `areaSqm: 0`, `-5`, or `0.001`                                                                   | `400 VALIDATION_FAILED`                                                                                                                                               |
| `EDGE-12` | `POST /api/v1/plots` with `certificate_url: "https://evil.com/x.png"` or `.../raw/upload/...pdf`                           | `400 VALIDATION_FAILED` (`INVALID_URL`)                                                                                                                               |
| `EDGE-13` | `PATCH /api/v1/plots/:id` with `soilTestResult: null`                                                                      | Allowed (`200 OK`); clears `soilTestResult`                                                                                                                           |
| `EDGE-14` | `POST /api/v1/plots` reusing `plotCode` of a previously soft-deleted plot                                                  | `201 Created` (partial unique index scopes `deleted_at IS NULL`)                                                                                                      |
| `EDGE-15` | `DELETE /api/v1/plots/:id` called by `farm_staff`                                                                          | `403 FORBIDDEN`                                                                                                                                                       |
| `EDGE-16` | `DELETE /api/v1/plots/:id` on plot with only `harvested` / `archived` seasons                                              | `204 No Content`; plot soft-deleted                                                                                                                                   |
| `EDGE-17` | `PATCH /api/v1/farms/settings` with `shippingConfig` omitting `maxRadiusKm` or `subscriptionFreeRadiusKm`                  | `400 VALIDATION_FAILED` (`REQUIRED` on missing radius field)                                                                                                          |
| `EDGE-18` | `PATCH /api/v1/farms/settings` with `subscriptionFreeRadiusKm > maxRadiusKm`                                               | `400 VALIDATION_FAILED`; `invalidParams` has `name: "shippingConfig.subscriptionFreeRadiusKm"`, `code: "FARM_SHIPPING_SUBSCRIPTION_RADIUS_INVALID"`, English `reason` |
| `EDGE-19` | `PATCH /api/v1/farms/settings` with `freeKmThreshold > maxRadiusKm`                                                        | `400 VALIDATION_FAILED`; `invalidParams` has `name: "shippingConfig.freeKmThreshold"`, `code: "FARM_SHIPPING_FREE_THRESHOLD_INVALID"`, English `reason`               |
| `EDGE-20` | `PATCH /api/v1/farms/settings` violating both `subscriptionFreeRadiusKm > maxRadiusKm` and `freeKmThreshold > maxRadiusKm` | `400 VALIDATION_FAILED`; `invalidParams` reports both field errors independently                                                                                      |
| `EDGE-21` | `PATCH /api/v1/farms/settings` with `subscriptionFreeRadiusKm === maxRadiusKm` or `freeKmThreshold === maxRadiusKm`        | `200 OK` (boundary equality permitted)                                                                                                                                |
| `EDGE-22` | `GET /api/v1/farms/settings` when Redis `farm:settings:v1` holds legacy 4-key `shippingConfig` without radii               | `safeParse()` fails open to PostgreSQL, backfills Redis with 6-key row (`200 OK`)                                                                                     |

### Concurrency and adversarial matrix (`ADV-1..5`)

| ID      | Scenario                                                                                                                                                   | Expected Behaviour                                                                                                                                            |
| :------ | :--------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `ADV-1` | Slow `GET /farms/settings` misses cache (reads `V1`), `PATCH` commits `V2` + runs `UNLINK` + `SET invalidated_at`, then slow `GET` attempts Redis backfill | Lua script detects `invalidated_at >= readStartedAtMs` and aborts `SET`; next `GET` reads `V2` from DB and caches `V2`                                        |
| `ADV-2` | Two concurrent `PATCH /farms/settings` disabling alternating payment methods (`{ isPayosEnabled: false }` vs `{ isCodEnabled: false }`)                    | Serialized by `FOR UPDATE` on singleton `farms` row; first commits (`200`), second sees remaining flag `false` and returns `422 FARM_PAYMENT_METHOD_REQUIRED` |
| `ADV-3` | Two concurrent `POST /plots` with the same `plotCode`                                                                                                      | First commits (`201`), second hits `plots_plot_code_uidx` (`23505`) and returns `409 PLOT_CODE_ALREADY_EXISTS`                                                |
| `ADV-4` | Concurrent `DELETE /plots/:id` and `POST /seasons` (future `#19`) on the same plot                                                                         | Both lock parent `plots` row (`FOR UPDATE`); serialized `plots` then `seasons` lock order prevents deleting a plot that just gained an active season          |
| `ADV-5` | Staff attempts `POST /media/upload-signature` with `folder: "farms"` as `farm_staff`                                                                       | Rejected with `403 FORBIDDEN` (`MESSAGES.MEDIA.FOLDER_ACCESS_DENIED`); only `admin` and `super_admin` may sign `"farms"` uploads                              |

## Test matrix

- **Factories and mothers (`apps/api/test/factories/`).**
  - `createFarm(db, overrides)` / `FarmMother.default()` (populated with explicit `maxRadiusKm` and `subscriptionFreeRadiusKm` matching `BUSINESS_RULES.SHIPPING` for tests needing an unseeded or custom farm).
  - `createPlot(db, overrides)` / `PlotMother.standard()` / `PlotMother.withLabTests()`.
- **Unit specs.**
  - `FarmSettingsService` (`farm-settings.service.spec.ts`): cache hit, cache miss backfill, Redis failure fallback, Lua stale-guard behavior, `UNLINK` failure resilience, payment-method invariant (using 6-key `shippingConfig`).
  - `ZodValidationPipe` (`zod-validation.pipe.spec.ts`): explicit `API_ERROR_CODES` issue mapping via `VALIDATION_CODE_REASONS` returns the specific error code with English developer `reason`, and `UpdateFarmSettingsDto` schema unit assertions for `INV-FARM-5` and `INV-FARM-6`.
  - `ShippingService` (`shipping.service.spec.ts`) and `OrdersService` (`orders.service.spec.ts`): updated 6-key `shippingConfig` fixtures; `seedTier1Reference` verification asserting populated `maxRadiusKm` and `subscriptionFreeRadiusKm`.
  - `PlotsService` (`plots.service.spec.ts`): query filter/sort escaping, `numeric` and `number` conversion, soft-delete active-season branch.
  - `CloudinaryService` (`cloudinary.service.spec.ts`): folder permissions for `"plots"` (`farm_staff`, `admin`, `super_admin`) and `"farms"` (`admin`, `super_admin`).
- **E2E integration suite (`apps/api/test/integration/farms.spec.ts`, `shipping.spec.ts`).**
  - RBAC matrix across `guest`/`customer`, `sales`, `farm_staff`, `admin`, `super_admin` for `/farms/settings`, `/plots*`, and `/media/upload-signature` (`plots`, `farms`).
  - `GET`/`PATCH /farms/settings`: Redis key population (`TTL <= 86400`), cache hit without DB change reflection until `PATCH` invalidates via `UNLINK`, Redis offline fallback without `500`, `422 FARM_PAYMENT_METHOD_REQUIRED`, `400` validation rejections (`UNRECOGNIZED_KEYS`, invalid `taxId`, negative VND, invalid Cloudinary URL, missing `maxRadiusKm`/`subscriptionFreeRadiusKm`, `<= 0` radii, `subscriptionFreeRadiusKm > maxRadiusKm` returning `FARM_SHIPPING_SUBSCRIPTION_RADIUS_INVALID`, `freeKmThreshold > maxRadiusKm` returning `FARM_SHIPPING_FREE_THRESHOLD_INVALID`, dual violation, boundary equality `200 OK`).
  - `shipping.spec.ts`: `INV-SHIP-3` test writes misconfigured `subscriptionFreeRadiusKm > maxRadiusKm` directly to `farms` via Drizzle (plus cache unlink) rather than `PATCH /farms/settings`.
  - `GET`/`POST`/`PATCH`/`DELETE /plots`: pagination/filtering/sorting, soft-delete hiding, `plotCode` uniqueness and reuse after soft-delete, `areaSqm <= 0` DTO (`400`) and DB check (`23514`), `409 PLOT_HAS_ACTIVE_SEASONS` versus `204` with `harvested` season, and `Promise.all` concurrency tests (`ADV-2`, `ADV-3`).
- **Contract propagation.** Run `bun run types:sync`, `bun run check`, `bun run test`, and `bun run test:e2e` after implementation and commit generated OpenAPI and type artifacts.

## Risks and rollback

- **Redis isolation in parallel tests**: If `FarmSettingsService` constructs its own Redis client without honoring the test worker prefix, parallel E2E workers will pollute each other's `farm:settings:v1` key. Mitigation: reuse `RedisService.getClient()` and verify test harness isolation or key prefixing in `app.helper.ts`.
- **Brief Redis-outage stale window**: If Redis fails only during `PATCH` `UNLINK` and immediately recovers with old keys intact, stale settings can remain until TTL expires. Mitigation: log structured error alert on `UNLINK` failure and include `updatedAt` in the cached payload.
- **Image-only lab certificate restriction**: Lab reports arriving solely as multi-page PDFs require conversion to PNG/JPEG images before upload until a future ADR adds signed `allowed_formats=pdf` handling.
- **Rollback**: Revert application changes and re-run `bun run types:sync`; if rolling back the `plots_area_sqm_positive_chk` constraint migration in non-production environments, issue a forward compensating migration dropping that check constraint.
