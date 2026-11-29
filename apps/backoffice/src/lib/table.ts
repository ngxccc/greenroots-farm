import {
  createColumnHelper,
  tableFeatures,
  type RowData,
} from "@tanstack/react-table";

/**
 * Shared empty feature set for read-only / core-row-model backoffice tables
 * using TanStack Table v9.
 */
export const coreTableFeatures = tableFeatures({});

/**
 * Creates a TanStack Table v9 column helper bound to `coreTableFeatures`.
 */
export function createCoreColumnHelper<TData extends RowData>() {
  return createColumnHelper<typeof coreTableFeatures, TData>();
}
