import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { GameEngineError, getPublicGameStateByRoomCode } from "@/lib/game-engine";

export const dynamic = "force-dynamic";

const roomCodeSchema = z
  .string()
  .trim()
  .min(2)
  .max(16)
  .regex(/^[A-Za-z0-9]+$/);

const stateVersionParamSchema = z.coerce.number().int().positive();

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ code: string }> },
) {
  const { code } = await context.params;
  const parsedCode = roomCodeSchema.safeParse(code);
  if (!parsedCode.success) {
    return NextResponse.json(
      { error: "Invalid room code format." },
      { status: 400, headers: { "Cache-Control": "no-store, max-age=0" } },
    );
  }

  const rawVersion =
    request.nextUrl.searchParams.get("state_version") ??
    request.nextUrl.searchParams.get("sinceVersion");

  let sinceStateVersion: number | undefined;
  if (rawVersion !== null && rawVersion.trim() !== "") {
    const parsedVersion = stateVersionParamSchema.safeParse(rawVersion);
    if (!parsedVersion.success) {
      return NextResponse.json(
        { error: "Invalid state_version query parameter." },
        { status: 400, headers: { "Cache-Control": "no-store, max-age=0" } },
      );
    }
    sinceStateVersion = parsedVersion.data;
  }

  const now = new Date();

  try {
    const result = await getPublicGameStateByRoomCode(
      parsedCode.data,
      sinceStateVersion,
      now,
    );

    if (result.unchanged) {
      return NextResponse.json(
        {
          unchanged: true,
          stateVersion: result.stateVersion,
          serverNow: now.toISOString(),
        },
        { status: 200, headers: { "Cache-Control": "no-store, max-age=0" } },
      );
    }

    return NextResponse.json(
      {
        unchanged: false,
        state: result.state,
        serverNow: now.toISOString(),
      },
      { status: 200, headers: { "Cache-Control": "no-store, max-age=0" } },
    );
  } catch (error) {
    if (error instanceof GameEngineError) {
      return NextResponse.json(
        { error: error.message, code: error.code },
        {
          status: error.httpStatus,
          headers: { "Cache-Control": "no-store, max-age=0" },
        },
      );
    }

    return NextResponse.json(
      { error: "Unable to load room state." },
      { status: 500, headers: { "Cache-Control": "no-store, max-age=0" } },
    );
  }
}
