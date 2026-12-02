import type { PaginationMetaDto } from "../dto/api-response.dto";

export interface ApiResponse<T, M = unknown> {
  success: true;
  data: T;
  meta?: M;
}

export function apiSuccess<T, M = unknown>(
  data: T,
  meta?: M,
): ApiResponse<T, M> {
  return meta === undefined
    ? { success: true, data }
    : { success: true, data, meta };
}

export function buildPaginationMeta(
  total: number,
  page: number,
  limit: number,
): PaginationMetaDto {
  const totalPages = Math.ceil(total / limit) || 1;
  return {
    page,
    limit,
    total,
    totalPages,
    hasNextPage: page < totalPages,
    hasPrevPage: page > 1,
  };
}
