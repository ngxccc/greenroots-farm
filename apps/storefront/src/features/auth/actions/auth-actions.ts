"use server";

import {
  API_ERROR_CODES,
  type ApiErrorCode,
  UserRole,
} from "@greenroots/shared";
import type { z } from "zod";
import { api } from "@/lib/api-client";
import type { components } from "@/types/api-schema";
import type { StorefrontSessionUser } from "@/features/auth/types/auth.types";
import {
  buildActionFailure,
  buildNetworkFailure,
  buildServiceUnavailableFailure,
  buildValidationFailure,
  isTransientRefreshFailure,
} from "@/features/auth/utils/bff-error";
import {
  type ForgotPasswordFormInput,
  type LoginFormInput,
  type RegisterFormValues,
  type ResetPasswordFormInput,
  type VerifyEmailInput,
  forgotPasswordFormSchema,
  loginFormSchema,
  registerFormSchema,
  resendVerificationFormSchema,
  resetPasswordFormSchema,
  updateProfilePatchSchema,
  type UpdateProfilePatch,
  verifyEmailSchema,
} from "@/features/auth/schemas/auth-validation";
import type { SessionTokenPair } from "@/features/auth/services/cookies";
import { readServerActionClientHeaders } from "@/features/auth/services/client-headers";
import {
  clearServerSessionCookies,
  runWithServerActionRefresh,
  setServerSessionCookies,
} from "@/features/auth/services/session.server";

type ForgotPasswordDto = components["schemas"]["ForgotPasswordDto"];
type LoginDto = components["schemas"]["LoginDto"];
type LoginResponseDto = components["schemas"]["LoginResponseDto"];
type RegisterDto = components["schemas"]["RegisterDto"];
type ResendVerificationDto = components["schemas"]["ResendVerificationDto"];
type ResetPasswordDto = components["schemas"]["ResetPasswordDto"];
type UpdateProfileDto = components["schemas"]["UpdateProfileDto"];
type VerifyEmailDto = components["schemas"]["VerifyEmailDto"];

export type LoginActionResult =
  | { readonly ok: true; readonly user: StorefrontSessionUser | null }
  | {
      readonly ok: false;
      readonly code: string;
      readonly message: string;
      readonly unverifiedEmail?: string;
    };

export type RegisterActionResult =
  | { readonly ok: true; readonly email: string }
  | { readonly ok: false; readonly code: string; readonly message: string };

export type AuthFeedbackActionResult =
  | { readonly ok: true; readonly message: string }
  | { readonly ok: false; readonly code: string; readonly message: string };

export type ResendVerificationActionResult = AuthFeedbackActionResult;

export type VerifyEmailActionResult = AuthFeedbackActionResult;

export type ForgotPasswordActionResult = AuthFeedbackActionResult;

export type ResetPasswordActionResult = AuthFeedbackActionResult;

export type UpdateProfileActionResult =
  | { readonly ok: true; readonly user: StorefrontSessionUser }
  | { readonly ok: false; readonly code: string; readonly message: string };

export type LogoutAllActionResult =
  | { readonly ok: true; readonly message: string }
  | {
      readonly ok: false;
      readonly code: string;
      readonly message: string;
      readonly sessionInvalidated: boolean;
    };

export interface UpdateProfileActionDeps {
  readonly patchMe?: (
    body: UpdateProfileDto,
    headers?: Record<string, string>,
  ) => Promise<{
    response: Response;
    data?: { data: StorefrontSessionUser };
    error?: unknown;
  }>;
  readonly readClientHeaders?: () => Promise<Record<string, string>>;
  readonly runWithRefresh?: typeof runWithServerActionRefresh;
  readonly clearCookies?: () => Promise<void>;
}

export interface LogoutAllActionDeps {
  readonly postLogoutAll?: (headers?: Record<string, string>) => Promise<{
    response: Response;
    data?: unknown;
    error?: unknown;
  }>;
  readonly readClientHeaders?: () => Promise<Record<string, string>>;
  readonly runWithRefresh?: typeof runWithServerActionRefresh;
  readonly clearCookies?: () => Promise<void>;
}

export interface LoginActionDeps {
  readonly postLogin?: (
    body: LoginDto,
    headers?: Record<string, string>,
  ) => Promise<{
    data?: { data: LoginResponseDto };
    error?: unknown;
  }>;
  readonly saveCookies?: (tokens: SessionTokenPair) => Promise<void>;
  readonly clearCookies?: () => Promise<void>;
  readonly fetchMe?: (
    accessToken: string,
    headers?: Record<string, string>,
  ) => Promise<{
    data?: { data: StorefrontSessionUser };
    error?: unknown;
  }>;
  readonly readClientHeaders?: () => Promise<Record<string, string>>;
}

export interface RegisterActionDeps {
  readonly postRegister?: (
    body: RegisterDto,
    headers?: Record<string, string>,
  ) => Promise<{
    data?: unknown;
    error?: unknown;
  }>;
  readonly readClientHeaders?: () => Promise<Record<string, string>>;
}

export interface ResendVerificationActionDeps {
  readonly postResend?: (
    body: ResendVerificationDto,
    headers?: Record<string, string>,
  ) => Promise<{
    data?: unknown;
    error?: unknown;
  }>;
  readonly readClientHeaders?: () => Promise<Record<string, string>>;
}

export interface VerifyEmailActionDeps {
  readonly postVerify?: (
    body: VerifyEmailDto,
    headers?: Record<string, string>,
  ) => Promise<{
    data?: unknown;
    error?: unknown;
  }>;
  readonly readClientHeaders?: () => Promise<Record<string, string>>;
}

export interface ForgotPasswordActionDeps {
  readonly postForgotPassword?: (
    body: ForgotPasswordDto,
    headers?: Record<string, string>,
  ) => Promise<{
    data?: unknown;
    error?: unknown;
  }>;
  readonly readClientHeaders?: () => Promise<Record<string, string>>;
}

export interface ResetPasswordActionDeps {
  readonly postResetPassword?: (
    body: ResetPasswordDto,
    headers?: Record<string, string>,
  ) => Promise<{
    data?: unknown;
    error?: unknown;
  }>;
  readonly readClientHeaders?: () => Promise<Record<string, string>>;
  readonly clearCookies?: () => Promise<void>;
}

export async function executeLoginAction(
  input: LoginFormInput,
  deps?: LoginActionDeps,
): Promise<LoginActionResult> {
  const parsed = loginFormSchema.safeParse(input);
  if (!parsed.success) {
    return buildValidationFailure(
      parsed.error,
      API_ERROR_CODES.VALIDATION_FAILED,
      "/login",
    );
  }

  const clientHeaders = await (
    deps?.readClientHeaders ?? readServerActionClientHeaders
  )();
  const postLogin =
    deps?.postLogin ??
    ((body: LoginDto, headers?: Record<string, string>) =>
      api.POST("/api/v1/auth/customer/login", { body, headers }));

  let response: { data?: { data: LoginResponseDto }; error?: unknown };
  try {
    response = await postLogin(parsed.data, clientHeaders);
  } catch {
    return buildNetworkFailure();
  }

  if (response.error || !response.data?.data) {
    const fallbackCode = response.error
      ? API_ERROR_CODES.AUTH_INVALID_CREDENTIALS
      : API_ERROR_CODES.INTERNAL_SERVER_ERROR;
    const failure = buildActionFailure(response.error, fallbackCode, "/login");

    if (failure.code === API_ERROR_CODES.AUTH_EMAIL_NOT_VERIFIED) {
      return {
        ...failure,
        unverifiedEmail: parsed.data.email,
      };
    }

    return failure;
  }

  const { accessToken, refreshToken, user } = response.data.data;
  if (user.role !== UserRole.CUSTOMER) {
    return buildActionFailure(
      { code: API_ERROR_CODES.AUTH_SURFACE_FORBIDDEN },
      API_ERROR_CODES.AUTH_SURFACE_FORBIDDEN,
      "/login",
    );
  }

  const saveCookies = deps?.saveCookies ?? setServerSessionCookies;
  await saveCookies({ accessToken, refreshToken });

  const fetchMe =
    deps?.fetchMe ??
    ((token: string, headers?: Record<string, string>) =>
      api.GET("/api/v1/users/me", {
        headers: { ...headers, Authorization: `Bearer ${token}` },
      }));

  // Pass the freshly issued bearer token explicitly because cookies() in the same action invocation may lag.
  try {
    const profileResult = await fetchMe(accessToken, clientHeaders);
    if (!profileResult.error && profileResult.data?.data) {
      if (profileResult.data.data.role !== UserRole.CUSTOMER) {
        const clearCookies = deps?.clearCookies ?? clearServerSessionCookies;
        await clearCookies();
        return buildActionFailure(
          { code: API_ERROR_CODES.AUTH_SURFACE_FORBIDDEN },
          API_ERROR_CODES.AUTH_SURFACE_FORBIDDEN,
          "/login",
        );
      }
      return { ok: true, user: profileResult.data.data };
    }
  } catch {
    // Preserve persisted session cookies and let router.refresh() hydrate HeaderAuthSlot.
  }

  return { ok: true, user: null };
}

export async function executeRegisterAction(
  input: RegisterFormValues,
  deps?: RegisterActionDeps,
): Promise<RegisterActionResult> {
  const parsed = registerFormSchema.safeParse(input);
  if (!parsed.success) {
    return buildValidationFailure(
      parsed.error,
      API_ERROR_CODES.VALIDATION_FAILED,
      "/register",
    );
  }

  const { fullName, phone, email, password, confirmPassword, agreeTerms } =
    parsed.data;

  const payload: RegisterDto = {
    fullName,
    email,
    password,
    confirmPassword,
    agreeTerms,
    ...(phone ? { phone } : {}),
  };

  const clientHeaders = await (
    deps?.readClientHeaders ?? readServerActionClientHeaders
  )();
  const postRegister =
    deps?.postRegister ??
    ((body: RegisterDto, headers?: Record<string, string>) =>
      api.POST("/api/v1/auth/register", { body, headers }));

  try {
    const response = await postRegister(payload, clientHeaders);
    if (response.error) {
      return buildActionFailure(
        response.error,
        API_ERROR_CODES.BAD_REQUEST,
        "/register",
      );
    }
    return { ok: true, email };
  } catch {
    return buildNetworkFailure();
  }
}

async function executeValidatedVoidAuthPost<TPayload>(params: {
  readonly input: unknown;
  readonly schema: z.ZodType<TPayload>;
  readonly validationCode: ApiErrorCode;
  readonly fallbackErrorCode: ApiErrorCode;
  readonly instance: string;
  readonly successMessage: string;
  readonly readClientHeaders?: () => Promise<Record<string, string>>;
  readonly post: (
    body: TPayload,
    headers?: Record<string, string>,
  ) => Promise<{
    data?: unknown;
    error?: unknown;
  }>;
  readonly onSuccess?: () => Promise<void>;
}): Promise<AuthFeedbackActionResult> {
  const parsed = params.schema.safeParse(params.input);
  if (!parsed.success) {
    return buildValidationFailure(
      parsed.error,
      params.validationCode,
      params.instance,
    );
  }

  const clientHeaders = await (
    params.readClientHeaders ?? readServerActionClientHeaders
  )();

  try {
    const response = await params.post(parsed.data, clientHeaders);
    if (response.error) {
      return buildActionFailure(
        response.error,
        params.fallbackErrorCode,
        params.instance,
      );
    }

    if (params.onSuccess) {
      await params.onSuccess();
    }

    return {
      ok: true,
      message: params.successMessage,
    };
  } catch {
    return buildNetworkFailure();
  }
}

export async function executeResendVerificationAction(
  input: { readonly email: string },
  deps?: ResendVerificationActionDeps,
): Promise<ResendVerificationActionResult> {
  const postResend =
    deps?.postResend ??
    ((body: ResendVerificationDto, headers?: Record<string, string>) =>
      api.POST("/api/v1/auth/resend-verification", { body, headers }));

  return executeValidatedVoidAuthPost({
    input,
    schema: resendVerificationFormSchema,
    validationCode: API_ERROR_CODES.INVALID_EMAIL,
    fallbackErrorCode: API_ERROR_CODES.BAD_REQUEST,
    instance: "/resend-verification",
    successMessage:
      "Nếu email đã đăng ký và chưa được xác thực, hệ thống đã gửi liên kết kích hoạt mới. Vui lòng kiểm tra hộp thư hoặc thư mục Spam.",
    readClientHeaders: deps?.readClientHeaders,
    post: postResend,
  });
}

export async function executeVerifyEmailAction(
  input: VerifyEmailInput,
  deps?: VerifyEmailActionDeps,
): Promise<VerifyEmailActionResult> {
  const postVerify =
    deps?.postVerify ??
    ((body: VerifyEmailDto, headers?: Record<string, string>) =>
      api.POST("/api/v1/auth/verify-email", { body, headers }));

  return executeValidatedVoidAuthPost({
    input,
    schema: verifyEmailSchema,
    validationCode: API_ERROR_CODES.AUTH_VERIFICATION_TOKEN_INVALID,
    fallbackErrorCode: API_ERROR_CODES.AUTH_VERIFICATION_TOKEN_INVALID,
    instance: "/verify-email",
    successMessage:
      "Xác thực email thành công. Bạn đã có thể đăng nhập vào tài khoản GreenRoots Farm.",
    readClientHeaders: deps?.readClientHeaders,
    post: postVerify,
  });
}

export async function executeForgotPasswordAction(
  input: ForgotPasswordFormInput,
  deps?: ForgotPasswordActionDeps,
): Promise<ForgotPasswordActionResult> {
  const postForgotPassword =
    deps?.postForgotPassword ??
    ((body: ForgotPasswordDto, headers?: Record<string, string>) =>
      api.POST("/api/v1/auth/forgot-password", { body, headers }));

  return executeValidatedVoidAuthPost({
    input,
    schema: forgotPasswordFormSchema,
    validationCode: API_ERROR_CODES.INVALID_EMAIL,
    fallbackErrorCode: API_ERROR_CODES.BAD_REQUEST,
    instance: "/forgot-password",
    successMessage:
      "Liên kết đặt lại mật khẩu sẽ được gửi vào địa chỉ email nếu tồn tại trên hệ thống. Liên kết có hiệu lực trong 15 phút — vui lòng kiểm tra hộp thư đến hoặc Spam.",
    readClientHeaders: deps?.readClientHeaders,
    post: postForgotPassword,
  });
}

export async function executeResetPasswordAction(
  input: ResetPasswordFormInput,
  deps?: ResetPasswordActionDeps,
): Promise<ResetPasswordActionResult> {
  const postResetPassword =
    deps?.postResetPassword ??
    ((body: ResetPasswordDto, headers?: Record<string, string>) =>
      api.POST("/api/v1/auth/reset-password", { body, headers }));
  const clearCookies = deps?.clearCookies ?? clearServerSessionCookies;

  return executeValidatedVoidAuthPost({
    input,
    schema: resetPasswordFormSchema,
    validationCode: API_ERROR_CODES.VALIDATION_FAILED,
    fallbackErrorCode: API_ERROR_CODES.AUTH_RESET_TOKEN_INVALID,
    instance: "/reset-password",
    successMessage:
      "Mật khẩu đã được cập nhật thành công. Toàn bộ phiên đăng nhập trước đó trên mọi thiết bị đã được đăng xuất.",
    readClientHeaders: deps?.readClientHeaders,
    post: postResetPassword,
    onSuccess: clearCookies,
  });
}

export async function loginAction(
  input: LoginFormInput,
): Promise<LoginActionResult> {
  return executeLoginAction(input);
}

export async function registerAction(
  input: RegisterFormValues,
): Promise<RegisterActionResult> {
  return executeRegisterAction(input);
}

export async function resendVerificationAction(input: {
  readonly email: string;
}): Promise<ResendVerificationActionResult> {
  return executeResendVerificationAction(input);
}

export async function verifyEmailAction(
  input: VerifyEmailInput,
): Promise<VerifyEmailActionResult> {
  return executeVerifyEmailAction(input);
}

export async function forgotPasswordAction(
  input: ForgotPasswordFormInput,
): Promise<ForgotPasswordActionResult> {
  return executeForgotPasswordAction(input);
}

export async function executeUpdateProfileAction(
  input: UpdateProfilePatch,
  deps?: UpdateProfileActionDeps,
): Promise<UpdateProfileActionResult> {
  const parsed = updateProfilePatchSchema.safeParse(input);
  if (!parsed.success) {
    return buildValidationFailure(
      parsed.error,
      API_ERROR_CODES.VALIDATION_FAILED,
      "/account/profile",
    );
  }

  const clientHeaders = await (
    deps?.readClientHeaders ?? readServerActionClientHeaders
  )();
  const patchMe =
    deps?.patchMe ??
    ((body: UpdateProfileDto, headers?: Record<string, string>) =>
      api.PATCH("/api/v1/users/me", { body, headers }));
  const runWithRefresh = deps?.runWithRefresh ?? runWithServerActionRefresh;
  const clearCookies = deps?.clearCookies ?? clearServerSessionCookies;

  try {
    const result = await runWithRefresh(
      () => patchMe(parsed.data, clientHeaders),
      { readClientHeaders: deps?.readClientHeaders },
    );
    if (!result.error && result.data?.data) {
      return { ok: true, user: result.data.data };
    }

    if (isTransientRefreshFailure(result)) {
      return buildServiceUnavailableFailure("/account/profile");
    }

    if (result.response.status === 401) {
      await clearCookies();
      return buildActionFailure(
        result.error,
        API_ERROR_CODES.AUTH_TOKEN_INVALID_OR_EXPIRED,
        "/account/profile",
      );
    }

    const fallbackCode =
      result.response.status === 429
        ? API_ERROR_CODES.TOO_MANY_REQUESTS
        : result.response.status >= 500
          ? API_ERROR_CODES.INTERNAL_SERVER_ERROR
          : API_ERROR_CODES.VALIDATION_FAILED;
    return buildActionFailure(result.error, fallbackCode, "/account/profile");
  } catch {
    return buildNetworkFailure();
  }
}

export async function executeLogoutAllAction(
  deps?: LogoutAllActionDeps,
): Promise<LogoutAllActionResult> {
  const clientHeaders = await (
    deps?.readClientHeaders ?? readServerActionClientHeaders
  )();
  const postLogoutAll =
    deps?.postLogoutAll ??
    ((headers?: Record<string, string>) =>
      api.POST("/api/v1/auth/logout-all", { headers }));
  const runWithRefresh = deps?.runWithRefresh ?? runWithServerActionRefresh;
  const clearCookies = deps?.clearCookies ?? clearServerSessionCookies;

  try {
    const result = await runWithRefresh(() => postLogoutAll(clientHeaders), {
      readClientHeaders: deps?.readClientHeaders,
    });

    if (!result.error && result.response.ok) {
      await clearCookies();
      return {
        ok: true,
        message: "Đã đăng xuất khỏi tất cả thiết bị.",
      };
    }

    if (isTransientRefreshFailure(result)) {
      return {
        ...buildServiceUnavailableFailure("/account/profile"),
        sessionInvalidated: false,
      };
    }

    if (result.response.status === 401) {
      await clearCookies();
      return {
        ...buildActionFailure(
          result.error,
          API_ERROR_CODES.AUTH_TOKEN_INVALID_OR_EXPIRED,
          "/account/profile",
        ),
        sessionInvalidated: true,
      };
    }

    const fallbackCode =
      result.response.status === 429
        ? API_ERROR_CODES.TOO_MANY_REQUESTS
        : API_ERROR_CODES.INTERNAL_SERVER_ERROR;

    return {
      ...buildActionFailure(result.error, fallbackCode, "/account/profile"),
      sessionInvalidated: false,
    };
  } catch {
    return {
      ...buildNetworkFailure(),
      sessionInvalidated: false,
    };
  }
}

export async function updateProfileAction(
  input: UpdateProfilePatch,
): Promise<UpdateProfileActionResult> {
  return executeUpdateProfileAction(input);
}

export async function logoutAllAction(): Promise<LogoutAllActionResult> {
  return executeLogoutAllAction();
}

export async function resetPasswordAction(
  input: ResetPasswordFormInput,
): Promise<ResetPasswordActionResult> {
  return executeResetPasswordAction(input);
}
