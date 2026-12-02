import { BUSINESS_RULES } from "@greenroots/shared";
import { roundQuantity } from "@/lib/format";

export function getDefaultOrderQuantity(remainingAddable: number): number {
  const normalized = roundQuantity(Math.max(0, remainingAddable));
  if (normalized <= 0) {
    return 0;
  }
  return normalized < 1 ? normalized : 1;
}

export function clampOrderQuantity(
  value: number,
  remainingAddable: number,
): number {
  const maxAllowed = roundQuantity(Math.max(0, remainingAddable));
  if (maxAllowed <= 0 || !Number.isFinite(value)) {
    return 0;
  }
  const minAllowed = Math.min(
    BUSINESS_RULES.ORDER_ITEM_MIN_QUANTITY,
    maxAllowed,
  );
  return roundQuantity(Math.min(Math.max(value, minAllowed), maxAllowed));
}

export function parseOrderQuantityInput(raw: string): number | null {
  const normalized = raw.trim().replace(",", ".");
  if (!/^\d+(?:\.\d{1,2})?$/.test(normalized)) {
    return null;
  }
  const parsed = Number(normalized);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return null;
  }
  return roundQuantity(parsed);
}

export function formatQuantityDisplay(quantity: number): string {
  return String(roundQuantity(quantity));
}

export function getCatalogDiscountPercent(
  basePriceVnd: number,
  salePriceVnd: number | null | undefined,
): number | null {
  if (
    salePriceVnd === null ||
    salePriceVnd === undefined ||
    basePriceVnd <= 0 ||
    salePriceVnd >= basePriceVnd
  ) {
    return null;
  }
  const pct = Math.round(((basePriceVnd - salePriceVnd) / basePriceVnd) * 100);
  return pct > 0 ? pct : null;
}

export function formatCertificationSummary(
  isVietGap: boolean,
  isUsda: boolean,
): string {
  if (isVietGap && isUsda) {
    return "VietGAP & USDA Organic";
  }
  if (isVietGap) {
    return "VietGAP";
  }
  if (isUsda) {
    return "USDA Organic";
  }
  return "Canh tác hữu cơ";
}
