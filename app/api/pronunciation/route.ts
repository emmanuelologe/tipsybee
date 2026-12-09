import { eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { getDb } from "@/lib/db";
import { gameWords, turns } from "@/lib/db/schema";
import { lookupDictionaryAudioUrl } from "@/lib/pronunciation/dictionary";

export const dynamic = "force-dynamic";

const uuidSchema = z.string().uuid();
const wordParamSchema = z.string().trim().min(1).max(120);

export async function GET(request: NextRequest) {
  const turnId = request.nextUrl.searchParams.get("turnId");
  const wordParam = request.nextUrl.searchParams.get("word");

  let targetSpelling: string | null = null;
  let isPrivateTurnLookup = false;

  if (turnId) {
    if (!uuidSchema.safeParse(turnId).success) {
      return NextResponse.json(
        { audioUrl: null, error: "Invalid turnId parameter." },
        { status: 400 },
      );
    }

    isPrivateTurnLookup = true;
    try {
      const db = getDb();
      const [row] = await db
        .select({ spelling: gameWords.spelling })
        .from(turns)
        .innerJoin(gameWords, eq(turns.gameWordId, gameWords.id))
        .where(eq(turns.id, turnId))
        .limit(1);

      targetSpelling = row?.spelling ?? null;
    } catch {
      return NextResponse.json({ audioUrl: null }, { status: 200 });
    }
  } else if (wordParam) {
    const parsedWord = wordParamSchema.safeParse(wordParam);
    if (!parsedWord.success) {
      return NextResponse.json(
        { audioUrl: null, error: "Invalid word parameter." },
        { status: 400 },
      );
    }
    targetSpelling = parsedWord.data;
  } else {
    return NextResponse.json(
      { audioUrl: null, error: "Provide either turnId or word." },
      { status: 400 },
    );
  }

  if (!targetSpelling) {
    return NextResponse.json({ audioUrl: null }, { status: 200 });
  }

  const audioUrl = await lookupDictionaryAudioUrl(targetSpelling);

  return NextResponse.json(
    { audioUrl },
    {
      status: 200,
      headers: {
        "Cache-Control": isPrivateTurnLookup
          ? "private, max-age=300"
          : "public, max-age=3600, s-maxage=86400",
      },
    },
  );
}
