import {
  BatchStatus,
  BUSINESS_RULES,
  calculateDeliveryQuote,
  ComplaintCategory,
  ComplaintRefundChannel,
  ComplaintResolution,
  ComplaintStatus,
  DeliveryDay,
  FarmingActionType,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  PaymentTransactionType,
  SeasonStatus,
  SubscriptionStatus,
  UserRole,
  UserStatus,
  WasteLogStatus,
  type ShippingQuoteConfig,
} from "@greenroots/shared";
import { env } from "@/common/config/env.config";
import { hashPassword } from "@/common/utils/crypto.util";
import type { DrizzleDB } from "@/database/database.module";
import {
  batchAllocations,
  batches,
  categories,
  complaints,
  farmingLogs,
  orderItems,
  orders,
  payments,
  plots,
  products,
  seasons,
  subscriptionPlans,
  subscriptions,
  userAddresses,
  users,
  wasteLogs,
  type NewBatch,
  type NewBatchAllocation,
  type NewCategory,
  type NewComplaint,
  type NewFarmingLog,
  type NewOrder,
  type NewOrderItem,
  type NewPayment,
  type NewPlot,
  type NewProduct,
  type NewSeason,
  type NewSubscription,
  type NewSubscriptionPlan,
  type NewUser,
  type NewUserAddress,
  type NewWasteLog,
} from "@/database/schemas";
import { seedDate, seedTimestamp } from "../constants/seed-dates.constant";
import { SEED_IDS } from "../constants/seed-ids.constant";
import { SEED_ACCOUNT_PASSWORD } from "../constants/seed-passwords.constant";
import {
  COMPLAINT_REASONS,
  FARMING_LOG_DESCRIPTIONS,
  RICH_CUSTOMER_FIRST_NAMES,
  RICH_CUSTOMER_LAST_NAMES,
  RICH_CUSTOMER_MIDDLE_NAMES,
  RICH_EXTRA_CATEGORIES,
  RICH_EXTRA_PRODUCTS,
  RICH_HCMC_ADDRESSES,
  WASTE_REASONS,
  WASTE_REJECTION_REASONS,
} from "../constants/seed-rich-pools.constant";
import {
  createSeedPrng,
  insertInChunks,
  type SeedPrng,
} from "../utils/seed-prng.util";

/** Row counts inserted by the Tier 4 rich seeder. */
export interface Tier4RichResult {
  users: number;
  plots: number;
  seasons: number;
  categories: number;
  products: number;
  batches: number;
  farmingLogs: number;
  wasteLogs: number;
  subscriptionPlans: number;
  userAddresses: number;
  orders: number;
  orderItems: number;
  batchAllocations: number;
  subscriptions: number;
  payments: number;
  complaints: number;
}

/** Zeroed Tier 4 result used when running the `baseline` profile. */
export const EMPTY_TIER4_RESULT: Tier4RichResult = {
  users: 0,
  plots: 0,
  seasons: 0,
  categories: 0,
  products: 0,
  batches: 0,
  farmingLogs: 0,
  wasteLogs: 0,
  subscriptionPlans: 0,
  userAddresses: 0,
  orders: 0,
  orderItems: 0,
  batchAllocations: 0,
  subscriptions: 0,
  payments: 0,
  complaints: 0,
};

const NAMESPACE = {
  user: 0x0001,
  address: 0x0002,
  plot: 0x0003,
  season: 0x0004,
  category: 0x0005,
  product: 0x0006,
  batch: 0x0007,
  farmingLog: 0x0008,
  wasteLog: 0x0009,
  plan: 0x000a,
  subscription: 0x000b,
  order: 0x000c,
  orderItem: 0x000d,
  allocation: 0x000e,
  payment: 0x000f,
  complaint: 0x0010,
} as const;

const ADDRESSES_PER_CUSTOMER_SLOT = 10;
const SUBSCRIPTION_PAYMENT_ID_OFFSET = 100_000;
const ORDER_PAYOS_CODE_BASE = 900_000_000;
const SUB_PAYOS_CODE_BASE = 950_000_000;

const FARM_ORIGIN = {
  latitude: BUSINESS_RULES.FULFILLMENT_HUB.LATITUDE,
  longitude: BUSINESS_RULES.FULFILLMENT_HUB.LONGITUDE,
};

const SEED_SHIPPING_CONFIG: ShippingQuoteConfig = {
  baseFeeVnd: BUSINESS_RULES.SHIPPING.BASE_FEE_VND,
  freeKmThreshold: BUSINESS_RULES.SHIPPING.FREE_KM_THRESHOLD,
  perKmRateVnd: BUSINESS_RULES.SHIPPING.PER_KM_RATE_VND,
  detourFactor: BUSINESS_RULES.SHIPPING.DETOUR_FACTOR,
  maxRadiusKm: BUSINESS_RULES.SHIPPING.MAX_RADIUS_KM,
  subscriptionFreeRadiusKm: BUSINESS_RULES.SHIPPING.SUBSCRIPTION_FREE_RADIUS_KM,
};

interface CustomerRecord {
  id: string;
  fullName: string;
  phone: string;
  address: {
    id: string;
    receiverName: string;
    phoneNumber: string;
    fullAddress: string;
    distanceKm: string;
    retailShippingFeeVnd: number;
    subscriptionShippingFeeVnd: number;
  };
}

interface ProductRecord {
  id: string;
  effectivePrice: number;
  isActive: boolean;
}

interface BatchState {
  id: string;
  batchCode: string;
  seasonId: string;
  productId: string;
  harvestDate: Date;
  expirationDate: Date;
  initialQty: number;
  remainingQty: number;
  status: BatchStatus;
  isFlashSale: boolean;
  flashSaleDiscountPercent: number | null;
}

function formatQty(value: number): string {
  return Math.max(0, value).toFixed(2);
}

function quoteForCoordinates(
  latitude: string,
  longitude: string,
  isSubscription: boolean,
): { distanceKm: string; feeVnd: number } {
  const quote = calculateDeliveryQuote(
    FARM_ORIGIN,
    { latitude: Number(latitude), longitude: Number(longitude) },
    SEED_SHIPPING_CONFIG,
    { isSubscription },
  );
  return {
    distanceKm: quote.roadDistanceKm.toFixed(2),
    feeVnd: quote.feeVnd ?? BUSINESS_RULES.SHIPPING.BASE_FEE_VND,
  };
}

function buildRichCustomers(
  prng: SeedPrng,
  scale: number,
  passwordHash: string,
): {
  userRows: NewUser[];
  addressRows: NewUserAddress[];
  customers: CustomerRecord[];
} {
  const count = 25 * scale;
  const userRows: NewUser[] = [];
  const addressRows: NewUserAddress[] = [];
  const customers: CustomerRecord[] = [];

  for (let i = 1; i <= count; i++) {
    const userId = prng.uuid(NAMESPACE.user, i);
    const fullName = `${prng.pick(RICH_CUSTOMER_LAST_NAMES)} ${prng.pick(RICH_CUSTOMER_MIDDLE_NAMES)} ${prng.pick(RICH_CUSTOMER_FIRST_NAMES)}`;
    const phone = `09${String(10000000 + i).padStart(8, "0")}`;

    userRows.push({
      id: userId,
      email: `qa.customer.${String(i)}@greenroots.farm`,
      phone,
      password: passwordHash,
      fullName,
      role: UserRole.CUSTOMER,
      rewardPoints: prng.int(0, 80) * 1000,
      status: i % 19 === 0 ? UserStatus.INACTIVE : UserStatus.ACTIVE,
      emailVerified: true,
    });

    const addressCount = prng.chance(0.4) ? 2 : 1;
    let primaryAddress: CustomerRecord["address"] | null = null;

    for (let j = 0; j < addressCount; j++) {
      const addrId = prng.uuid(
        NAMESPACE.address,
        i * ADDRESSES_PER_CUSTOMER_SLOT + j,
      );
      const tpl = prng.pick(RICH_HCMC_ADDRESSES);
      const street = `${String(prng.int(1, 450))} ${tpl.street.replace(/^\d+\s*/, "")}`;
      const fullAddress = `${street}, ${tpl.ward}, ${tpl.district}, ${BUSINESS_RULES.DEFAULT_DELIVERY_CITY}`;

      addressRows.push({
        id: addrId,
        userId,
        receiverName: fullName,
        phoneNumber: phone,
        streetAddress: `${street}, ${tpl.ward}`,
        placeId: `${tpl.placeId}_${String(i)}_${String(j)}`,
        ward: tpl.ward,
        city: BUSINESS_RULES.DEFAULT_DELIVERY_CITY,
        latitude: tpl.latitude,
        longitude: tpl.longitude,
        isDefault: j === 0,
      });

      if (j === 0) {
        const retailQuote = quoteForCoordinates(
          tpl.latitude,
          tpl.longitude,
          false,
        );
        const subQuote = quoteForCoordinates(tpl.latitude, tpl.longitude, true);
        primaryAddress = {
          id: addrId,
          receiverName: fullName,
          phoneNumber: phone,
          fullAddress,
          distanceKm: retailQuote.distanceKm,
          retailShippingFeeVnd: retailQuote.feeVnd,
          subscriptionShippingFeeVnd: subQuote.feeVnd,
        };
      }
    }

    if (primaryAddress) {
      customers.push({
        id: userId,
        fullName,
        phone,
        address: primaryAddress,
      });
    }
  }

  return { userRows, addressRows, customers };
}

function buildPlotsAndSeasons(
  prng: SeedPrng,
  cloudName: string,
): {
  plotRows: NewPlot[];
  seasonRows: NewSeason[];
  activeSeasonIds: string[];
  allSeasonIds: string[];
} {
  const extraPlotSpecs = [
    {
      code: "PLOT-C1",
      name: "Lô C1 - Nhà màng Củ & Quả Đơn Dương",
      area: "1500.00",
    },
    {
      code: "PLOT-D1",
      name: "Lô D1 - Thủy canh Xà lách Lạc Dương",
      area: "950.00",
    },
    {
      code: "PLOT-E1",
      name: "Lô E1 - Nhà lạnh Nấm hữu cơ Đức Trọng",
      area: "600.00",
    },
    {
      code: "PLOT-F2",
      name: "Lô F2 - Vườn Dâu tây Giá thể Treo",
      area: "1100.00",
    },
  ] as const;

  const plotRows: NewPlot[] = [];
  const seasonRows: NewSeason[] = [];
  const activeSeasonIds: string[] = [
    SEED_IDS.seasonTomato,
    SEED_IDS.seasonSpinach,
  ];
  const allSeasonIds: string[] = [
    SEED_IDS.seasonTomato,
    SEED_IDS.seasonSpinach,
  ];

  let seasonSeq = 1;

  // Baseline plots only receive historical completed seasons so
  // `seasons_one_active_per_plot_uidx` remains intact.
  for (const basePlotId of [SEED_IDS.plotA1, SEED_IDS.plotB2]) {
    const completedId = prng.uuid(NAMESPACE.season, seasonSeq++);
    seasonRows.push({
      id: completedId,
      plotId: basePlotId,
      seasonName: `Vụ Hè Thu 2026 - Lứa ${String(seasonSeq)}`,
      startDate: seedDate(-150),
      expectedHarvestDate: seedDate(-95),
      status: SeasonStatus.COMPLETED,
    });
    allSeasonIds.push(completedId);
  }

  extraPlotSpecs.forEach((spec, idx) => {
    const plotId = prng.uuid(NAMESPACE.plot, idx + 1);
    plotRows.push({
      id: plotId,
      farmId: SEED_IDS.farm,
      plotCode: spec.code,
      name: spec.name,
      areaSqm: spec.area,
      soilTestResult: {
        ph: prng.float(6.1, 6.8, 1),
        nitrogen_ppm: prng.int(35, 50),
        phosphorus_ppm: prng.int(22, 35),
        potassium_ppm: prng.int(30, 44),
        heavy_metals: { lead_ppm: 0.01, cadmium_ppm: 0.01, pass: true },
        tested_at: seedTimestamp(-60, 2, 0).toISOString(),
        certificate_url: `https://res.cloudinary.com/${cloudName}/image/upload/v1/plots/soil-${spec.code.toLowerCase()}.png`,
      },
    });

    const activeId = prng.uuid(NAMESPACE.season, seasonSeq++);
    seasonRows.push({
      id: activeId,
      plotId,
      seasonName: `Vụ Đông Xuân 2026 - ${spec.code}`,
      startDate: seedDate(-75),
      expectedHarvestDate: seedDate(25),
      status: SeasonStatus.ACTIVE,
    });
    activeSeasonIds.push(activeId);
    allSeasonIds.push(activeId);

    const historicalId = prng.uuid(NAMESPACE.season, seasonSeq++);
    seasonRows.push({
      id: historicalId,
      plotId,
      seasonName: `Vụ Thu 2026 - ${spec.code}`,
      startDate: seedDate(-160),
      expectedHarvestDate: seedDate(-92),
      status: idx % 2 === 0 ? SeasonStatus.COMPLETED : SeasonStatus.HARVESTED,
    });
    allSeasonIds.push(historicalId);
  });

  return { plotRows, seasonRows, activeSeasonIds, allSeasonIds };
}

function buildCategoriesAndProducts(
  prng: SeedPrng,
  cloudName: string,
): {
  categoryRows: NewCategory[];
  productRows: NewProduct[];
  catalogProducts: ProductRecord[];
} {
  const categoryIdMap = new Map<string, string>([
    ["leafy", SEED_IDS.categoryLeafy],
    ["roots", SEED_IDS.categoryRoots],
    ["cherryTomato", SEED_IDS.categoryCherryTomato],
  ]);

  const categoryRows: NewCategory[] = [];
  RICH_EXTRA_CATEGORIES.forEach((cat, idx) => {
    const id = prng.uuid(NAMESPACE.category, idx + 1);
    categoryIdMap.set(cat.key, id);
  });

  RICH_EXTRA_CATEGORIES.forEach((cat) => {
    const id = categoryIdMap.get(cat.key)!;
    const parentId = cat.parentKey
      ? (categoryIdMap.get(cat.parentKey) ?? null)
      : null;
    categoryRows.push({
      id,
      name: cat.name,
      slug: cat.slug,
      description: cat.description,
      parentId,
      sortOrder: cat.sortOrder,
      isActive: true,
    });
  });

  const productRows: NewProduct[] = [];
  const catalogProducts: ProductRecord[] = [
    { id: SEED_IDS.productCherryTomato, effectivePrice: 45000, isActive: true },
    { id: SEED_IDS.productSpinach, effectivePrice: 35000, isActive: true },
    { id: SEED_IDS.productLettuce, effectivePrice: 40000, isActive: true },
  ];

  RICH_EXTRA_PRODUCTS.forEach((prod, idx) => {
    const id = prng.uuid(NAMESPACE.product, idx + 1);
    const categoryId =
      categoryIdMap.get(prod.categoryKey) ?? SEED_IDS.categoryLeafy;
    productRows.push({
      id,
      categoryId,
      name: prod.name,
      slug: prod.slug,
      description: prod.description,
      storageInstructions: prod.storageInstructions,
      basePrice: prod.basePrice,
      salePrice: prod.salePrice,
      unit: prod.unit,
      imageUrls: [
        `https://res.cloudinary.com/${cloudName}/image/upload/v1/products/${prod.slug}.webp`,
      ],
      isVietGap: prod.isVietGap,
      isUsda: prod.isUsda,
      isSubscriptionEligible: prod.isSubscriptionEligible,
      isActive: prod.isActive,
    });

    catalogProducts.push({
      id,
      effectivePrice: prod.salePrice ?? prod.basePrice,
      isActive: prod.isActive,
    });
  });

  return { categoryRows, productRows, catalogProducts };
}

function buildFarmingLogs(
  prng: SeedPrng,
  seasonIds: readonly string[],
  scale: number,
): NewFarmingLog[] {
  const rows: NewFarmingLog[] = [];
  const actions = Object.keys(FARMING_LOG_DESCRIPTIONS) as Exclude<
    FarmingActionType,
    "correction"
  >[];
  const logsBySeason = new Map<string, string[]>();
  const total = 90 * scale;

  for (let i = 1; i <= total; i++) {
    const id = prng.uuid(NAMESPACE.farmingLog, i);
    const seasonId = prng.pick(seasonIds);
    const existingInSeason = logsBySeason.get(seasonId) ?? [];

    const isCorrection = existingInSeason.length > 0 && i % 10 === 0;
    if (isCorrection) {
      const targetId = prng.pick(existingInSeason);
      rows.push({
        id,
        seasonId,
        staffId: SEED_IDS.farmStaff,
        actionType: FarmingActionType.CORRECTION,
        description:
          "Bổ sung đính chính thông số ghi nhận nhật ký canh tác trước đó.",
        correctsLogId: targetId,
        loggedAt: seedTimestamp(-prng.int(1, 20), prng.int(1, 10), 0),
      });
    } else {
      const actionType = prng.pick(actions);
      const description = prng.pick(FARMING_LOG_DESCRIPTIONS[actionType]);
      rows.push({
        id,
        seasonId,
        staffId: SEED_IDS.farmStaff,
        actionType,
        description,
        loggedAt: seedTimestamp(-prng.int(3, 85), prng.int(1, 10), 0),
      });
      existingInSeason.push(id);
      logsBySeason.set(seasonId, existingInSeason);
    }
  }

  return rows;
}

function buildBatchStates(
  prng: SeedPrng,
  catalogProducts: readonly ProductRecord[],
  activeSeasonIds: readonly string[],
  allSeasonIds: readonly string[],
  scale: number,
): BatchState[] {
  const states: BatchState[] = [];
  let seq = 1;

  for (const product of catalogProducts) {
    if (!product.isActive) continue;

    const perProduct = 3 * scale;
    for (let k = 0; k < perProduct; k++) {
      const mod = seq % 5;
      let status: BatchStatus;
      let harvestOffset: number;
      let expiryOffset: number;

      if (mod === 0) {
        status = BatchStatus.NEAR_EXPIRY;
        harvestOffset = -prng.int(4, 7);
        expiryOffset = prng.int(1, 2);
      } else if (mod === 1) {
        status = BatchStatus.SOLD_OUT;
        harvestOffset = -prng.int(12, 25);
        expiryOffset = -prng.int(1, 4);
      } else if (mod === 2) {
        status = BatchStatus.EXPIRED;
        harvestOffset = -prng.int(25, 45);
        expiryOffset = -prng.int(2, 12);
      } else {
        status = BatchStatus.IN_STOCK;
        harvestOffset = -prng.int(1, 6);
        expiryOffset = prng.int(5, 14);
      }

      const initialQty = prng.int(80, 220);
      const isSellable =
        status === BatchStatus.IN_STOCK || status === BatchStatus.NEAR_EXPIRY;
      const enableFlashSale =
        isSellable &&
        ((status === BatchStatus.NEAR_EXPIRY && prng.chance(0.65)) ||
          (status === BatchStatus.IN_STOCK && prng.chance(0.15)));

      states.push({
        id: prng.uuid(NAMESPACE.batch, seq),
        batchCode: `BATCH-QA-${String(seq).padStart(4, "0")}`,
        seasonId: isSellable
          ? prng.pick(activeSeasonIds)
          : prng.pick(allSeasonIds),
        productId: product.id,
        harvestDate: seedTimestamp(harvestOffset, 21, 0),
        expirationDate: seedTimestamp(expiryOffset, 21, 0),
        initialQty,
        remainingQty: initialQty,
        status,
        isFlashSale: enableFlashSale,
        flashSaleDiscountPercent: enableFlashSale
          ? prng.pick([15, 20, 25, 30, 40])
          : null,
      });
      seq++;
    }
  }

  return states;
}

function buildWasteLogs(
  prng: SeedPrng,
  batchStates: BatchState[],
  cloudName: string,
  scale: number,
): NewWasteLog[] {
  const rows: NewWasteLog[] = [];
  const count = 24 * scale;

  for (let i = 1; i <= count; i++) {
    const batch = prng.pick(batchStates);
    const maxWaste = Math.min(12, Math.floor(batch.remainingQty * 0.25));
    if (maxWaste < 1) continue;

    const qty = prng.int(1, maxWaste);
    const mod = i % 3;
    const status =
      mod === 0
        ? WasteLogStatus.PENDING_APPROVAL
        : mod === 1
          ? WasteLogStatus.APPROVED
          : WasteLogStatus.REJECTED;

    if (status === WasteLogStatus.APPROVED) {
      batch.remainingQty -= qty;
    }

    const reviewedAt =
      status === WasteLogStatus.PENDING_APPROVAL
        ? null
        : seedTimestamp(-prng.int(0, 15), 8, 30);

    rows.push({
      id: prng.uuid(NAMESPACE.wasteLog, i),
      batchId: batch.id,
      reportedBy: SEED_IDS.farmStaff,
      reviewedBy:
        status === WasteLogStatus.PENDING_APPROVAL ? null : SEED_IDS.admin,
      discardedQuantity: formatQty(qty),
      reason: prng.pick(WASTE_REASONS),
      rejectionReason:
        status === WasteLogStatus.REJECTED
          ? prng.pick(WASTE_REJECTION_REASONS)
          : null,
      mediaUrls: [
        `https://res.cloudinary.com/${cloudName}/image/upload/v1/waste_logs/qa-waste-${String(i)}.jpg`,
      ],
      status,
      reviewedAt,
    });
  }

  return rows;
}

function buildSubscriptions(
  prng: SeedPrng,
  customers: readonly CustomerRecord[],
  scale: number,
): {
  planRows: NewSubscriptionPlan[];
  subscriptionRows: NewSubscription[];
  paymentRows: NewPayment[];
  activeSubscriptionByCustomer: Map<string, string>;
} {
  const planSpecs = [
    {
      id: prng.uuid(NAMESPACE.plan, 1),
      name: "Gói Rau Văn Phòng 2 Tuần",
      slug: "goi-rau-van-phong-2-tuan",
      description: "4 lần giao định kỳ, phù hợp gia đình nhỏ 2-3 người.",
      price: 680000,
      totalDeliveries: 4,
      weightPerDeliveryKg: "3.50",
      basketDescription:
        "Mỗi lần giao: 1.5kg rau ăn lá + 1.5kg củ quả + 0.5kg rau gia vị.",
      isActive: true,
    },
    {
      id: prng.uuid(NAMESPACE.plan, 2),
      name: "Gói Rau Hữu Cơ Cao Cấp 1 Tháng",
      slug: "goi-rau-huu-co-cao-cap-1-thang",
      description: "8 lần giao kèm nấm và quả mọng theo tuần.",
      price: 1850000,
      totalDeliveries: 8,
      weightPerDeliveryKg: "6.50",
      basketDescription:
        "Mỗi lần giao: 2.5kg rau lá + 2.5kg củ quả + 1kg nấm + 0.5kg quả mọng.",
      isActive: true,
    },
  ];

  const planRows: NewSubscriptionPlan[] = planSpecs;
  const subscriptionRows: NewSubscription[] = [];
  const paymentRows: NewPayment[] = [];
  const activeSubscriptionByCustomer = new Map<string, string>();
  const totalSubs = 20 * scale;

  const statuses = [
    SubscriptionStatus.ACTIVE,
    SubscriptionStatus.ACTIVE,
    SubscriptionStatus.PAUSED,
    SubscriptionStatus.COMPLETED,
    SubscriptionStatus.CANCELLED,
    SubscriptionStatus.PENDING_PAYMENT,
  ] as const;

  for (let i = 1; i <= totalSubs; i++) {
    const customer = customers[(i - 1) % customers.length]!;
    const plan = planSpecs[i % planSpecs.length]!;
    const status = prng.pick(statuses);
    const id = prng.uuid(NAMESPACE.subscription, i);
    const shippingFeePerDelivery = customer.address.subscriptionShippingFeeVnd;

    const startOffset =
      status === SubscriptionStatus.COMPLETED ? -45 : -prng.int(1, 20);
    const endOffset = startOffset + 28;
    const remaining =
      status === SubscriptionStatus.COMPLETED
        ? 0
        : status === SubscriptionStatus.PENDING_PAYMENT
          ? plan.totalDeliveries
          : prng.int(1, plan.totalDeliveries);

    const createdAt = seedTimestamp(startOffset, 4, 0);

    subscriptionRows.push({
      id,
      subscriptionCode: `SUB-QA-${String(i).padStart(4, "0")}`,
      customerId: customer.id,
      planId: plan.id,
      userAddressId: customer.address.id,
      receiverName: customer.address.receiverName,
      receiverPhone: customer.address.phoneNumber,
      shippingAddress: customer.address.fullAddress,
      shippingDistanceKm: customer.address.distanceKm,
      shippingFeePerDelivery,
      planName: plan.name,
      price: plan.price,
      totalDeliveries: plan.totalDeliveries,
      weightPerDeliveryKg: plan.weightPerDeliveryKg,
      basketDescription: plan.basketDescription,
      deliveryDay: prng.pick([
        DeliveryDay.TUESDAY,
        DeliveryDay.FRIDAY,
        DeliveryDay.BOTH,
      ]),
      remainingDeliveries: remaining,
      status,
      reservationExpiresAt:
        status === SubscriptionStatus.PENDING_PAYMENT
          ? seedTimestamp(0, 23, 0)
          : null,
      startDate: seedDate(startOffset),
      endDate: seedDate(endOffset),
      createdAt,
      updatedAt: createdAt,
    });

    if (status === SubscriptionStatus.ACTIVE) {
      activeSubscriptionByCustomer.set(customer.id, id);
    }

    const isPaid = status !== SubscriptionStatus.PENDING_PAYMENT;
    paymentRows.push({
      id: prng.uuid(NAMESPACE.payment, SUBSCRIPTION_PAYMENT_ID_OFFSET + i),
      subscriptionId: id,
      amount: plan.price + shippingFeePerDelivery * plan.totalDeliveries,
      paymentMethod: PaymentMethod.PAYOS,
      status: isPaid ? PaymentStatus.PAID : PaymentStatus.PENDING,
      transactionType: PaymentTransactionType.PAYMENT,
      orderCode: SUB_PAYOS_CODE_BASE + i,
      referenceCode: isPaid
        ? `PAYOS-SUB-QA-${String(i).padStart(4, "0")}`
        : null,
      paidAt: isPaid ? createdAt : null,
      createdAt,
      updatedAt: createdAt,
    });
  }

  return {
    planRows,
    subscriptionRows,
    paymentRows,
    activeSubscriptionByCustomer,
  };
}

function buildOrdersAndComplaints(params: {
  prng: SeedPrng;
  customers: readonly CustomerRecord[];
  catalogProducts: readonly ProductRecord[];
  batchStates: BatchState[];
  activeSubscriptionByCustomer: ReadonlyMap<string, string>;
  cloudName: string;
  scale: number;
}): {
  orderRows: NewOrder[];
  orderItemRows: NewOrderItem[];
  allocationRows: NewBatchAllocation[];
  paymentRows: NewPayment[];
  complaintRows: NewComplaint[];
} {
  const {
    prng,
    customers,
    catalogProducts,
    batchStates,
    activeSubscriptionByCustomer,
    cloudName,
    scale,
  } = params;

  const orderRows: NewOrder[] = [];
  const orderItemRows: NewOrderItem[] = [];
  const allocationRows: NewBatchAllocation[] = [];
  const paymentRows: NewPayment[] = [];
  const complaintRows: NewComplaint[] = [];

  const priceByProductId = new Map<string, number>(
    catalogProducts.map((p) => [p.id, p.effectivePrice]),
  );
  const batchesByProduct = new Map<string, BatchState[]>();
  for (const batch of batchStates) {
    const list = batchesByProduct.get(batch.productId) ?? [];
    list.push(batch);
    batchesByProduct.set(batch.productId, list);
  }

  const orderCount = 250 * scale;
  let orderSeq = 1;
  let itemSeq = 1;
  let allocSeq = 1;
  let paySeq = 1;
  let complaintSeq = 1;

  // Settle SOLD_OUT batches with real historical COMPLETED orders so
  // `initialQuantity - allocated - approvedWaste === 0.00` holds exactly.
  for (const batch of batchStates) {
    if (batch.status !== BatchStatus.SOLD_OUT || batch.remainingQty <= 0) {
      continue;
    }

    const customer = prng.pick(customers);
    const orderId = prng.uuid(NAMESPACE.order, orderSeq);
    const orderItemId = prng.uuid(NAMESPACE.orderItem, itemSeq++);
    const qty = batch.remainingQty;
    const unitPrice = priceByProductId.get(batch.productId) ?? 40000;
    const subtotal = Math.round(qty * unitPrice);
    const shippingFee = customer.address.retailShippingFeeVnd;
    const totalAmount = subtotal + shippingFee;
    const createdAt = new Date(batch.harvestDate.getTime() + 12 * 3600_000);
    const deliveredAt = new Date(createdAt.getTime() + 18 * 3600_000);

    batch.remainingQty = 0;

    orderRows.push({
      id: orderId,
      orderCode: `ORD-QA-SO-${String(orderSeq).padStart(5, "0")}`,
      customerId: customer.id,
      receiverName: customer.address.receiverName,
      receiverPhone: customer.address.phoneNumber,
      shippingAddress: customer.address.fullAddress,
      shippingDistanceKm: customer.address.distanceKm,
      shippingFee,
      subtotal,
      discountAmount: 0,
      loyaltyPointsUsed: 0,
      totalAmount,
      paymentMethod: PaymentMethod.PAYOS,
      paymentStatus: PaymentStatus.PAID,
      orderStatus: OrderStatus.COMPLETED,
      deliveredAt,
      createdAt,
      updatedAt: deliveredAt,
    });
    orderItemRows.push({
      id: orderItemId,
      orderId,
      productId: batch.productId,
      quantity: formatQty(qty),
      unitPrice,
    });
    allocationRows.push({
      id: prng.uuid(NAMESPACE.allocation, allocSeq++),
      orderItemId,
      batchId: batch.id,
      allocatedQuantity: formatQty(qty),
      allocatedAt: createdAt,
      releasedAt: null,
    });
    paymentRows.push({
      id: prng.uuid(NAMESPACE.payment, paySeq++),
      orderId,
      amount: totalAmount,
      paymentMethod: PaymentMethod.PAYOS,
      status: PaymentStatus.PAID,
      transactionType: PaymentTransactionType.PAYMENT,
      orderCode: ORDER_PAYOS_CODE_BASE + orderSeq,
      referenceCode: `PAY-QA-SO-${String(orderSeq).padStart(5, "0")}`,
      paidAt: createdAt,
      createdAt,
      updatedAt: createdAt,
    });
    orderSeq++;
  }

  const statusPool: readonly OrderStatus[] = [
    OrderStatus.COMPLETED,
    OrderStatus.COMPLETED,
    OrderStatus.COMPLETED,
    OrderStatus.DELIVERED,
    OrderStatus.DELIVERED,
    OrderStatus.SHIPPING,
    OrderStatus.PACKING,
    OrderStatus.CONFIRMED,
    OrderStatus.PENDING_CONFIRMATION,
    OrderStatus.PENDING_PAYMENT,
    OrderStatus.CANCELLED,
  ];
  const activeCatalog = catalogProducts.filter((p) => p.isActive);

  for (let i = 1; i <= orderCount; i++) {
    const currentOrderSeq = orderSeq++;
    const orderId = prng.uuid(NAMESPACE.order, currentOrderSeq);
    const customer = prng.pick(customers);
    const createdDaysAgo = prng.int(0, 89);
    const createdAt = seedTimestamp(
      -createdDaysAgo,
      prng.int(1, 14),
      prng.int(0, 59),
    );
    const orderStatus = prng.pick(statusPool);

    const activeSubId = activeSubscriptionByCustomer.get(customer.id) ?? null;
    const paymentMethod =
      orderStatus === OrderStatus.PENDING_PAYMENT
        ? PaymentMethod.PAYOS
        : activeSubId && prng.chance(0.15)
          ? PaymentMethod.SUBSCRIPTION
          : prng.chance(0.45)
            ? PaymentMethod.PAYOS
            : PaymentMethod.COD;

    const lineCount = prng.int(1, 3);
    const chosenProducts: ProductRecord[] = [];
    for (let l = 0; l < lineCount; l++) {
      const candidate = prng.pick(activeCatalog);
      if (!chosenProducts.some((p) => p.id === candidate.id)) {
        chosenProducts.push(candidate);
      }
    }

    let subtotal = 0;
    const pendingItems: NewOrderItem[] = [];
    const pendingAllocations: NewBatchAllocation[] = [];

    for (const prod of chosenProducts) {
      const qty = prng.int(1, 4);
      const productBatches = batchesByProduct.get(prod.id) ?? [];
      // Allocate only from sellable batches (IN_STOCK / NEAR_EXPIRY) keeping >= 5
      // units so `batches_flash_sale_state_consistent` (`availableQuantity > 0`) holds.
      const candidateBatch = productBatches.find(
        (b) =>
          (b.status === BatchStatus.IN_STOCK ||
            b.status === BatchStatus.NEAR_EXPIRY) &&
          b.remainingQty - qty >= 5,
      );

      const unitPrice =
        candidateBatch?.isFlashSale && candidateBatch.flashSaleDiscountPercent
          ? Math.round(
              prod.effectivePrice *
                (1 - candidateBatch.flashSaleDiscountPercent / 100),
            )
          : prod.effectivePrice;

      const orderItemId = prng.uuid(NAMESPACE.orderItem, itemSeq++);
      pendingItems.push({
        id: orderItemId,
        orderId,
        productId: prod.id,
        quantity: formatQty(qty),
        unitPrice,
      });
      subtotal += qty * unitPrice;

      if (candidateBatch && orderStatus !== OrderStatus.PENDING_CONFIRMATION) {
        const isCancelled = orderStatus === OrderStatus.CANCELLED;
        if (!isCancelled) {
          candidateBatch.remainingQty -= qty;
        }
        pendingAllocations.push({
          id: prng.uuid(NAMESPACE.allocation, allocSeq++),
          orderItemId,
          batchId: candidateBatch.id,
          allocatedQuantity: formatQty(qty),
          allocatedAt: createdAt,
          releasedAt: isCancelled
            ? new Date(createdAt.getTime() + 3600_000)
            : null,
        });
      }
    }

    const loyaltyPointsUsed =
      paymentMethod !== PaymentMethod.SUBSCRIPTION &&
      subtotal >= 100000 &&
      prng.chance(0.25)
        ? Math.min(subtotal, prng.pick([10000, 20000, 30000]))
        : 0;
    const discountAmount = loyaltyPointsUsed;
    const shippingFee =
      paymentMethod === PaymentMethod.SUBSCRIPTION
        ? 0
        : customer.address.retailShippingFeeVnd;
    const totalAmount = Math.max(0, subtotal - discountAmount + shippingFee);

    let paymentStatus: PaymentStatus;
    if (orderStatus === OrderStatus.COMPLETED) {
      paymentStatus = PaymentStatus.PAID;
    } else if (orderStatus === OrderStatus.CANCELLED) {
      paymentStatus =
        paymentMethod === PaymentMethod.PAYOS
          ? PaymentStatus.REFUNDED
          : PaymentStatus.CANCELLED;
    } else if (orderStatus === OrderStatus.PENDING_PAYMENT) {
      paymentStatus = PaymentStatus.PENDING;
    } else if (
      paymentMethod === PaymentMethod.PAYOS ||
      paymentMethod === PaymentMethod.SUBSCRIPTION
    ) {
      paymentStatus = PaymentStatus.PAID;
    } else {
      paymentStatus =
        orderStatus === OrderStatus.DELIVERED && prng.chance(0.5)
          ? PaymentStatus.PAID
          : PaymentStatus.PENDING;
    }

    const deliveredAt =
      orderStatus === OrderStatus.DELIVERED ||
      orderStatus === OrderStatus.COMPLETED
        ? new Date(createdAt.getTime() + 18 * 3600_000)
        : null;

    orderRows.push({
      id: orderId,
      orderCode: `ORD-QA-${String(currentOrderSeq).padStart(5, "0")}`,
      customerId: customer.id,
      subscriptionId:
        paymentMethod === PaymentMethod.SUBSCRIPTION ? activeSubId : null,
      receiverName: customer.address.receiverName,
      receiverPhone: customer.address.phoneNumber,
      shippingAddress: customer.address.fullAddress,
      shippingDistanceKm: customer.address.distanceKm,
      shippingFee,
      subtotal,
      discountAmount,
      loyaltyPointsUsed,
      totalAmount,
      paymentMethod,
      paymentStatus,
      orderStatus,
      reservationExpiresAt:
        orderStatus === OrderStatus.PENDING_PAYMENT
          ? new Date(createdAt.getTime() + 15 * 60_000)
          : null,
      deliveredAt,
      createdAt,
      updatedAt: deliveredAt ?? createdAt,
    });

    orderItemRows.push(...pendingItems);
    allocationRows.push(...pendingAllocations);

    // Subscription child orders settle against the parent subscription payment
    // (matching tier3-operational.seeder.ts) to avoid double-counting paid revenue.
    if (paymentMethod !== PaymentMethod.SUBSCRIPTION) {
      const paidAt =
        paymentStatus === PaymentStatus.PAID ||
        paymentStatus === PaymentStatus.REFUNDED
          ? (deliveredAt ?? new Date(createdAt.getTime() + 5 * 60_000))
          : null;

      paymentRows.push({
        id: prng.uuid(NAMESPACE.payment, paySeq++),
        orderId,
        amount: totalAmount,
        paymentMethod,
        status: paymentStatus,
        transactionType: PaymentTransactionType.PAYMENT,
        orderCode:
          paymentMethod === PaymentMethod.PAYOS
            ? ORDER_PAYOS_CODE_BASE + currentOrderSeq
            : null,
        referenceCode:
          paymentStatus === PaymentStatus.PAID ||
          paymentStatus === PaymentStatus.REFUNDED
            ? `PAY-QA-${String(currentOrderSeq).padStart(5, "0")}`
            : null,
        verifiedBy:
          paymentMethod === PaymentMethod.COD &&
          paymentStatus === PaymentStatus.PAID
            ? SEED_IDS.sales
            : null,
        paidAt,
        createdAt,
        updatedAt: paidAt ?? createdAt,
      });
    }

    if (
      deliveredAt &&
      pendingItems.length > 0 &&
      totalAmount > 0 &&
      prng.chance(0.22)
    ) {
      const cStatus = prng.pick([
        ComplaintStatus.PENDING,
        ComplaintStatus.TRIAGED,
        ComplaintStatus.APPROVED,
        ComplaintStatus.REJECTED,
      ]);
      const category = prng.pick([
        ComplaintCategory.DAMAGED_WILTED,
        ComplaintCategory.MISSING_ITEM,
        ComplaintCategory.WRONG_ITEM,
        ComplaintCategory.NOT_FRESH,
        ComplaintCategory.OTHER,
      ]);
      const complaintCreatedAt = new Date(deliveredAt.getTime() + 2 * 3600_000);
      const triagedAt =
        cStatus !== ComplaintStatus.PENDING
          ? new Date(complaintCreatedAt.getTime() + 3600_000)
          : null;
      const resolvedAt =
        cStatus === ComplaintStatus.APPROVED ||
        cStatus === ComplaintStatus.REJECTED
          ? new Date(complaintCreatedAt.getTime() + 4 * 3600_000)
          : null;

      let resolution: ComplaintResolution | null = null;
      let refundChannel: ComplaintRefundChannel | null = null;
      let refundAmountVnd: number | null = null;
      let replacementOrderId: string | null = null;

      if (cStatus === ComplaintStatus.APPROVED) {
        if (prng.chance(0.35)) {
          resolution = ComplaintResolution.REPLACEMENT;
          const replSeq = orderSeq++;
          const replId = prng.uuid(NAMESPACE.order, replSeq);
          replacementOrderId = replId;
          orderRows.push({
            id: replId,
            orderCode: `ORD-QA-RPL-${String(complaintSeq).padStart(4, "0")}`,
            customerId: customer.id,
            receiverName: customer.address.receiverName,
            receiverPhone: customer.address.phoneNumber,
            shippingAddress: customer.address.fullAddress,
            shippingDistanceKm: customer.address.distanceKm,
            shippingFee: 0,
            subtotal: 0,
            discountAmount: 0,
            loyaltyPointsUsed: 0,
            totalAmount: 0,
            paymentMethod: PaymentMethod.COD,
            paymentStatus: PaymentStatus.PAID,
            orderStatus: OrderStatus.CONFIRMED,
            createdAt: resolvedAt!,
            updatedAt: resolvedAt!,
          });
          orderItemRows.push({
            id: prng.uuid(NAMESPACE.orderItem, itemSeq++),
            orderId: replId,
            productId: pendingItems[0]!.productId,
            quantity: "1.00",
            unitPrice: 0,
          });
        } else {
          resolution = ComplaintResolution.REFUND;
          refundChannel = prng.pick([
            ComplaintRefundChannel.BANK_TRANSFER,
            ComplaintRefundChannel.LOYALTY_POINTS,
          ]);
          refundAmountVnd = Math.max(20000, Math.round(subtotal * 0.5));

          if (refundChannel === ComplaintRefundChannel.BANK_TRANSFER) {
            paymentRows.push({
              id: prng.uuid(NAMESPACE.payment, paySeq++),
              orderId,
              amount: refundAmountVnd,
              paymentMethod: PaymentMethod.PAYOS,
              status: PaymentStatus.REFUNDED,
              transactionType: PaymentTransactionType.REFUND,
              referenceCode: `REFUND-QA-${String(complaintSeq).padStart(4, "0")}`,
              verifiedBy: SEED_IDS.admin,
              paidAt: resolvedAt!,
              createdAt: resolvedAt!,
              updatedAt: resolvedAt!,
            });
          }
        }
      }

      const currentComplaintSeq = complaintSeq++;
      complaintRows.push({
        id: prng.uuid(NAMESPACE.complaint, currentComplaintSeq),
        orderId,
        customerId: customer.id,
        resolvedBy: resolvedAt ? SEED_IDS.admin : null,
        category,
        affectedOrderItemIds: [pendingItems[0]!.id!],
        reason: prng.pick(COMPLAINT_REASONS[category]),
        proofImageUrls: [
          `https://res.cloudinary.com/${cloudName}/image/upload/v1/complaints/qa-proof-${String(currentComplaintSeq)}.jpg`,
        ],
        status: cStatus,
        resolution,
        triagedBy: triagedAt ? SEED_IDS.sales : null,
        triagedAt,
        triageNote: triagedAt
          ? "Đã tiếp nhận và xác minh hình ảnh với kho."
          : null,
        resolvedAt,
        resolutionNote: resolvedAt
          ? cStatus === ComplaintStatus.APPROVED
            ? "Chấp thuận bồi hoàn theo chính sách chất lượng GreenRoots."
            : "Sản phẩm đạt chuẩn đóng gói khi xuất kho, từ chối khiếu nại."
          : null,
        refundChannel,
        refundAmountVnd,
        replacementOrderId,
        createdAt: complaintCreatedAt,
        updatedAt: resolvedAt ?? triagedAt ?? complaintCreatedAt,
      });
    }
  }

  return {
    orderRows,
    orderItemRows,
    allocationRows,
    paymentRows,
    complaintRows,
  };
}

/**
 * Tier 4 - rich QA, analytics, and raw-SQL practice dataset.
 *
 * @param db Drizzle database or transaction client.
 * @param options Scale multiplier, PRNG seed, and optional pre-hashed password.
 * @returns Counts of all inserted Tier 4 rows.
 */
export async function seedTier4Rich(
  db: DrizzleDB,
  options: { scale: number; seed: number; passwordHash?: string },
): Promise<Tier4RichResult> {
  const prng = createSeedPrng(options.seed);
  const cloudName = env.CLOUDINARY_CLOUD_NAME;
  const passwordHash =
    options.passwordHash ?? (await hashPassword(SEED_ACCOUNT_PASSWORD));

  const { userRows, addressRows, customers } = buildRichCustomers(
    prng,
    options.scale,
    passwordHash,
  );
  const { plotRows, seasonRows, activeSeasonIds, allSeasonIds } =
    buildPlotsAndSeasons(prng, cloudName);
  const { categoryRows, productRows, catalogProducts } =
    buildCategoriesAndProducts(prng, cloudName);

  const batchStates = buildBatchStates(
    prng,
    catalogProducts,
    activeSeasonIds,
    allSeasonIds,
    options.scale,
  );
  const wasteLogRows = buildWasteLogs(
    prng,
    batchStates,
    cloudName,
    options.scale,
  );
  const farmingLogRows = buildFarmingLogs(prng, allSeasonIds, options.scale);
  const {
    planRows,
    subscriptionRows,
    paymentRows: subPaymentRows,
    activeSubscriptionByCustomer,
  } = buildSubscriptions(prng, customers, options.scale);

  const {
    orderRows,
    orderItemRows,
    allocationRows,
    paymentRows: orderPaymentRows,
    complaintRows,
  } = buildOrdersAndComplaints({
    prng,
    customers,
    catalogProducts,
    batchStates,
    activeSubscriptionByCustomer,
    cloudName,
    scale: options.scale,
  });

  const paymentRows = [...subPaymentRows, ...orderPaymentRows];
  const batchRows: NewBatch[] = batchStates.map((b) => ({
    id: b.id,
    batchCode: b.batchCode,
    seasonId: b.seasonId,
    productId: b.productId,
    harvestDate: b.harvestDate,
    expirationDate: b.expirationDate,
    initialQuantity: formatQty(b.initialQty),
    availableQuantity: formatQty(b.remainingQty),
    status: b.status,
    isFlashSale: b.isFlashSale,
    flashSaleDiscountPercent: b.flashSaleDiscountPercent,
  }));

  await insertInChunks(userRows, (c) =>
    db.insert(users).values(c).onConflictDoNothing(),
  );
  await insertInChunks(addressRows, (c) =>
    db.insert(userAddresses).values(c).onConflictDoNothing(),
  );
  await insertInChunks(plotRows, (c) =>
    db.insert(plots).values(c).onConflictDoNothing(),
  );
  await insertInChunks(seasonRows, (c) =>
    db.insert(seasons).values(c).onConflictDoNothing(),
  );
  await insertInChunks(categoryRows, (c) =>
    db.insert(categories).values(c).onConflictDoNothing(),
  );
  await insertInChunks(productRows, (c) =>
    db.insert(products).values(c).onConflictDoNothing(),
  );
  await insertInChunks(batchRows, (c) =>
    db.insert(batches).values(c).onConflictDoNothing(),
  );
  await insertInChunks(farmingLogRows, (c) =>
    db.insert(farmingLogs).values(c).onConflictDoNothing(),
  );
  await insertInChunks(wasteLogRows, (c) =>
    db.insert(wasteLogs).values(c).onConflictDoNothing(),
  );
  await insertInChunks(planRows, (c) =>
    db.insert(subscriptionPlans).values(c).onConflictDoNothing(),
  );
  await insertInChunks(subscriptionRows, (c) =>
    db.insert(subscriptions).values(c).onConflictDoNothing(),
  );
  await insertInChunks(orderRows, (c) =>
    db.insert(orders).values(c).onConflictDoNothing(),
  );
  await insertInChunks(orderItemRows, (c) =>
    db.insert(orderItems).values(c).onConflictDoNothing(),
  );
  await insertInChunks(allocationRows, (c) =>
    db.insert(batchAllocations).values(c).onConflictDoNothing(),
  );
  await insertInChunks(paymentRows, (c) =>
    db.insert(payments).values(c).onConflictDoNothing(),
  );
  await insertInChunks(complaintRows, (c) =>
    db.insert(complaints).values(c).onConflictDoNothing(),
  );

  return {
    users: userRows.length,
    plots: plotRows.length,
    seasons: seasonRows.length,
    categories: categoryRows.length,
    products: productRows.length,
    batches: batchRows.length,
    farmingLogs: farmingLogRows.length,
    wasteLogs: wasteLogRows.length,
    subscriptionPlans: planRows.length,
    userAddresses: addressRows.length,
    orders: orderRows.length,
    orderItems: orderItemRows.length,
    batchAllocations: allocationRows.length,
    subscriptions: subscriptionRows.length,
    payments: paymentRows.length,
    complaints: complaintRows.length,
  };
}
