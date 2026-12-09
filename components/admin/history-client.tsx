"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Calendar,
  FlagOff,
  Play,
  Plus,
  Trophy,
  Tv,
  Users,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { GameStatus } from "@/lib/db/schema";
import { cn } from "@/lib/utils";

export interface SerializedGameHistoryItem {
  gameId: string;
  roomCode: string;
  status: GameStatus;
  currentRound: number;
  totalRounds: number;
  playerCount: number;
  winnerNames: string[];
  totalWordsAttempted: number;
  createdAtIso: string;
  completedAtIso: string | null;
}

interface HistoryClientProps {
  initialGames: SerializedGameHistoryItem[];
}

export function HistoryClient({ initialGames }: HistoryClientProps) {
  const router = useRouter();
  const [games, setGames] = useState<SerializedGameHistoryItem[]>(initialGames);
  const [busyCode, setBusyCode] = useState<string | null>(null);
  const [confirmEndCode, setConfirmEndCode] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const activeOrResumable = games.filter(
    (g) => g.status !== "completed" && g.status !== "abandoned",
  );
  const finishedGames = games.filter(
    (g) => g.status === "completed" || g.status === "abandoned",
  );

  async function handleResume(roomCode: string) {
    setBusyCode(roomCode);
    setError(null);
    try {
      const res = await fetch(
        `/api/host/games/${encodeURIComponent(roomCode)}/resume`,
        { method: "POST" },
      );
      if (!res.ok) {
        const data = (await res.json()) as { error?: string };
        setError(data.error ?? "Unable to resume game.");
        return;
      }
      router.push(`/admin/${roomCode}`);
    } finally {
      setBusyCode(null);
    }
  }

  async function handleEndGame(roomCode: string) {
    setBusyCode(roomCode);
    setError(null);
    try {
      const res = await fetch(
        `/api/host/games/${encodeURIComponent(roomCode)}/end`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ finalStatus: "completed" }),
        },
      );
      if (!res.ok) {
        const data = (await res.json()) as { error?: string };
        setError(data.error ?? "Unable to end game.");
        return;
      }

      setConfirmEndCode(null);
      setGames((prev) =>
        prev.map((g) =>
          g.roomCode === roomCode
            ? {
                ...g,
                status: "completed",
                completedAtIso: new Date().toISOString(),
              }
            : g,
        ),
      );
      router.refresh();
    } finally {
      setBusyCode(null);
    }
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-extrabold text-tb-navy sm:text-4xl">
            Game History &amp; Resumable Rooms
          </h1>
          <p className="text-base text-muted-foreground">
            Resume an interrupted game controller, view final results, or close
            unfinished rooms.
          </p>
        </div>

        <Link
          href="/setup"
          className={cn(buttonVariants({ variant: "accent", size: "default" }))}
        >
          <Plus />
          New Game Setup
        </Link>
      </div>

      {error ? (
        <div className="flex items-start gap-2.5 rounded-2xl border-2 border-tb-coral bg-tb-coral/12 p-4 text-sm font-semibold text-tb-navy">
          <AlertTriangle className="mt-0.5 size-5 shrink-0 text-tb-coral" />
          <span>{error}</span>
        </div>
      ) : null}

      {/* Resumable / In-Progress Games */}
      <section className="space-y-4">
        <h2 className="font-display text-2xl font-bold text-tb-navy">
          In Progress &amp; Resumable ({activeOrResumable.length})
        </h2>

        {activeOrResumable.length === 0 ? (
          <Card>
            <CardContent className="p-6 text-sm text-muted-foreground">
              No active or paused games right now.
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-4">
            {activeOrResumable.map((game) => (
              <Card key={game.gameId} className="border-2 border-tb-navy/15">
                <CardHeader className="pb-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="yellow" className="text-sm">
                        Room {game.roomCode}
                      </Badge>
                      <Badge
                        variant={game.status === "paused" ? "orange" : "blue"}
                      >
                        {game.status.toUpperCase()}
                      </Badge>
                    </div>
                    <span className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
                      <Calendar className="size-3.5" />
                      {new Date(game.createdAtIso).toLocaleString()}
                    </span>
                  </div>
                  <CardTitle className="pt-1 text-lg">
                    Round {game.currentRound} of {game.totalRounds} •{" "}
                    {game.playerCount} Players
                  </CardTitle>
                  <CardDescription>
                    {game.totalWordsAttempted} words attempted so far
                  </CardDescription>
                </CardHeader>

                <CardContent className="flex flex-wrap gap-2.5">
                  <Button
                    variant="default"
                    disabled={busyCode === game.roomCode}
                    onClick={() => void handleResume(game.roomCode)}
                  >
                    <Play />
                    {busyCode === game.roomCode
                      ? "Opening..."
                      : "Resume Admin Controller"}
                  </Button>

                  <Link
                    href={`/room/${game.roomCode}`}
                    className={cn(
                      buttonVariants({ variant: "outline", size: "default" }),
                    )}
                  >
                    <Tv />
                    Open TV Display
                  </Link>

                  {confirmEndCode === game.roomCode ? (
                    <div className="flex gap-2">
                      <Button
                        variant="destructive"
                        disabled={busyCode === game.roomCode}
                        onClick={() => void handleEndGame(game.roomCode)}
                      >
                        Confirm End Game
                      </Button>
                      <Button
                        variant="outline"
                        onClick={() => setConfirmEndCode(null)}
                      >
                        Cancel
                      </Button>
                    </div>
                  ) : (
                    <Button
                      variant="outline"
                      onClick={() => setConfirmEndCode(game.roomCode)}
                    >
                      <FlagOff />
                      End Game
                    </Button>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </section>

      {/* Completed Games */}
      <section className="space-y-4">
        <h2 className="font-display text-2xl font-bold text-tb-navy">
          Completed &amp; Archived ({finishedGames.length})
        </h2>

        {finishedGames.length === 0 ? (
          <Card>
            <CardContent className="p-6 text-sm text-muted-foreground">
              No completed games recorded yet.
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {finishedGames.map((game) => (
              <Card key={game.gameId}>
                <CardHeader className="pb-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Badge variant="outline">Room {game.roomCode}</Badge>
                    <Badge
                      variant={
                        game.status === "completed" ? "mint" : "coral"
                      }
                    >
                      {game.status.toUpperCase()}
                    </Badge>
                  </div>
                  <CardTitle className="pt-2 text-lg">
                    {game.winnerNames.length > 0
                      ? `Winner: ${game.winnerNames.join(" & ")}`
                      : "Game Closed"}
                  </CardTitle>
                  <CardDescription className="flex flex-wrap items-center gap-3">
                    <span className="inline-flex items-center gap-1">
                      <Users className="size-3.5" />
                      {game.playerCount} players
                    </span>
                    <span>
                      {game.totalWordsAttempted} words • {game.totalRounds}{" "}
                      rounds
                    </span>
                  </CardDescription>
                </CardHeader>

                <CardContent className="flex flex-wrap items-center justify-between gap-3">
                  <span className="text-xs text-muted-foreground">
                    {new Date(game.createdAtIso).toLocaleDateString()}
                  </span>
                  <Link
                    href={`/results/${game.gameId}`}
                    className={cn(
                      buttonVariants({ variant: "secondary", size: "default" }),
                    )}
                  >
                    <Trophy />
                    View Results
                  </Link>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
