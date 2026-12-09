import Link from "next/link";
import { AlertTriangle, ArrowLeft } from "lucide-react";

import { PublicShell } from "@/components/layout/public-shell";
import { TvDisplayClient } from "@/components/tv-display/tv-display-client";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  GameEngineError,
  getPublicGameStateByRoomCode,
  type PublicGameState,
} from "@/lib/game-engine";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function RoomTvPage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;
  const now = new Date();

  let initialState: PublicGameState | null = null;
  let errorMessage: string | null = null;

  try {
    const result = await getPublicGameStateByRoomCode(code, undefined, now);
    if (result.unchanged) {
      errorMessage = "Unable to load initial room state.";
    } else {
      initialState = result.state;
    }
  } catch (error) {
    errorMessage =
      error instanceof GameEngineError && error.code === "GAME_NOT_FOUND"
        ? `We couldn't find an active TipsyBee room with code "${code.toUpperCase()}".`
        : "Unable to load this room right now.";
  }

  if (!initialState) {
    return (
      <PublicShell headerBadge="TV Display">
        <Card className="mx-auto max-w-xl border-2 border-tb-navy bg-white text-center">
          <CardHeader className="items-center space-y-3">
            <div className="flex size-14 items-center justify-center rounded-2xl bg-tb-coral/15 text-tb-coral">
              <AlertTriangle className="size-8" />
            </div>
            <CardTitle className="text-2xl">Room Not Found</CardTitle>
          </CardHeader>
          <CardContent className="space-y-6">
            <p className="text-base text-muted-foreground">
              {errorMessage ?? "Unable to load this room right now."}
            </p>
            <Link
              href="/"
              className={cn(buttonVariants({ variant: "default", size: "lg" }))}
            >
              <ArrowLeft />
              Back to TipsyBee Home
            </Link>
          </CardContent>
        </Card>
      </PublicShell>
    );
  }

  return (
    <TvDisplayClient
      initialState={initialState}
      initialServerNow={now.toISOString()}
    />
  );
}
