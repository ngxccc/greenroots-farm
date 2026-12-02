import { z } from "zod";

export const approveWasteLogSchema = z.preprocess(
  (value) => (value === undefined ? {} : value),
  z.object({}).strict(),
);

export type ApproveWasteLogInput = z.infer<typeof approveWasteLogSchema>;
