import type { components } from "@/types/api-schema";

export type CategoryDto = components["schemas"]["CategoryDto"];
export type ProductDto = components["schemas"]["ProductDto"];
export type CreateCategoryDto = components["schemas"]["CreateCategoryDto"];
export type UpdateCategoryDto = components["schemas"]["UpdateCategoryDto"];
export type CreateProductDto = components["schemas"]["CreateProductDto"];
export type UpdateProductDto = components["schemas"]["UpdateProductDto"];

export const MAX_PRODUCT_IMAGES = 5;

export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export interface CategoryTreeNode {
  readonly category: CategoryDto;
  readonly children: readonly CategoryDto[];
}

export interface CategoryDeleteLockState {
  readonly locked: boolean;
  readonly childCount: number;
  readonly productCount: number;
  readonly reason: string | null;
}

export function formatVnd(amount: number): string {
  return `${Math.round(amount).toLocaleString("vi-VN")}đ`;
}

export function slugifyVietnamese(input: string): string {
  return input
    .normalize("NFD")
    .replaceAll(/[\u0300-\u036f]/g, "")
    .replaceAll("đ", "d")
    .replaceAll("Đ", "d")
    .toLowerCase()
    .trim()
    .replaceAll(/[^a-z0-9]+/g, "-")
    .replaceAll(/^-+|-+$/g, "");
}

export function validateProductPrices(
  basePriceVnd: number,
  salePriceVnd: number | null,
): string | null {
  if (!Number.isInteger(basePriceVnd) || basePriceVnd <= 0) {
    return "Giá gốc phải là số nguyên dương (VNĐ).";
  }

  if (salePriceVnd === null) {
    return null;
  }

  if (!Number.isInteger(salePriceVnd) || salePriceVnd <= 0) {
    return "Giá khuyến mãi phải là số nguyên dương (VNĐ).";
  }

  if (salePriceVnd >= basePriceVnd) {
    return "Giá khuyến mãi phải nhỏ hơn giá gốc.";
  }

  return null;
}

export function validateProductImages(
  imageUrls: readonly string[],
): string | null {
  if (imageUrls.length > MAX_PRODUCT_IMAGES) {
    return `Mỗi sản phẩm chỉ được tải lên tối đa ${MAX_PRODUCT_IMAGES} hình ảnh.`;
  }
  return null;
}

export function buildCategoryTree(
  categories: readonly CategoryDto[],
): CategoryTreeNode[] {
  const bySortAndName = (a: CategoryDto, b: CategoryDto) =>
    a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, "vi");

  const roots = categories.filter((cat) => !cat.parentId).sort(bySortAndName);
  const childrenByParent = new Map<string, CategoryDto[]>();

  for (const cat of categories) {
    if (!cat.parentId) continue;
    const list = childrenByParent.get(cat.parentId) ?? [];
    list.push(cat);
    childrenByParent.set(cat.parentId, list);
  }

  return roots.map((root) => ({
    category: root,
    children: (childrenByParent.get(root.id) ?? []).sort(bySortAndName),
  }));
}

export function countProductsByCategory(
  products: readonly ProductDto[],
): ReadonlyMap<string, number> {
  const counts = new Map<string, number>();
  for (const product of products) {
    counts.set(product.categoryId, (counts.get(product.categoryId) ?? 0) + 1);
  }
  return counts;
}

export function getCategoryDeleteLockState(
  categoryId: string,
  categories: readonly CategoryDto[],
  productCountByCategory: ReadonlyMap<string, number>,
): CategoryDeleteLockState {
  const childCount = categories.filter((c) => c.parentId === categoryId).length;
  const productCount = productCountByCategory.get(categoryId) ?? 0;

  if (childCount > 0 && productCount > 0) {
    return {
      locked: true,
      childCount,
      productCount,
      reason: `Không thể xóa: còn ${childCount} danh mục con và ${productCount} sản phẩm.`,
    };
  }

  if (childCount > 0) {
    return {
      locked: true,
      childCount,
      productCount,
      reason: `Không thể xóa: còn ${childCount} danh mục con trực thuộc.`,
    };
  }

  if (productCount > 0) {
    return {
      locked: true,
      childCount,
      productCount,
      reason: `Không thể xóa: còn ${productCount} sản phẩm thuộc danh mục này.`,
    };
  }

  return {
    locked: false,
    childCount: 0,
    productCount: 0,
    reason: null,
  };
}

export function formatProductCategoryPath(
  product: ProductDto,
  categoriesById: ReadonlyMap<string, CategoryDto>,
): string {
  const parentId = product.category.parentId;
  if (!parentId) {
    return product.category.name;
  }
  const parent = categoriesById.get(parentId);
  return parent
    ? `${parent.name} > ${product.category.name}`
    : product.category.name;
}
