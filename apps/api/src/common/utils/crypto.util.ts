import type { ScryptOptions } from "node:crypto";
import {
  createHash,
  randomBytes,
  scrypt as scryptCallback,
  timingSafeEqual,
} from "node:crypto";
import { promisify } from "node:util";
import {
  PASSWORD_HASH_VERSION,
  REFRESH_TOKEN_BYTES,
} from "@/common/constants/auth.constant";

const scryptAsync = promisify(scryptCallback) as (
  password: string,
  salt: string,
  keyLength: number,
  options: ScryptOptions,
) => Promise<Buffer>;

const SCRYPT_OPTIONS: ScryptOptions = {
  N: 16384,
  r: 8,
  p: 5,
  maxmem: 64 * 1024 * 1024,
};

const KEY_LENGTH_BYTES = 64;
const SALT_BYTES = 16;

function deriveKey(password: string, salt: string): Promise<Buffer> {
  return scryptAsync(password, salt, KEY_LENGTH_BYTES, SCRYPT_OPTIONS);
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(SALT_BYTES).toString("hex");
  const derivedKey = await deriveKey(password, salt);
  return `${PASSWORD_HASH_VERSION}$${salt}$${derivedKey.toString("hex")}`;
}

export async function verifyPassword(
  password: string,
  storedHash: string,
): Promise<boolean> {
  const [version, salt, hash] = storedHash.split("$", 3);

  if (version !== PASSWORD_HASH_VERSION || !salt || !hash) {
    return false;
  }

  const derivedKey = await deriveKey(password, salt);
  const expected = Buffer.from(hash, "hex");

  if (derivedKey.length !== expected.length) {
    return false;
  }

  return timingSafeEqual(derivedKey, expected);
}

export function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

export function generateRefreshToken(): string {
  return randomBytes(REFRESH_TOKEN_BYTES).toString("hex");
}

export function hashRefreshToken(rawToken: string): string {
  return sha256(rawToken);
}
