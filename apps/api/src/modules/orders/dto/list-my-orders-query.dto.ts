import { createZodDto } from "nestjs-zod";
import { z } from "zod";
import { OrderStatus } from "@greenroots/shared";
import { zNumericString } from "@/common/schemas/zod-primitives";
import { ORDER_SORT_OPTIONS } from "../orders.constant";

export const listMyOrdersQuerySchema = z
  .object({
    status: z.enum(OrderStatus).optional(),
    statuses: z
      .union([
        z
          .string()
          .trim()
          .min(1)
          .transform((value) =>
            Array.from(
              new Set(
                value
                  .split(",")
                  .map((item) => item.trim())
                  .filter(Boolean),
              ),
            ),
          ),
        z.array(z.enum(OrderStatus)),
      ])
      .pipe(
        z
          .array(z.enum(OrderStatus))
          .min(1)
          .max(Object.values(OrderStatus).length),
      )
      .optional(),
    page: zNumericString({ integer: true, min: 1 }).default(1),
    limit: zNumericString({ integer: true, min: 1, max: 100 }).default(20),
    sort: z.enum(ORDER_SORT_OPTIONS).default("createdAt:desc"),
  })
  .strict()
  .refine(
    (data) => !(data.status !== undefined && data.statuses !== undefined),
    {
      message: "Cannot specify both status and statuses query parameters.",
      path: ["statuses"],
    },
  );

export type ListMyOrdersQuery = z.infer<typeof listMyOrdersQuerySchema>;

export class ListMyOrdersQueryDto extends createZodDto(
  listMyOrdersQuerySchema,
) {
  public static readonly zodSchema = listMyOrdersQuerySchema;
}
