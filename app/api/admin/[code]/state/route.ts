import type { NextRequest } from "next/server";
import { z } from "zod";

import {
  getAdminGameState,
  resolveExpiredTimerIfNeeded,
} from "@/lib/game-engine";
import { handleApiError, jsonNoStore } from "@/lib/security/api-response";
import { verifyAdminRoomAccess } from "@/lib/security/cookies";
import { needsTimerExpiryResolution } from "@/lib/timer";

export const dynamic = "force-dynamic";

const stateVersionParamSchema = z.coerce.number().int().positive();

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ code: string }> },
) {
  const { code } = await context.params;
  const access = await verifyAdminRoomAccess(code, request);

  if (!access.authorized) {
    if (access.gameNotFound) {
      return jsonNoStore({ error: "Game room not found." }, 404);
    }
    return jsonNoStore(
      { error: "Admin session required.", code: "INVALID_ADMIN_SESSION" },
      401,
    );
  }

  const rawVersion =
    request.nextUrl.searchParams.get("state_version") ??
    request.nextUrl.searchParams.get("sinceVersion");

  let sinceStateVersion: number | undefined;
  if (rawVersion !== null && rawVersion.trim() !== "") {
    const parsedVersion = stateVersionParamSchema.safeParse(rawVersion);
    if (!parsedVersion.success) {
      return jsonNoStore(
        { error: "Invalid state_version query parameter." },
        400,
      );
    }
    sinceStateVersion = parsedVersion.data;
  }

  const now = new Date();

  try {
    let currentVersion = access.game.stateVersion;
    if (
      needsTimerExpiryResolution({
        status: access.game.status,
        phase: access.game.phase,
        timerEndsAt: access.game.timerEndsAt,
        now,
      })
    ) {
      const transitioned = await resolveExpiredTimerIfNeeded(
        access.gameId,
        now,
      );
      if (transitioned) {
        currentVersion = access.game.stateVersion + 1;
      }
    }

    if (
      sinceStateVersion !== undefined &&
      currentVersion === sinceStateVersion
    ) {
      return jsonNoStore({
        unchanged: true,
        stateVersion: currentVersion,
        serverNow: now.toISOString(),
      });
    }

    const state = await getAdminGameState(access.gameId, now);
    return jsonNoStore({
      unchanged: false,
      state,
      serverNow: now.toISOString(),
    });
  } catch (error) {
    return handleApiError(error, "Unable to load admin game state.");
  }
}
