import type { components } from "@/types/api-schema";
import type {
  CatalogApiQuery,
  CatalogCategoryNode,
} from "@/features/catalog/utils/catalog-query";

export type CategoryShelfKey = "rescue" | "leaf" | "fruit" | "spice";

export type CategoryDto = components["schemas"]["CategoryDto"];

export type ProductDto = components["schemas"]["ProductDto"];

export interface StorefrontProduct {
  readonly id: string;
  readonly slug: string;
  readonly name: string;
  readonly unit: string;
  readonly unitLabel: string;
  readonly basePriceVnd: number;
  readonly salePriceVnd?: number;
  readonly availableQuantity: number;
  readonly badgeText?: string;
  readonly imageUrl?: string;
  readonly hoursRemaining?: number;
  readonly isRescueDeal: boolean;
  readonly rescueBatchProgressPct?: number;
  readonly isSubscriptionEligible: boolean;
}

export interface HomeCategoryShelf {
  readonly id: string;
  readonly name: string;
  readonly slug: string;
  readonly products: readonly StorefrontProduct[];
}

export interface HomeCatalogOptions {
  readonly maxShelves?: number;
  readonly perShelfLimit?: number;
}

export interface HomeCatalogDeps {
  readonly fetchCategories: (query: {
    rootOnly: true;
    limit: number;
    sort: "sortOrder:asc";
  }) => Promise<{ data?: { data: readonly CategoryDto[] }; error?: unknown }>;
  readonly fetchProductsByCategory: (query: {
    categoryId: string;
    limit: number;
    sort: "createdAt:desc";
  }) => Promise<{ data?: { data: readonly ProductDto[] }; error?: unknown }>;
}

export interface ProductDetailDeps {
  readonly fetchProductBySlug: (slug: string) => Promise<{
    data?: { data: ProductDto };
    error?: unknown;
    response?: { readonly status: number };
  }>;
}

export type ProductDetailResult =
  | {
      readonly status: "ok";
      readonly product: StorefrontProduct;
      readonly dto: ProductDto;
    }
  | { readonly status: "not_found" }
  | { readonly status: "error" };

export interface CatalogPaginationMeta {
  readonly page: number;
  readonly limit: number;
  readonly total: number;
  readonly totalPages: number;
}

export interface CatalogListingDeps {
  readonly fetchCategories: (query: {
    limit: number;
    sort: "sortOrder:asc";
  }) => Promise<{ data?: { data: readonly CategoryDto[] }; error?: unknown }>;
  readonly fetchProducts: (query: CatalogApiQuery) => Promise<{
    data?: {
      data: readonly ProductDto[];
      meta?: Partial<CatalogPaginationMeta>;
    };
    error?: unknown;
  }>;
}

export interface CatalogListingResult {
  readonly products: readonly StorefrontProduct[];
  readonly categories: readonly CatalogCategoryNode[];
  readonly meta: CatalogPaginationMeta;
  readonly errorMessage?: string;
}
