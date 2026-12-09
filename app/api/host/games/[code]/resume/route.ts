import type { NextRequest } from "next/server";

import { createClaimedAdminSession } from "@/lib/security/admin-sessions";
import { handleApiError, jsonNoStore } from "@/lib/security/api-response";
import {
  getAdminSessionCookieName,
  getCookieSecurityOptions,
  hasValidHostSession,
  resolveGameMetaByRoomCode,
} from "@/lib/security/cookies";

export const dynamic = "force-dynamic";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ code: string }> },
) {
  if (!(await hasValidHostSession(request))) {
    return jsonNoStore(
      { error: "Host authentication required.", code: "HOST_AUTH_REQUIRED" },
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
    return handleApiError(error, "Unable to resume admin session.");
  }
}
