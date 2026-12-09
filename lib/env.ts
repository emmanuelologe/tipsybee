import "server-only";

import { z } from "zod";

const nonEmptyEnvString = z
  .string()
  .trim()
  .transform((value) => (value.length > 0 ? value : undefined));

const DATABASE_URL_PLACEHOLDER_TOKEN = "USER:PASSWORD@HOST";
const HOST_PIN_PLACEHOLDER = "change-me-4-to-8-digits";

/**
 * Returns the configured Neon PostgreSQL URL if set to a non-placeholder value.
 */
export function getDatabaseUrl(): string | undefined {
  const parsed = nonEmptyEnvString.safeParse(process.env.DATABASE_URL ?? "");
  if (!parsed.success || !parsed.data) {
    return undefined;
  }

  if (parsed.data.includes(DATABASE_URL_PLACEHOLDER_TOKEN)) {
    return undefined;
  }

  return parsed.data;
}

/**
 * Returns true when a real DATABASE_URL appears to be configured.
 */
export function isDatabaseConfigured(): boolean {
  return Boolean(getDatabaseUrl());
}

/**
 * Returns true when HOST_PIN is set to a non-empty, non-placeholder value.
 */
export function isHostPinConfigured(): boolean {
  const parsed = nonEmptyEnvString.safeParse(process.env.HOST_PIN ?? "");
  if (!parsed.success || !parsed.data) {
    return false;
  }

  return parsed.data !== HOST_PIN_PLACEHOLDER;
}

/**
 * Returns the public application base URL used for QR code pairing links.
 */
export function getPublicAppUrl(): string {
  const parsed = z
    .string()
    .trim()
    .url()
    .safeParse(process.env.NEXT_PUBLIC_APP_URL ?? "");

  return parsed.success ? parsed.data : "http://localhost:3000";
}
