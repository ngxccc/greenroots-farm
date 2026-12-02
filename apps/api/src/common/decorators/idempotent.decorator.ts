import { SetMetadata } from "@nestjs/common";

export const IDEMPOTENT_METADATA_KEY = "IDEMPOTENT_METADATA_KEY";

export interface IdempotentOptions {
  required?: boolean;

  ttlSeconds?: number;
}

export const Idempotent = (options: IdempotentOptions = {}) =>
  SetMetadata(IDEMPOTENT_METADATA_KEY, options);
