import type { NextRequest } from "next/server";
import { z } from "zod";

import { isHostPinConfigured } from "@/lib/env";
import { verifyHostPin } from "@/lib/security";
import { createClaimedAdminSession } from "@/lib/security/admin-sessions";
import { handleApiError, jsonNoStore } from "@/lib/security/api-response";
import {
  getAdminSessionCookieName,
  getCookieSecurityOptions,
  resolveGameMetaByRoomCode,
} from "@/lib/security/cookies";

export const dynamic = "force-dynamic";

const recoverSchema = z.object({
  pin: z.string().trim().min(1, "Host passcode is required"),
});

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ code: string }> },
) {
  if (!isHostPinConfigured()) {
    return jsonNoStore(
      {
        error: "HOST_PIN is not configured on the server.",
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

  const parsed = recoverSchema.safeParse(rawBody);
  if (!parsed.success) {
    return jsonNoStore(
      { error: parsed.error.issues[0]?.message ?? "Host passcode required." },
      400,
    );
  }

  if (!verifyHostPin(parsed.data.pin)) {
    return jsonNoStore(
      { error: "Invalid host passcode.", code: "INVALID_HOST_PIN" },
      401,
    );
  }

  const { code } = await context.params;
  try {
    const game = await resolveGameMetaByRoomCode(code);
    if (!game) {
      return jsonNoStore({ error: "Game room not found." }, 404);
    }

    const session = await createClaimedAdminSession(game.id, 24);
    const response = jsonNoStore({
      ok: true,
      gameId: game.id,
      roomCode: game.roomCode,
    });
    response.cookies.set(
      getAdminSessionCookieName(game.roomCode),
      session.sessionToken,
      getCookieSecurityOptions(24 * 60 * 60),
    );
    return response;
  } catch (error) {
    return handleApiError(error, "Unable to recover admin session.");
  }
}
