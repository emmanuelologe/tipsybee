import Link from "next/link";
import { AlertTriangle, ArrowLeft, Calendar, Tv } from "lucide-react";
import { z } from "zod";

import { PublicShell } from "@/components/layout/public-shell";
import { ResultsPodium } from "@/components/tv-display/results-podium";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  GameEngineError,
  getGameResults,
  type GameResultsReport,
} from "@/lib/game-engine";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";

const uuidSchema = z.string().uuid();

export default async function GameResultsPage({
  params,
}: {
  params: Promise<{ gameId: string }>;
}) {
  const { gameId } = await params;

  if (!uuidSchema.safeParse(gameId).success) {
    return (
      <PublicShell headerBadge="Game Results">
        <Card className="mx-auto max-w-xl border-2 border-tb-navy bg-white text-center">
          <CardHeader className="items-center space-y-3">
            <div className="flex size-14 items-center justify-center rounded-2xl bg-tb-coral/15 text-tb-coral">
              <AlertTriangle className="size-8" />
            </div>
            <CardTitle className="text-2xl">Invalid Game ID</CardTitle>
          </CardHeader>
          <CardContent className="space-y-6">
            <p className="text-base text-muted-foreground">
              This game results link is malformed.
            </p>
            <Link
              href="/"
              className={cn(buttonVariants({ variant: "default", size: "lg" }))}
            >
              <ArrowLeft />
              Back to Home
            </Link>
          </CardContent>
        </Card>
      </PublicShell>
    );
  }

  let report: GameResultsReport | null = null;
  let errorMessage: string | null = null;

  try {
    report = await getGameResults(gameId);
  } catch (error) {
    errorMessage =
      error instanceof GameEngineError && error.code === "GAME_NOT_FOUND"
        ? "We couldn't find results for this game."
        : "Unable to load game results right now.";
  }

  if (!report) {
    return (
      <PublicShell headerBadge="Game Results">
        <Card className="mx-auto max-w-xl border-2 border-tb-navy bg-white text-center">
          <CardHeader className="items-center space-y-3">
            <div className="flex size-14 items-center justify-center rounded-2xl bg-tb-coral/15 text-tb-coral">
              <AlertTriangle className="size-8" />
            </div>
            <CardTitle className="text-2xl">Results Not Found</CardTitle>
          </CardHeader>
          <CardContent className="space-y-6">
            <p className="text-base text-muted-foreground">
              {errorMessage ?? "Unable to load game results right now."}
            </p>
            <Link
              href="/"
              className={cn(buttonVariants({ variant: "default", size: "lg" }))}
            >
              <ArrowLeft />
              Back to Home
            </Link>
          </CardContent>
        </Card>
      </PublicShell>
    );
  }

  const isLive =
    report.status !== "completed" && report.status !== "abandoned";

  return (
    <PublicShell headerBadge={`Room ${report.roomCode}`}>
      <div className="space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <Badge
                variant={
                  report.status === "completed"
                    ? "mint"
                    : report.status === "abandoned"
                      ? "coral"
                      : "yellow"
                }
              >
                {report.status.toUpperCase()}
              </Badge>
              <Badge variant="outline">
                {report.totalRounds} Rounds • {report.totalWordsAttempted} Words
                Attempted
              </Badge>
              <Badge variant="outline">
                <Calendar className="size-3.5" />
                {report.createdAt.toLocaleDateString("en-US", {
                  year: "numeric",
                  month: "short",
                  day: "numeric",
                })}
              </Badge>
            </div>
            <h1 className="font-display text-3xl font-extrabold text-tb-navy sm:text-4xl">
              Game Results — Room {report.roomCode}
            </h1>
          </div>

          <div className="flex flex-wrap gap-3">
            <Link
              href="/"
              className={cn(
                buttonVariants({ variant: "outline", size: "default" }),
              )}
            >
              <ArrowLeft />
              Home
            </Link>
            {isLive ? (
              <Link
                href={`/room/${report.roomCode}`}
                className={cn(
                  buttonVariants({ variant: "default", size: "default" }),
                )}
              >
                <Tv />
                Live TV Display
              </Link>
            ) : null}
          </div>
        </div>

        <ResultsPodium
          leaderboard={report.leaderboard}
          totalRounds={report.totalRounds}
          tipsyMode={report.tipsyMode}
          showRoundBreakdown
        />
      </div>
    </PublicShell>
  );
}
