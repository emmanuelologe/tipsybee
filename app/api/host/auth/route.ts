import type { NextRequest } from "next/server";
import { z } from "zod";

import { isHostPinConfigured } from "@/lib/env";
import { signHostSessionToken, verifyHostPin } from "@/lib/security";
import { jsonNoStore } from "@/lib/security/api-response";
import {
  getCookieSecurityOptions,
  HOST_SESSION_COOKIE,
  hasValidHostSession,
} from "@/lib/security/cookies";

export const dynamic = "force-dynamic";

const hostAuthSchema = z.object({
  pin: z.string().trim().min(1, "Passcode is required"),
});

export async function GET(request: NextRequest) {
  const authenticated = await hasValidHostSession(request);
  return jsonNoStore({
    authenticated,
    hostPinConfigured: isHostPinConfigured(),
  });
}

export async function POST(request: NextRequest) {
  if (!isHostPinConfigured()) {
    return jsonNoStore(
      {
        error:
          "HOST_PIN is not configured on the server. Set HOST_PIN in .env.local first.",
        code: "HOST_PIN_NOT_CONFIGURED",
      },
      503,
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return jsonNoStore({ error: "Invalid JSON body." }, 400);
  }

  const parsed = hostAuthSchema.safeParse(rawBody);
  if (!parsed.success) {
    return jsonNoStore(
      { error: parsed.error.issues[0]?.message ?? "Passcode is required." },
      400,
    );
  }

  if (!verifyHostPin(parsed.data.pin)) {
    return jsonNoStore(
      { error: "Invalid host passcode.", code: "INVALID_HOST_PIN" },
      401,
    );
  }

  const ttlSeconds = 12 * 60 * 60;
  const sessionToken = signHostSessionToken(ttlSeconds);
  const response = jsonNoStore({ authenticated: true }, 200);
  response.cookies.set(
    HOST_SESSION_COOKIE,
    sessionToken,
    getCookieSecurityOptions(ttlSeconds),
  );
  return response;
}

export async function DELETE() {
  const response = jsonNoStore({ authenticated: false }, 200);
  response.cookies.set(HOST_SESSION_COOKIE, "", getCookieSecurityOptions(0));
  return response;
}
