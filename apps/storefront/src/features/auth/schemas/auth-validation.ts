import { z } from "zod";

export const VN_PHONE_REGEX = /^(0[35789])\d{8}$/;

export const RECOVERY_TOKEN_MAX_LENGTH = 64;

export const RESEND_VERIFICATION_COOLDOWN_SECONDS = 60;
export const FORGOT_PASSWORD_COOLDOWN_SECONDS =
  RESEND_VERIFICATION_COOLDOWN_SECONDS;

export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;

export interface PasswordRuleEvaluation {
  readonly minLength: boolean;
  readonly maxLength: boolean;
  readonly hasUppercase: boolean;
  readonly hasNumber: boolean;
  readonly hasSpecial: boolean;
  readonly isValid: boolean;
}

export function normalizeOptionalPhone(
  raw: string | null | undefined,
): string | undefined {
  if (!raw) {
    return undefined;
  }

  const stripped = raw.replace(/\s+/g, "").trim();
  return stripped.length > 0 ? stripped : undefined;
}

export function evaluatePasswordRules(
  password: string,
): PasswordRuleEvaluation {
  const minLength = password.length >= PASSWORD_MIN_LENGTH;
  const maxLength = password.length <= PASSWORD_MAX_LENGTH;
  const hasUppercase = /[A-Z]/.test(password);
  const hasNumber = /[0-9]/.test(password);
  const hasSpecial = /[^a-zA-Z0-9]/.test(password);

  return {
    minLength,
    maxLength,
    hasUppercase,
    hasNumber,
    hasSpecial,
    isValid: minLength && maxLength && hasUppercase && hasNumber && hasSpecial,
  };
}

export function decrementCooldownSeconds(remainingSeconds: number): number {
  if (!Number.isFinite(remainingSeconds) || remainingSeconds <= 1) {
    return 0;
  }
  return Math.floor(remainingSeconds) - 1;
}

export function formatActionCooldownLabel(
  remainingSeconds: number,
  idleLabel: string,
): string {
  return remainingSeconds > 0
    ? `Gửi lại sau ${Math.ceil(remainingSeconds)}s`
    : idleLabel;
}

export function formatResendCooldownLabel(remainingSeconds: number): string {
  return formatActionCooldownLabel(remainingSeconds, "Gửi lại email xác thực");
}

export function formatForgotPasswordCooldownLabel(
  remainingSeconds: number,
): string {
  return formatActionCooldownLabel(
    remainingSeconds,
    "Gửi lại liên kết khôi phục",
  );
}

export function extractFirstQueryValue(
  value: string | string[] | undefined,
): string | undefined {
  if (Array.isArray(value)) {
    return value[0];
  }
  return value;
}

export const VN_PHONE_ERROR_MESSAGE =
  "Số điện thoại không hợp lệ (yêu cầu 10 chữ số bắt đầu bằng 03, 05, 07, 08 hoặc 09).";

export const PROFILE_FULL_NAME_MAX_LENGTH = 100;

export function normalizeProfileFullName(raw: string): string {
  return raw.replace(/\s+/g, " ").trim();
}

const fullNameFieldSchema = z
  .string()
  .transform(normalizeProfileFullName)
  .refine((value) => value.length >= 1, {
    message: "Vui lòng nhập họ và tên.",
  })
  .refine((value) => value.length <= PROFILE_FULL_NAME_MAX_LENGTH, {
    message: `Họ và tên không được vượt quá ${PROFILE_FULL_NAME_MAX_LENGTH} ký tự.`,
  });

const emailFieldSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email({ message: "Địa chỉ email không đúng định dạng." }));

const recoveryTokenFieldSchema = z
  .string()
  .trim()
  .min(1, { message: "Liên kết xác thực không hợp lệ hoặc bị thiếu." })
  .max(RECOVERY_TOKEN_MAX_LENGTH, {
    message: "Mã xác thực không hợp lệ hoặc đã hết hạn.",
  });

const owaspPasswordSchema = z
  .string()
  .min(PASSWORD_MIN_LENGTH, {
    message: `Mật khẩu phải có ít nhất ${PASSWORD_MIN_LENGTH} ký tự.`,
  })
  .max(PASSWORD_MAX_LENGTH, {
    message: `Mật khẩu không được vượt quá ${PASSWORD_MAX_LENGTH} ký tự.`,
  })
  .regex(/[A-Z]/, {
    message: "Mật khẩu phải có ít nhất 1 chữ cái viết hoa.",
  })
  .regex(/[0-9]/, {
    message: "Mật khẩu phải có ít nhất 1 chữ số.",
  })
  .regex(/[^a-zA-Z0-9]/, {
    message: "Mật khẩu phải có ít nhất 1 ký tự đặc biệt.",
  });

const confirmPasswordFieldSchema = z.string().min(PASSWORD_MIN_LENGTH, {
  message: `Mật khẩu xác nhận phải có ít nhất ${PASSWORD_MIN_LENGTH} ký tự.`,
});

export function parseRecoveryTokenParam(
  raw: string | string[] | undefined,
): string | null {
  const candidate = extractFirstQueryValue(raw);
  if (!candidate) {
    return null;
  }

  const parsed = recoveryTokenFieldSchema.safeParse(candidate);
  return parsed.success ? parsed.data : null;
}

export function parsePrefillEmailParam(
  raw: string | string[] | undefined,
): string {
  const candidate = extractFirstQueryValue(raw);
  if (!candidate) {
    return "";
  }

  const parsed = emailFieldSchema.safeParse(candidate);
  return parsed.success ? parsed.data : "";
}

export const loginFormSchema = z
  .object({
    email: emailFieldSchema,
    password: z
      .string()
      .min(1, { message: "Vui lòng nhập mật khẩu." })
      .max(PASSWORD_MAX_LENGTH, {
        message: `Mật khẩu không được vượt quá ${PASSWORD_MAX_LENGTH} ký tự.`,
      }),
  })
  .strict();

export type LoginFormInput = z.infer<typeof loginFormSchema>;

export const registerFormSchema = z
  .object({
    fullName: fullNameFieldSchema,
    phone: z
      .string()
      .optional()
      .transform((value) => normalizeOptionalPhone(value))
      .refine(
        (value) => value === undefined || VN_PHONE_REGEX.test(value),
        VN_PHONE_ERROR_MESSAGE,
      ),
    email: emailFieldSchema,
    password: owaspPasswordSchema,
    confirmPassword: confirmPasswordFieldSchema,
    agreeTerms: z.literal(true, {
      message: "Vui lòng đồng ý với Điều khoản sử dụng và Chính sách bảo mật.",
    }),
  })
  .strict()
  .refine((data) => data.password === data.confirmPassword, {
    message: "Mật khẩu xác nhận không khớp.",
    path: ["confirmPassword"],
  });

export interface RegisterFormValues {
  readonly fullName: string;
  readonly phone?: string;
  readonly email: string;
  readonly password: string;
  readonly confirmPassword: string;
  readonly agreeTerms: boolean;
}

export const resendVerificationFormSchema = z
  .object({
    email: emailFieldSchema,
  })
  .strict();

export const verifyEmailSchema = z
  .object({
    token: recoveryTokenFieldSchema,
  })
  .strict();

export type VerifyEmailInput = z.infer<typeof verifyEmailSchema>;

export const forgotPasswordFormSchema = z
  .object({
    email: emailFieldSchema,
  })
  .strict();

export type ForgotPasswordFormInput = z.infer<typeof forgotPasswordFormSchema>;

export const resetPasswordFormSchema = z
  .object({
    token: recoveryTokenFieldSchema,
    password: owaspPasswordSchema,
    confirmPassword: confirmPasswordFieldSchema,
  })
  .strict()
  .refine((data) => data.password === data.confirmPassword, {
    message: "Mật khẩu xác nhận không khớp.",
    path: ["confirmPassword"],
  });

export type ResetPasswordFormInput = z.infer<typeof resetPasswordFormSchema>;

export function normalizeProfilePhoneInput(
  raw: string | null | undefined,
): string | null {
  return normalizeOptionalPhone(raw) ?? null;
}

export const profileFormSchema = z
  .object({
    fullName: fullNameFieldSchema,
    phone: z
      .string()
      .nullable()
      .optional()
      .transform((value) => normalizeProfilePhoneInput(value))
      .refine((value) => value === null || VN_PHONE_REGEX.test(value), {
        message: VN_PHONE_ERROR_MESSAGE,
      }),
  })
  .strict();

export const updateProfilePatchSchema = z
  .object({
    fullName: fullNameFieldSchema.optional(),
    phone: z
      .union([
        z.null(),
        z.string().trim().regex(VN_PHONE_REGEX, {
          message: VN_PHONE_ERROR_MESSAGE,
        }),
      ])
      .optional(),
  })
  .strict()
  .refine((data) => data.fullName !== undefined || data.phone !== undefined, {
    message: "Vui lòng thay đổi ít nhất một thông tin trước khi lưu.",
  });

export type UpdateProfilePatch = z.infer<typeof updateProfilePatchSchema>;

export type ProfileDiffResult =
  | { readonly ok: true; readonly patch: UpdateProfilePatch | null }
  | { readonly ok: false; readonly message: string };

export function buildUpdateProfileDiff(
  baseline: { readonly fullName: string; readonly phone: string | null },
  next: { readonly fullName: string; readonly phone?: string | null },
): ProfileDiffResult {
  const parsed = profileFormSchema.safeParse(next);
  if (!parsed.success) {
    return {
      ok: false,
      message:
        parsed.error.issues.at(0)?.message ??
        "Vui lòng kiểm tra lại thông tin hồ sơ.",
    };
  }

  const normalizedBaselineName = normalizeProfileFullName(baseline.fullName);
  const normalizedBaselinePhone = normalizeProfilePhoneInput(baseline.phone);

  const patch: { fullName?: string; phone?: string | null } = {};
  if (parsed.data.fullName !== normalizedBaselineName) {
    patch.fullName = parsed.data.fullName;
  }
  if (parsed.data.phone !== normalizedBaselinePhone) {
    patch.phone = parsed.data.phone;
  }

  if (patch.fullName === undefined && patch.phone === undefined) {
    return { ok: true, patch: null };
  }

  return { ok: true, patch };
}
