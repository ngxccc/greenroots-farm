import { createParamDecorator, type ExecutionContext } from "@nestjs/common";
import type { UserRole } from "@greenroots/shared";

export interface JwtPayload {
  sub: string;
  email: string;
  role: UserRole;
  jti: string;
  sid: string;
  [key: string]: unknown;
}

export const CurrentUser = createParamDecorator(
  (data: keyof JwtPayload | undefined, ctx: ExecutionContext) => {
    const request = ctx.switchToHttp().getRequest<{ user?: JwtPayload }>();
    const user = request.user;

    return data && user ? user[data] : user;
  },
);
