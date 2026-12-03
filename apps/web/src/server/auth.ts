import { createHash, createHmac, randomUUID, timingSafeEqual } from "node:crypto";

export const PLAYER_COOKIE_NAME = "spirillion_player" as const;
const DEFAULT_DEV_SECRET = "dev-spirillion-hmac-secret";
const PLACEHOLDER_SECRETS = new Set([
  DEFAULT_DEV_SECRET,
  "dev-spirillion-hmac-secret-change-in-production",
]);
const MIN_PRODUCTION_SECRET_LENGTH = 32;
const COOKIE_MAX_AGE_SECONDS = 31_536_000;
const SHA256_HEX_REGEX = /^[0-9a-f]{64}$/i;

export interface PlayerCookieOptions {
  isHttps?: boolean;
  secret?: string;
}

export interface PlayerCookieResult {
  playerTokenHash: string;
  setCookieHeader?: string;
}

/**
 * Validates that `SESSION_SECRET` is configured and strong when running in
 * production against persistent storage (Postgres + Redis).
 */
export function validateProductionSessionSecret(
  env: NodeJS.ProcessEnv = process.env,
): void {
  const isProd = env.NODE_ENV === "production";
  const isMemory = env.SPIRILLION_STORAGE?.trim().toLowerCase() === "memory";
  const hasDatabase = Boolean(env.DATABASE_URL?.trim());
  if (!isProd || isMemory || !hasDatabase) {
    return;
  }

  const secret = env.SESSION_SECRET?.trim() ?? "";
  if (
    !secret ||
    PLACEHOLDER_SECRETS.has(secret) ||
    secret.length < MIN_PRODUCTION_SECRET_LENGTH
  ) {
    throw new Error(
      `SESSION_SECRET must be set to a strong random string (>= ${MIN_PRODUCTION_SECRET_LENGTH} chars) in production.`,
    );
  }
}

function getSessionSecret(override?: string): string {
  if (override) {
    return override;
  }
  validateProductionSessionSecret();
  return process.env.SESSION_SECRET?.trim() || DEFAULT_DEV_SECRET;
}

/**
 * Computes the SHA-256 hex digest of a raw player token for storage/lookup.
 */
export function hashPlayerToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

function signPlayerToken(token: string, secret: string): string {
  return createHmac("sha256", secret).update(token, "utf8").digest("hex");
}

function verifyPlayerTokenSignature(
  token: string,
  signatureHex: string,
  secret: string,
): boolean {
  if (!token || !SHA256_HEX_REGEX.test(signatureHex)) {
    return false;
  }
  const expectedHex = signPlayerToken(token, secret);
  const actualBuf = Buffer.from(signatureHex, "hex");
  const expectedBuf = Buffer.from(expectedHex, "hex");
  if (actualBuf.length !== expectedBuf.length) {
    return false;
  }
  return timingSafeEqual(actualBuf, expectedBuf);
}

function extractCookieValue(
  cookieHeader: string | null | undefined,
  name: string,
): string | null {
  if (!cookieHeader) {
    return null;
  }
  const pairs = cookieHeader.split(";");
  for (const rawPair of pairs) {
    const eqIndex = rawPair.indexOf("=");
    if (eqIndex <= 0) {
      continue;
    }
    const key = rawPair.slice(0, eqIndex).trim();
    if (key === name) {
      const value = rawPair.slice(eqIndex + 1).trim();
      try {
        return decodeURIComponent(value);
      } catch {
        return value;
      }
    }
  }
  return null;
}

function formatSetCookieHeader(
  signedValue: string,
  isHttps: boolean,
): string {
  const parts = [
    `${PLAYER_COOKIE_NAME}=${signedValue}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${COOKIE_MAX_AGE_SECONDS}`,
  ];
  if (process.env.NODE_ENV === "production" && isHttps) {
    parts.push("Secure");
  }
  return parts.join("; ");
}

/**
 * Determines whether a request arrived over HTTPS outside localhost/127.0.0.1.
 */
export function isHttpsRequest(reqUrl: string, headers: Headers): boolean {
  const forwardedProto = headers
    .get("x-forwarded-proto")
    ?.split(",")[0]
    ?.trim()
    .toLowerCase();

  try {
    const parsed = new URL(reqUrl);
    if (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1") {
      return false;
    }
    if (forwardedProto) {
      return forwardedProto === "https";
    }
    return parsed.protocol === "https:";
  } catch {
    return forwardedProto === "https";
  }
}

/**
 * Parses and verifies the signed `spirillion_player` cookie, or issues a fresh
 * anonymous UUID token cookie when absent or invalid.
 */
export function getOrIssuePlayerCookie(
  cookieHeader?: string | null,
  options?: PlayerCookieOptions,
): PlayerCookieResult {
  const secret = getSessionSecret(options?.secret);
  const rawCookie = extractCookieValue(cookieHeader, PLAYER_COOKIE_NAME);

  if (rawCookie) {
    const dotIndex = rawCookie.lastIndexOf(".");
    if (dotIndex > 0 && dotIndex < rawCookie.length - 1) {
      const token = rawCookie.slice(0, dotIndex);
      const signature = rawCookie.slice(dotIndex + 1);
      if (verifyPlayerTokenSignature(token, signature, secret)) {
        return {
          playerTokenHash: hashPlayerToken(token),
        };
      }
    }
  }

  const newToken = randomUUID();
  const newSignature = signPlayerToken(newToken, secret);
  const setCookieHeader = formatSetCookieHeader(
    `${newToken}.${newSignature}`,
    options?.isHttps ?? false,
  );

  return {
    playerTokenHash: hashPlayerToken(newToken),
    setCookieHeader,
  };
}
