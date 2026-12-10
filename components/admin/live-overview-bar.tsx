import { BookOpen, CheckCircle2, Clock, Crown, User } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import type { AdminGameState } from "@/lib/game-engine/serializer";

interface LiveOverviewBarProps {
  state: AdminGameState;
}

function formatPhaseLabel(phase: AdminGameState["phase"]): string {
  return phase.replace(/_/g, " ");
}

export function LiveOverviewBar({ state }: LiveOverviewBarProps) {
  const playersById = new Map(state.players.map((p) => [p.id, p.displayName]));
  const completedNames = state.completedPlayerIdsThisRound
    .map((id) => playersById.get(id))
    .filter((n): n is string => Boolean(n));
  const waitingNames = state.waitingPlayerIdsThisRound
    .map((id) => playersById.get(id))
    .filter((n): n is string => Boolean(n));

  return (
    <Card className="border-2 border-tb-navy/15 bg-white">
      <CardContent className="space-y-3 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge variant="yellow">
              {state.tieBreaker.active
                ? "Tie-Breaker"
                : state.currentRound > 0
                  ? `Round ${state.currentRound} / ${state.totalRounds}`
                  : `Lobby • ${state.totalRounds} Rounds`}
            </Badge>
            <Badge variant="blue" className="capitalize">
              {formatPhaseLabel(state.phase)}
            </Badge>
          </div>

          <Badge variant="outline" className="gap-1">
            <BookOpen className="size-3.5 text-tb-orange" />
            {state.remainingWordsCount} words left
          </Badge>
        </div>

        <div className="grid grid-cols-2 gap-2.5 text-xs">
          <div className="min-w-0 rounded-xl bg-tb-cream/80 p-2.5">
            <div className="flex items-center gap-1.5 font-bold uppercase tracking-wider text-muted-foreground">
              <User className="size-3.5 shrink-0 text-tb-blue" />
              <span className="truncate">Current Player</span>
            </div>
            <p className="mt-1 truncate font-display text-sm font-extrabold text-tb-navy">
              {state.currentPlayer?.displayName ?? "—"}
            </p>
          </div>

          <div className="min-w-0 rounded-xl bg-tb-cream/80 p-2.5">
            <div className="flex items-center gap-1.5 font-bold uppercase tracking-wider text-muted-foreground">
              <Crown className="size-3.5 shrink-0 text-tb-orange" />
              <span className="truncate">Leader</span>
            </div>
            <p className="mt-1 truncate font-display text-sm font-extrabold text-tb-navy">
              {state.currentLeader
                ? `${state.currentLeader.displayName} (${state.currentLeader.totalScore} pts)`
                : "—"}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5 text-[11px] font-semibold">
          <div className="flex min-w-0 items-start gap-1.5 rounded-xl border border-border px-2.5 py-2 text-tb-navy">
            <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-tb-mint" />
            <span className="min-w-0 truncate">
              Done ({completedNames.length}):{" "}
              {completedNames.length > 0 ? completedNames.join(", ") : "None"}
            </span>
          </div>

          <div className="flex min-w-0 items-start gap-1.5 rounded-xl border border-border px-2.5 py-2 text-tb-navy">
            <Clock className="mt-0.5 size-3.5 shrink-0 text-tb-orange" />
            <span className="min-w-0 truncate">
              Waiting ({waitingNames.length}):{" "}
              {waitingNames.length > 0 ? waitingNames.join(", ") : "None"}
            </span>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
