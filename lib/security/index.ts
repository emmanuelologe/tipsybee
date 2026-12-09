import "server-only";

import {
  createHash,
  createHmac,
  randomBytes,
  randomInt,
  timingSafeEqual,
} from "node:crypto";

const ROOM_CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const HOST_PIN_PLACEHOLDER = "change-me-4-to-8-digits";
const SESSION_SECRET_PLACEHOLDER = "replace-with-32-plus-char-random-secret";

/**
 * Computes a SHA-256 hex digest for token or secret storage/comparison.
 */
export function hashToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

/**
 * Generates a cryptographically random URL-safe token.
 */
export function generateRandomToken(byteLength = 32): string {
  return randomBytes(byteLength).toString("base64url");
}

/**
 * Generates an unambiguous uppercase alphanumeric room code (e.g., 6 chars).
 */
export function generateRoomCode(length = 6): string {
  let code = "";
  for (let i = 0; i < length; i += 1) {
    const idx = randomInt(0, ROOM_CODE_ALPHABET.length);
    code += ROOM_CODE_ALPHABET[idx];
  }
  return code;
}

function getConfiguredHostPin(): string | undefined {
  const pin = process.env.HOST_PIN?.trim();
  if (!pin || pin === HOST_PIN_PLACEHOLDER) {
    return undefined;
  }
  return pin;
}

function getSessionSecret(): string {
  const secret = process.env.SESSION_SECRET?.trim();
  if (secret && secret !== SESSION_SECRET_PLACEHOLDER) {
    return secret;
  }

  const fallbackPin = getConfiguredHostPin();
  if (fallbackPin) {
    return hashToken(`tipsybee-host-session:${fallbackPin}`);
  }

  throw new Error(
    "SESSION_SECRET or HOST_PIN must be configured to sign host sessions.",
  );
}

/**
 * Timing-safe verification of the global HOST_PIN environment variable.
 */
export function verifyHostPin(candidatePin: string): boolean {
  const configured = getConfiguredHostPin();
  if (!configured) {
    return false;
  }

  const candidateDigest = createHash("sha256")
    .update(candidatePin.trim(), "utf8")
    .digest();
  const configuredDigest = createHash("sha256")
    .update(configured, "utf8")
    .digest();

  return timingSafeEqual(candidateDigest, configuredDigest);
}

/**
 * Creates a signed stateless host-session token for HTTP-only cookie storage.
 */
export function signHostSessionToken(
  ttlSeconds = 43200,
  now: Date = new Date(),
): string {
  const expiresAtEpoch = Math.floor(now.getTime() / 1000) + ttlSeconds;
  const nonce = generateRandomToken(16);
  const payload = `${expiresAtEpoch}.${nonce}`;
  const signature = createHmac("sha256", getSessionSecret())
    .update(payload)
    .digest("base64url");

  return `${payload}.${signature}`;
}

/**
 * Verifies signature and expiry of a signed host-session token.
 */
export function verifyHostSessionToken(
  signedToken: string,
  now: Date = new Date(),
): boolean {
  const parts = signedToken.split(".");
  if (parts.length !== 3) {
    return false;
  }

  const [expiresStr, nonce, providedSignature] = parts;
  if (!expiresStr || !nonce || !providedSignature) {
    return false;
  }

  const expiresAtEpoch = Number(expiresStr);
  if (!Number.isFinite(expiresAtEpoch)) {
    return false;
  }

  if (Math.floor(now.getTime() / 1000) >= expiresAtEpoch) {
    return false;
  }

  let expectedSignature: string;
  try {
    expectedSignature = createHmac("sha256", getSessionSecret())
      .update(`${expiresStr}.${nonce}`)
      .digest("base64url");
  } catch {
    return false;
  }

  const providedBuf = Buffer.from(providedSignature, "utf8");
  const expectedBuf = Buffer.from(expectedSignature, "utf8");
  if (providedBuf.length !== expectedBuf.length) {
    return false;
  }

  return timingSafeEqual(providedBuf, expectedBuf);
}
