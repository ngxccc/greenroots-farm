import { randomBytes } from "node:crypto";
import {
  ConflictException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from "@nestjs/common";
import {
  and,
  asc,
  count,
  desc,
  eq,
  gt,
  ilike,
  inArray,
  isNull,
  lt,
  sql,
  type SQL,
} from "drizzle-orm";
import {
  API_ERROR_CODES,
  BatchStatus,
  computeFlashSaleUnitPriceVnd,
} from "@greenroots/shared";
import { env, resolvePublicStorefrontOrigin } from "@/common/config/env.config";
import { PG_ERROR_CODE } from "@/common/constants/error.constant";
import { MESSAGES } from "@/common/constants/messages.constant";
import { TIME_IN_MS } from "@/common/constants/time.constant";
import type { PaginationMetaDto } from "@/common/dto/api-response.dto";
import { buildPaginationMeta } from "@/common/utils/api-response.util";
import { extractDatabaseErrorDetails } from "@/common/utils/error.util";
import { escapeLikePattern } from "@/common/utils/query.util";
import {
  DATABASE_CONNECTION,
  type DrizzleDB,
} from "@/database/database.module";
import {
  resolveFlashSaleConfig,
  resolveFlashSaleHoursThreshold,
} from "./inventory.helper";
import { batches, products, seasons } from "@/database/schemas";
import { FarmSettingsService } from "@/modules/farms/farm-settings.service";
import { TraceCacheService } from "@/modules/farms/trace-cache.service";
import type {
  BatchProductSummary,
  BatchProjection,
  BatchQrLabelProjection,
  BatchSeasonSummary,
  CreateBatchInput,
  ListBatchesQuery,
  ListNearExpiryQuery,
  NearExpiryBatchProjection,
  ToggleBatchFlashSaleInput,
} from "./dto";
import { CROCKFORD_BASE32_ALPHABET } from "@/common/constants/encoding.constant";
import { formatVnCalendarDate } from "@/common/utils/time.util";
import {
  ALLOWED_BATCH_INTAKE_SEASON_STATUSES,
  BATCH_CODE_MAX_GENERATION_ATTEMPTS,
  BATCH_CODE_RANDOM_LENGTH,
  type BatchSortOption,
} from "./inventory.constant";

const BATCH_COLUMNS = {
  id: batches.id,
  batchCode: batches.batchCode,
  productId: batches.productId,
  seasonId: batches.seasonId,
  harvestDate: batches.harvestDate,
  expirationDate: batches.expirationDate,
  initialQuantity: batches.initialQuantity,
  availableQuantity: batches.availableQuantity,
  status: batches.status,
  isFlashSale: batches.isFlashSale,
  flashSaleDiscountPercent: batches.flashSaleDiscountPercent,
  createdAt: batches.createdAt,
  updatedAt: batches.updatedAt,
} as const;

const BATCH_PRODUCT_SUMMARY_COLUMNS = {
  id: products.id,
  name: products.name,
  slug: products.slug,
  unit: products.unit,
} as const;

const BATCH_SEASON_SUMMARY_COLUMNS = {
  id: seasons.id,
  seasonName: seasons.seasonName,
  plotId: seasons.plotId,
} as const;

type BatchRow = Pick<typeof batches.$inferSelect, keyof typeof BATCH_COLUMNS>;

interface BatchJoinedRow {
  batch: BatchRow;
  product: BatchProductSummary;
  season: BatchSeasonSummary;
}

const BATCH_SORT_EXPRESSIONS = new Map<BatchSortOption, SQL[]>([
  ["createdAt:desc", [desc(batches.createdAt), desc(batches.id)]],
  ["createdAt:asc", [asc(batches.createdAt), desc(batches.id)]],
  ["expirationDate:asc", [asc(batches.expirationDate), desc(batches.id)]],
  ["expirationDate:desc", [desc(batches.expirationDate), desc(batches.id)]],
  ["harvestDate:desc", [desc(batches.harvestDate), desc(batches.id)]],
  ["harvestDate:asc", [asc(batches.harvestDate), desc(batches.id)]],
]);

@Injectable()
export class BatchesService {
  private readonly logger = new Logger(BatchesService.name);

  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly db: DrizzleDB,
    private readonly farmSettingsService: FarmSettingsService,
    private readonly traceCacheService: TraceCacheService,
  ) {}

  async createBatch(input: CreateBatchInput): Promise<BatchProjection> {
    const now = new Date();
    const harvestDate = new Date(input.harvestDate);

    if (harvestDate.getTime() > now.getTime()) {
      throw new UnprocessableEntityException({
        code: API_ERROR_CODES.BATCH_HARVEST_DATE_INVALID,
        detail: MESSAGES.BATCHES.HARVEST_IN_FUTURE,
      });
    }

    const expirationDate = new Date(
      harvestDate.getTime() + input.shelfLifeDays * TIME_IN_MS.DAY,
    );

    if (expirationDate.getTime() <= now.getTime()) {
      throw new UnprocessableEntityException({
        code: API_ERROR_CODES.BATCH_EXPIRED_AT_INTAKE,
        detail: MESSAGES.BATCHES.EXPIRED_AT_INTAKE,
      });
    }

    const hoursThreshold = await this.resolveHoursThreshold();
    const remainingMs = expirationDate.getTime() - now.getTime();
    const initialStatus =
      remainingMs < hoursThreshold * TIME_IN_MS.HOUR
        ? BatchStatus.NEAR_EXPIRY
        : BatchStatus.IN_STOCK;

    const harvestCalendarDateVn = this.formatCalendarDateVn(harvestDate);
    const yyyymmdd = harvestCalendarDateVn.replaceAll("-", "");
    const quantityValue = input.initialQuantity.toFixed(2);

    let createdRow: BatchJoinedRow | undefined;

    for (
      let attempt = 1;
      attempt <= BATCH_CODE_MAX_GENERATION_ATTEMPTS;
      attempt += 1
    ) {
      try {
        createdRow = await this.db.transaction(async (tx) => {
          // Lock products before seasons in fixed order to prevent cross-module deadlocks.
          const [product] = await tx
            .select(BATCH_PRODUCT_SUMMARY_COLUMNS)
            .from(products)
            .where(
              and(eq(products.id, input.productId), isNull(products.deletedAt)),
            )
            .limit(1)
            .for("share");

          if (!product) {
            throw new NotFoundException({
              code: API_ERROR_CODES.PRODUCT_NOT_FOUND,
              detail: MESSAGES.PRODUCTS.NOT_FOUND,
            });
          }

          const [season] = await tx
            .select({
              id: seasons.id,
              seasonName: seasons.seasonName,
              plotId: seasons.plotId,
              startDate: seasons.startDate,
              status: seasons.status,
            })
            .from(seasons)
            .where(eq(seasons.id, input.seasonId))
            .limit(1)
            .for("share");

          if (!season) {
            throw new NotFoundException({
              code: API_ERROR_CODES.SEASON_NOT_FOUND,
              detail: MESSAGES.SEASONS.NOT_FOUND,
            });
          }

          if (!ALLOWED_BATCH_INTAKE_SEASON_STATUSES.includes(season.status)) {
            throw new UnprocessableEntityException({
              code: API_ERROR_CODES.BATCH_SEASON_STATUS_INVALID,
              detail: MESSAGES.BATCHES.SEASON_STATUS_INVALID,
            });
          }

          if (harvestCalendarDateVn < season.startDate) {
            throw new UnprocessableEntityException({
              code: API_ERROR_CODES.BATCH_HARVEST_DATE_INVALID,
              detail: MESSAGES.BATCHES.HARVEST_BEFORE_SEASON_START,
            });
          }

          const batchCode = this.buildBatchCode(yyyymmdd, product.slug);

          const [inserted] = await tx
            .insert(batches)
            .values({
              batchCode,
              productId: product.id,
              seasonId: season.id,
              harvestDate,
              expirationDate,
              initialQuantity: quantityValue,
              availableQuantity: quantityValue,
              status: initialStatus,
            })
            .returning(BATCH_COLUMNS);

          if (!inserted) {
            throw new Error("Failed to insert batch record.");
          }

          return {
            batch: inserted,
            product,
            season: {
              id: season.id,
              seasonName: season.seasonName,
              plotId: season.plotId,
            },
          };
        });

        break;
      } catch (error) {
        if (this.isBatchCodeUniqueViolation(error)) {
          if (attempt < BATCH_CODE_MAX_GENERATION_ATTEMPTS) {
            this.logger.warn(
              `Batch code collision on attempt ${attempt}; retrying with a new suffix.`,
            );
            continue;
          }

          throw new ConflictException({
            code: API_ERROR_CODES.CONCURRENCY_CONFLICT,
            detail: MESSAGES.BATCHES.CODE_GENERATION_EXHAUSTED,
          });
        }

        throw error;
      }
    }

    if (!createdRow) {
      throw new ConflictException({
        code: API_ERROR_CODES.CONCURRENCY_CONFLICT,
        detail: MESSAGES.BATCHES.CODE_GENERATION_EXHAUSTED,
      });
    }

    // Clear any 30s negative-cache marker after commit; fail-open per ADR-0024.
    await this.traceCacheService.invalidateByBatchCodes([
      createdRow.batch.batchCode,
    ]);

    return this.toProjection(createdRow);
  }

  async listBatches(
    query: ListBatchesQuery,
  ): Promise<{ items: BatchProjection[]; meta: PaginationMetaDto }> {
    const conditions: SQL[] = [];

    if (query.productId !== undefined) {
      conditions.push(eq(batches.productId, query.productId));
    }

    if (query.seasonId !== undefined) {
      conditions.push(eq(batches.seasonId, query.seasonId));
    }

    if (query.status !== undefined) {
      conditions.push(eq(batches.status, query.status));
    }

    if (query.search !== undefined) {
      const pattern = `%${escapeLikePattern(query.search)}%`;
      conditions.push(ilike(batches.batchCode, pattern));
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;
    const orderBy =
      BATCH_SORT_EXPRESSIONS.get(query.sort) ??
      BATCH_SORT_EXPRESSIONS.get("createdAt:desc")!;
    const offset = (query.page - 1) * query.limit;

    const [totalRow] = await this.db
      .select({ total: count() })
      .from(batches)
      .innerJoin(products, eq(batches.productId, products.id))
      .innerJoin(seasons, eq(batches.seasonId, seasons.id))
      .where(whereClause);

    const rows = await this.db
      .select({
        batch: BATCH_COLUMNS,
        product: BATCH_PRODUCT_SUMMARY_COLUMNS,
        season: BATCH_SEASON_SUMMARY_COLUMNS,
      })
      .from(batches)
      .innerJoin(products, eq(batches.productId, products.id))
      .innerJoin(seasons, eq(batches.seasonId, seasons.id))
      .where(whereClause)
      .orderBy(...orderBy)
      .limit(query.limit)
      .offset(offset);

    const total = Number(totalRow?.total ?? 0);

    return {
      items: rows.map((row) =>
        this.toProjection({
          batch: row.batch,
          product: row.product,
          season: row.season,
        }),
      ),
      meta: buildPaginationMeta(total, query.page, query.limit),
    };
  }

  async getBatchById(id: string): Promise<BatchProjection> {
    const [row] = await this.db
      .select({
        batch: BATCH_COLUMNS,
        product: BATCH_PRODUCT_SUMMARY_COLUMNS,
        season: BATCH_SEASON_SUMMARY_COLUMNS,
      })
      .from(batches)
      .innerJoin(products, eq(batches.productId, products.id))
      .innerJoin(seasons, eq(batches.seasonId, seasons.id))
      .where(eq(batches.id, id))
      .limit(1);

    if (!row) {
      throw new NotFoundException({
        code: API_ERROR_CODES.BATCH_NOT_FOUND,
        detail: MESSAGES.BATCHES.NOT_FOUND,
      });
    }

    return this.toProjection(row);
  }

  async listNearExpiryBatches(
    query: ListNearExpiryQuery,
  ): Promise<{ items: NearExpiryBatchProjection[]; meta: PaginationMetaDto }> {
    const { hoursThreshold, discountPercent: defaultDiscountPercent } =
      await resolveFlashSaleConfig(this.farmSettingsService, this.logger);
    const now = new Date();
    const cutoff = new Date(now.getTime() + hoursThreshold * TIME_IN_MS.HOUR);
    const offset = (query.page - 1) * query.limit;

    const whereClause = and(
      inArray(batches.status, [BatchStatus.IN_STOCK, BatchStatus.NEAR_EXPIRY]),
      sql`${batches.availableQuantity} > 0`,
      gt(batches.expirationDate, now),
      lt(batches.expirationDate, cutoff),
    );

    const [totalRow] = await this.db
      .select({ total: count() })
      .from(batches)
      .innerJoin(products, eq(batches.productId, products.id))
      .innerJoin(seasons, eq(batches.seasonId, seasons.id))
      .where(whereClause);

    const rows = await this.db
      .select({
        batch: BATCH_COLUMNS,
        product: BATCH_PRODUCT_SUMMARY_COLUMNS,
        season: BATCH_SEASON_SUMMARY_COLUMNS,
        basePrice: products.basePrice,
        salePrice: products.salePrice,
      })
      .from(batches)
      .innerJoin(products, eq(batches.productId, products.id))
      .innerJoin(seasons, eq(batches.seasonId, seasons.id))
      .where(whereClause)
      .orderBy(asc(batches.expirationDate), asc(batches.id))
      .limit(query.limit)
      .offset(offset);

    const total = Number(totalRow?.total ?? 0);

    return {
      items: rows.map((row) => {
        const effectiveDiscountPercent =
          row.batch.isFlashSale && row.batch.flashSaleDiscountPercent !== null
            ? row.batch.flashSaleDiscountPercent
            : defaultDiscountPercent;
        const rescuePriceVnd = computeFlashSaleUnitPriceVnd(
          row.basePrice,
          effectiveDiscountPercent,
        );
        const hoursRemaining = Math.max(
          0,
          Math.round(
            ((row.batch.expirationDate.getTime() - now.getTime()) /
              TIME_IN_MS.HOUR) *
              100,
          ) / 100,
        );

        return {
          ...this.toProjection({
            batch: row.batch,
            product: row.product,
            season: row.season,
          }),
          basePriceVnd: row.basePrice,
          salePriceVnd: row.salePrice,
          effectiveDiscountPercent,
          rescuePriceVnd,
          hoursRemaining,
        };
      }),
      meta: buildPaginationMeta(total, query.page, query.limit),
    };
  }

  async toggleBatchFlashSale(
    id: string,
    input: ToggleBatchFlashSaleInput,
  ): Promise<BatchProjection> {
    const { hoursThreshold, discountPercent: defaultDiscountPercent } =
      await resolveFlashSaleConfig(this.farmSettingsService, this.logger);
    const now = new Date();
    const cutoff = new Date(now.getTime() + hoursThreshold * TIME_IN_MS.HOUR);

    const { previousStatus, updatedRow } = await this.db.transaction(
      async (tx) => {
        const [lockedBatch] = await tx
          .select({
            id: batches.id,
            status: batches.status,
            availableQuantity: batches.availableQuantity,
            expirationDate: batches.expirationDate,
          })
          .from(batches)
          .where(eq(batches.id, id))
          .limit(1)
          .for("update");

        if (!lockedBatch) {
          throw new NotFoundException({
            code: API_ERROR_CODES.BATCH_NOT_FOUND,
            detail: MESSAGES.BATCHES.NOT_FOUND,
          });
        }

        if (input.enabled) {
          const isSellableStatus =
            lockedBatch.status === BatchStatus.IN_STOCK ||
            lockedBatch.status === BatchStatus.NEAR_EXPIRY;
          const hasStock = Number(lockedBatch.availableQuantity) > 0;
          const isWithinWindow =
            lockedBatch.expirationDate.getTime() > now.getTime() &&
            lockedBatch.expirationDate.getTime() < cutoff.getTime();

          if (!isSellableStatus || !hasStock || !isWithinWindow) {
            throw new UnprocessableEntityException({
              code: API_ERROR_CODES.BATCH_FLASH_SALE_NOT_ELIGIBLE,
              detail: MESSAGES.BATCHES.FLASH_SALE_NOT_ELIGIBLE,
            });
          }

          const resolvedDiscount =
            input.discountPercent ?? defaultDiscountPercent;

          await tx
            .update(batches)
            .set({
              isFlashSale: true,
              flashSaleDiscountPercent: resolvedDiscount,
              status: BatchStatus.NEAR_EXPIRY,
              updatedAt: now,
            })
            .where(eq(batches.id, lockedBatch.id));
        } else {
          await tx
            .update(batches)
            .set({
              isFlashSale: false,
              flashSaleDiscountPercent: null,
              updatedAt: now,
            })
            .where(eq(batches.id, lockedBatch.id));
        }

        const [joined] = await tx
          .select({
            batch: BATCH_COLUMNS,
            product: BATCH_PRODUCT_SUMMARY_COLUMNS,
            season: BATCH_SEASON_SUMMARY_COLUMNS,
          })
          .from(batches)
          .innerJoin(products, eq(batches.productId, products.id))
          .innerJoin(seasons, eq(batches.seasonId, seasons.id))
          .where(eq(batches.id, lockedBatch.id))
          .limit(1);

        if (!joined) {
          throw new NotFoundException({
            code: API_ERROR_CODES.BATCH_NOT_FOUND,
            detail: MESSAGES.BATCHES.NOT_FOUND,
          });
        }

        return {
          previousStatus: lockedBatch.status,
          updatedRow: joined,
        };
      },
    );

    if (
      previousStatus === BatchStatus.IN_STOCK &&
      updatedRow.batch.status === BatchStatus.NEAR_EXPIRY
    ) {
      await this.traceCacheService.invalidateByBatchCodes([
        updatedRow.batch.batchCode,
      ]);
    }

    return this.toProjection(updatedRow);
  }

  async getBatchQrLabel(id: string): Promise<BatchQrLabelProjection> {
    const [row] = await this.db
      .select({
        batchCode: batches.batchCode,
        harvestDate: batches.harvestDate,
        expirationDate: batches.expirationDate,
        productName: products.name,
        unit: products.unit,
      })
      .from(batches)
      .innerJoin(products, eq(batches.productId, products.id))
      .where(eq(batches.id, id))
      .limit(1);

    if (!row) {
      throw new NotFoundException({
        code: API_ERROR_CODES.BATCH_NOT_FOUND,
        detail: MESSAGES.BATCHES.NOT_FOUND,
      });
    }

    const origin = resolvePublicStorefrontOrigin(
      env.STOREFRONT_URL,
      env.NODE_ENV,
    );
    const traceUrl = new URL(
      `/trace/${encodeURIComponent(row.batchCode)}`,
      origin,
    ).toString();

    return {
      batchCode: row.batchCode,
      traceUrl,
      labelPayload: {
        batchCode: row.batchCode,
        productName: row.productName,
        unit: row.unit,
        harvestDate: row.harvestDate.toISOString(),
        expirationDate: row.expirationDate.toISOString(),
        qrValue: traceUrl,
      },
    };
  }

  protected buildBatchCode(yyyymmdd: string, productSlug: string): string {
    const cleanTag = productSlug
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, "")
      .slice(0, 6);
    const productTag = cleanTag.length > 0 ? cleanTag : "ITEM";
    const suffix = this.generateRandomCodeSuffix();

    return `BATCH-${yyyymmdd}-${productTag}-${suffix}`;
  }

  protected generateRandomCodeSuffix(): string {
    const bytes = randomBytes(BATCH_CODE_RANDOM_LENGTH);
    let suffix = "";
    for (const byte of bytes) {
      suffix += CROCKFORD_BASE32_ALPHABET[byte % 32];
    }
    return suffix;
  }

  private async resolveHoursThreshold(): Promise<number> {
    return resolveFlashSaleHoursThreshold(
      this.farmSettingsService,
      this.logger,
    );
  }

  private formatCalendarDateVn(date: Date): string {
    return formatVnCalendarDate(date);
  }

  private isBatchCodeUniqueViolation(error: unknown): boolean {
    const details = extractDatabaseErrorDetails(error);
    return (
      details.isDatabaseError &&
      details.code === PG_ERROR_CODE.UNIQUE_VIOLATION &&
      details.constraint === "batches_batch_code_uidx"
    );
  }

  private toProjection(row: BatchJoinedRow): BatchProjection {
    return {
      id: row.batch.id,
      batchCode: row.batch.batchCode,
      productId: row.batch.productId,
      seasonId: row.batch.seasonId,
      product: row.product,
      season: row.season,
      harvestDate: row.batch.harvestDate.toISOString(),
      expirationDate: row.batch.expirationDate.toISOString(),
      initialQuantity: Number(row.batch.initialQuantity),
      availableQuantity: Number(row.batch.availableQuantity),
      status: row.batch.status,
      isFlashSale: row.batch.isFlashSale,
      flashSaleDiscountPercent: row.batch.flashSaleDiscountPercent,
      createdAt: row.batch.createdAt.toISOString(),
      updatedAt: row.batch.updatedAt.toISOString(),
    };
  }
}
