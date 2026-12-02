import { applyDecorators } from "@nestjs/common";
import { ApiBearerAuth } from "@nestjs/swagger";
import type { UserRole } from "@greenroots/shared";
import { Roles } from "./roles.decorator";
import {
  ApiForbiddenResponseRfc9457,
  ApiUnauthorizedResponseRfc9457,
} from "./api-rfc9457-response.decorator";

export function ApiAuth(...roles: UserRole[]) {
  if (roles.length > 0) {
    return applyDecorators(
      Roles(...roles),
      ApiBearerAuth(),
      ApiUnauthorizedResponseRfc9457(),
      ApiForbiddenResponseRfc9457(),
    );
  }

  return applyDecorators(ApiBearerAuth(), ApiUnauthorizedResponseRfc9457());
}
