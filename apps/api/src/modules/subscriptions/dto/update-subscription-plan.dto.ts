import { createZodDto } from "nestjs-zod";
import { z } from "zod";
import { MESSAGES } from "@/common/constants/messages.constant";
import { createSubscriptionPlanSchema } from "./create-subscription-plan.dto";

export const updateSubscriptionPlanSchema = createSubscriptionPlanSchema
  .partial()
  .strict()
  .refine(
    (data) =>
      Object.values(data as Record<string, unknown>).some(
        (value) => value !== undefined,
      ),
    {
      message: MESSAGES.VALIDATION.AT_LEAST_ONE_SUBSCRIPTION_PLAN_FIELD,
    },
  );

export type UpdateSubscriptionPlanInput = z.infer<
  typeof updateSubscriptionPlanSchema
>;

export class UpdateSubscriptionPlanDto extends createZodDto(
  updateSubscriptionPlanSchema,
) {
  public static readonly zodSchema = updateSubscriptionPlanSchema;
}
