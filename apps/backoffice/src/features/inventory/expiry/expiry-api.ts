import { api, extractApiErrorMessage } from "@/lib/api-client";
import type {
  BatchDto,
  NearExpiryBatchDto,
  ToggleBatchFlashSaleDto,
} from "./expiry-utils";

export const EXPIRY_QUERY_KEYS = {
  all: ["inventory", "near-expiry"] as const,
  list: (params: NearExpiryQueryParams) =>
    ["inventory", "near-expiry", "list", params] as const,
};

export interface NearExpiryQueryParams {
  readonly page?: number;
  readonly limit?: number;
}

export async function fetchNearExpiryBatches(
  params: NearExpiryQueryParams,
): Promise<{
  readonly items: NearExpiryBatchDto[];
  readonly total: number;
  readonly page: number;
  readonly totalPages: number;
}> {
  const { data, error } = await api.GET("/api/v1/inventory/near-expiry", {
    params: {
      query: {
        page: params.page ?? 1,
        limit: params.limit ?? 20,
      },
    },
  });

  if (error) {
    throw new Error(
      extractApiErrorMessage(error, "Không thể tải danh sách lô hàng cận hạn."),
    );
  }

  return {
    items: data.data,
    total: data.meta.total,
    page: data.meta.page,
    totalPages: data.meta.totalPages,
  };
}

export async function toggleBatchFlashSale(
  id: string,
  payload: ToggleBatchFlashSaleDto,
): Promise<BatchDto> {
  const { data, error } = await api.PATCH("/api/v1/batches/{id}/flash-sale", {
    params: {
      path: { id },
    },
    body: payload,
  });

  if (error) {
    throw new Error(
      extractApiErrorMessage(
        error,
        "Không thể cập nhật trạng thái Flash Sale cho lô hàng.",
      ),
    );
  }

  return data.data;
}
