import { zDecimalQuantity } from "@/common/schemas/zod-primitives";
import { BATCH_MAX_QUANTITY, BATCH_MIN_QUANTITY } from "../inventory.constant";

export function zInventoryQuantity() {
  return zDecimalQuantity({ min: BATCH_MIN_QUANTITY, max: BATCH_MAX_QUANTITY });
}
