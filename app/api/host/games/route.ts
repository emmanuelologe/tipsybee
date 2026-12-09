import type { NextRequest } from "next/server";

import { createGame, listGameHistory } from "@/lib/game-engine";
import { handleApiError, jsonNoStore } from "@/lib/security/api-response";
import { hasValidHostSession } from "@/lib/security/cookies";
import { resolveRequestBaseUrl } from "@/lib/security/origin";
import { createGameSchema } from "@/lib/validation/schemas";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  if (!(await hasValidHostSession(request))) {
    return jsonNoStore(
      { error: "Host authentication required.", code: "HOST_AUTH_REQUIRED" },
      401,
    );
  }

  try {
    const games = await listGameHistory();
    return jsonNoStore({ games });
  } catch (error) {
    return handleApiError(error, "Unable to load game history.");
  }
}

export async function POST(request: NextRequest) {
  if (!(await hasValidHostSession(request))) {
    return jsonNoStore(
      { error: "Host authentication required.", code: "HOST_AUTH_REQUIRED" },
      401,
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return jsonNoStore({ error: "Invalid JSON body." }, 400);
  }

  const parsed = createGameSchema.safeParse(rawBody);
  if (!parsed.success) {
    return jsonNoStore(
      { error: parsed.error.issues[0]?.message ?? "Invalid game setup input." },
      400,
    );
  }

  try {
    const created = await createGame(parsed.data);
    const baseUrl = resolveRequestBaseUrl(request);
    const pairingParams = new URLSearchParams({
      token: created.pairingToken,
      code: created.state.roomCode,
    });
    const pairingUrl = `${baseUrl}/admin/pair?${pairingParams.toString()}`;

    return jsonNoStore(
      {
        state: created.state,
        pairingToken: created.pairingToken,
        pairingExpiresAt: created.pairingExpiresAt.toISOString(),
        pairingUrl,
        lowBufferWarning: created.lowBufferWarning,
        poolMessage: created.poolMessage,
      },
      201,
    );
  } catch (error) {
    return handleApiError(error, "Unable to create game.");
  }
}
