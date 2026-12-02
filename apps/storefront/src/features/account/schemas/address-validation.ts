import { z } from "zod";
import {
  VN_PHONE_ERROR_MESSAGE,
  VN_PHONE_REGEX,
  normalizeProfileFullName,
} from "@/features/auth/schemas/auth-validation";
import type {
  CreateCustomerAddressInput,
  UpdateCustomerAddressInput,
} from "@/features/account/types/address.types";

export const ADDRESS_RECEIVER_NAME_MAX_LENGTH = 100;

export const ADDRESS_STREET_MAX_LENGTH = 500;

export function normalizeAddressText(raw: string): string {
  return normalizeProfileFullName(raw);
}

export function normalizeRequiredPhone(raw: string): string {
  return raw.replace(/\s+/g, "").trim();
}

const receiverNameFieldSchema = z
  .string()
  .transform(normalizeAddressText)
  .refine((value) => value.length >= 1, {
    message: "Vui lòng nhập tên người nhận.",
  })
  .refine((value) => value.length <= ADDRESS_RECEIVER_NAME_MAX_LENGTH, {
    message: `Tên người nhận không được vượt quá ${ADDRESS_RECEIVER_NAME_MAX_LENGTH} ký tự.`,
  });

const requiredPhoneFieldSchema = z
  .string()
  .transform(normalizeRequiredPhone)
  .refine((value) => VN_PHONE_REGEX.test(value), {
    message: VN_PHONE_ERROR_MESSAGE,
  });

const streetAddressFieldSchema = z
  .string()
  .transform(normalizeAddressText)
  .refine((value) => value.length >= 1, {
    message: "Vui lòng nhập số nhà, tên đường hoặc ghi chú giao hàng.",
  })
  .refine((value) => value.length <= ADDRESS_STREET_MAX_LENGTH, {
    message: `Địa chỉ chi tiết không được vượt quá ${ADDRESS_STREET_MAX_LENGTH} ký tự.`,
  });

const placeIdFieldSchema = z
  .string()
  .trim()
  .min(1, { message: "Vui lòng chọn địa chỉ từ danh sách gợi ý." })
  .max(255, { message: "Mã địa điểm không hợp lệ." });

export const createAddressFormSchema = z
  .object({
    receiverName: receiverNameFieldSchema,
    phoneNumber: requiredPhoneFieldSchema,
    placeId: placeIdFieldSchema,
    streetAddress: streetAddressFieldSchema,
    isDefault: z.boolean().optional(),
  })
  .strict();

export const updateAddressFormSchema = z
  .object({
    receiverName: receiverNameFieldSchema,
    phoneNumber: requiredPhoneFieldSchema,
    placeId: placeIdFieldSchema,
    streetAddress: streetAddressFieldSchema,
  })
  .strict();

export const updateAddressPatchSchema = z
  .object({
    receiverName: receiverNameFieldSchema.optional(),
    phoneNumber: requiredPhoneFieldSchema.optional(),
    placeId: placeIdFieldSchema.optional(),
    streetAddress: streetAddressFieldSchema.optional(),
  })
  .strict()
  .refine(
    (data) =>
      data.receiverName !== undefined ||
      data.phoneNumber !== undefined ||
      data.placeId !== undefined ||
      data.streetAddress !== undefined,
    {
      message: "Vui lòng thay đổi ít nhất một thông tin địa chỉ trước khi lưu.",
    },
  );

export const ADDRESS_UUID_V7_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export const addressIdSchema = z.string().regex(ADDRESS_UUID_V7_REGEX, {
  message: "Mã địa chỉ không hợp lệ.",
});

export type CreateAddressFormInput = CreateCustomerAddressInput;

export interface EditableAddressValues {
  readonly receiverName: string;
  readonly phoneNumber: string;
  readonly placeId: string;
  readonly streetAddress: string;
}

export type AddressDiffResult =
  | { readonly ok: true; readonly patch: UpdateCustomerAddressInput | null }
  | { readonly ok: false; readonly message: string };

export function buildUpdateAddressDiff(
  baseline: EditableAddressValues,
  next: EditableAddressValues,
): AddressDiffResult {
  const parsed = updateAddressFormSchema.safeParse(next);
  if (!parsed.success) {
    return {
      ok: false,
      message:
        parsed.error.issues.at(0)?.message ??
        "Vui lòng kiểm tra lại thông tin địa chỉ.",
    };
  }

  const normalizedBaseline = {
    receiverName: normalizeAddressText(baseline.receiverName),
    phoneNumber: normalizeRequiredPhone(baseline.phoneNumber),
    placeId: baseline.placeId.trim(),
    streetAddress: normalizeAddressText(baseline.streetAddress),
  };

  const patch: {
    receiverName?: string;
    phoneNumber?: string;
    placeId?: string;
    streetAddress?: string;
  } = {};

  if (parsed.data.receiverName !== normalizedBaseline.receiverName) {
    patch.receiverName = parsed.data.receiverName;
  }
  if (parsed.data.phoneNumber !== normalizedBaseline.phoneNumber) {
    patch.phoneNumber = parsed.data.phoneNumber;
  }
  if (parsed.data.placeId !== normalizedBaseline.placeId) {
    patch.placeId = parsed.data.placeId;
  }
  if (parsed.data.streetAddress !== normalizedBaseline.streetAddress) {
    patch.streetAddress = parsed.data.streetAddress;
  }

  if (Object.keys(patch).length === 0) {
    return { ok: true, patch: null };
  }

  return { ok: true, patch };
}
