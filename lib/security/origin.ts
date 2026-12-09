import "server-only";

import type { NextRequest } from "next/server";

import { getPublicAppUrl } from "@/lib/env";

export interface ResolveAppBaseUrlInput {
  originHeader?: string | null;
  forwardedHost?: string | null;
  forwardedProto?: string | null;
  hostHeader?: string | null;
  requestOrigin?: string | null;
  publicAppUrl?: string | null;
  vercelUrl?: string | null;
}

function parseValidOrigin(candidate?: string | null): string | null {
  if (!candidate) {
    return null;
  }
  const trimmed = candidate.trim();
  if (!trimmed || trimmed === "null") {
    return null;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    return parsed.origin.replace(/\/+$/, "");
  } catch {
    return null;
  }
}

function isLocalHostname(urlOrigin: string): boolean {
  try {
    const { hostname } = new URL(urlOrigin);
    return (
      hostname === "localhost" ||
      hostname === "127.0.0.1" ||
      hostname === "[::1]" ||
      hostname === "::1"
    );
  } catch {
    return false;
  }
}

function buildOriginFromHost(
  hostHeader?: string | null,
  forwardedProto?: string | null,
): string | null {
  if (!hostHeader) {
    return null;
  }

  const host = hostHeader.split(",")[0]?.trim();
  if (!host) {
    return null;
  }

  const protoRaw = forwardedProto?.split(",")[0]?.trim().toLowerCase();
  const defaultProto =
    host.startsWith("localhost") || host.startsWith("127.0.0.1")
      ? "http"
      : "https";
  const proto =
    protoRaw === "http" || protoRaw === "https" ? protoRaw : defaultProto;

  return parseValidOrigin(`${proto}://${host}`);
}

/**
 * Resolves a deployment-ready public base URL for QR pairing links.
 * Prioritizes non-localhost request origins/forwarded headers (for Vercel
 * production and preview URLs), then non-localhost NEXT_PUBLIC_APP_URL /
 * VERCEL_URL, before falling back to localhost during local development.
 */
export function resolveAppBaseUrl(input: ResolveAppBaseUrlInput): string {
  const originCandidate = parseValidOrigin(input.originHeader);
  if (originCandidate && !isLocalHostname(originCandidate)) {
    return originCandidate;
  }

  const forwardedOrigin = buildOriginFromHost(
    input.forwardedHost ?? input.hostHeader,
    input.forwardedProto,
  );
  if (forwardedOrigin && !isLocalHostname(forwardedOrigin)) {
    return forwardedOrigin;
  }

  const configuredPublicUrl = parseValidOrigin(input.publicAppUrl);
  if (configuredPublicUrl && !isLocalHostname(configuredPublicUrl)) {
    return configuredPublicUrl;
  }

  const vercelHost = input.vercelUrl?.trim().replace(/^https?:\/\//, "");
  if (vercelHost) {
    const vercelOrigin = parseValidOrigin(`https://${vercelHost}`);
    if (vercelOrigin) {
      return vercelOrigin;
    }
  }

  return (
    originCandidate ??
    forwardedOrigin ??
    configuredPublicUrl ??
    parseValidOrigin(input.requestOrigin) ??
    "http://localhost:3000"
  );
}

export function resolveRequestBaseUrl(request: NextRequest): string {
  return resolveAppBaseUrl({
    originHeader: request.headers.get("origin"),
    forwardedHost: request.headers.get("x-forwarded-host"),
    forwardedProto: request.headers.get("x-forwarded-proto"),
    hostHeader: request.headers.get("host"),
    requestOrigin: request.nextUrl.origin,
    publicAppUrl: process.env.NEXT_PUBLIC_APP_URL ?? getPublicAppUrl(),
    vercelUrl: process.env.VERCEL_URL,
  });
}
