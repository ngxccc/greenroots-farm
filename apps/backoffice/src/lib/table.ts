import {
  createColumnHelper,
  tableFeatures,
  type RowData,
} from "@tanstack/react-table";

export const coreTableFeatures = tableFeatures({});

export function createCoreColumnHelper<TData extends RowData>() {
  return createColumnHelper<typeof coreTableFeatures, TData>();
}
