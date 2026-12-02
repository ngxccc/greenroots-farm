import { createZodDto } from "nestjs-zod";
import { z } from "zod";
import type { PayosWebhookPayload } from "../payments.interface";

export const payosWebhookRequestSchema = z
  .object({
    code: z.string(),
    desc: z.string(),
    success: z.boolean().optional(),
    data: z.record(z.string(), z.unknown()),
    signature: z.string().optional().default(""),
  })
  .strict() satisfies z.ZodType<PayosWebhookPayload>;

export const payosWebhookResponseSchema = z.object({
  received: z.boolean(),
});

export type PayosWebhookRequestInput = z.infer<
  typeof payosWebhookRequestSchema
>;

export type PayosWebhookResponse = z.infer<typeof payosWebhookResponseSchema>;

export class PayosWebhookRequestDto extends createZodDto(
  payosWebhookRequestSchema,
) {
  public static readonly zodSchema = payosWebhookRequestSchema;
}

export class PayosWebhookResponseDto extends createZodDto(
  payosWebhookResponseSchema,
) {
  public static readonly zodSchema = payosWebhookResponseSchema;
}
