import "server-only";

import { NextResponse } from "next/server";

import { GameEngineError } from "@/lib/game-engine/errors";
import { WordPackError } from "@/lib/imports/word-packs";
import { SecurityError } from "./admin-sessions";

export const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, max-age=0",
} as const;

export function jsonNoStore(data: unknown, status = 200): NextResponse {
  return NextResponse.json(data, {
    status,
    headers: NO_STORE_HEADERS,
  });
}

export function handleApiError(
  error: unknown,
  fallbackMessage = "Unexpected server error.",
): NextResponse {
  if (
    error instanceof GameEngineError ||
    error instanceof WordPackError ||
    error instanceof SecurityError
  ) {
    return jsonNoStore(
      { error: error.message, code: error.code },
      error.httpStatus,
    );
  }

  return jsonNoStore({ error: fallbackMessage }, 500);
}
