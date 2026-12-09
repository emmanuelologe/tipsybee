import { Trophy } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { PlayerLeaderboardEntry } from "@/lib/game-engine/serializer";
import { cn } from "@/lib/utils";

interface CompactLeaderboardProps {
  players: readonly PlayerLeaderboardEntry[];
  currentPlayerId?: string | null;
  className?: string;
}

const RANK_BADGE_STYLES: Record<number, "yellow" | "blue" | "orange" | "outline"> = {
  1: "yellow",
  2: "blue",
  3: "orange",
};

export function CompactLeaderboard({
  players,
  currentPlayerId,
  className,
}: CompactLeaderboardProps) {
  return (
    <Card className={cn("border-2 border-tb-navy/12 bg-white", className)}>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2.5 text-lg">
          <div className="flex size-9 items-center justify-center rounded-xl bg-tb-yellow text-tb-navy">
            <Trophy className="size-5" />
          </div>
          Top 3 Leaders
        </CardTitle>
      </CardHeader>

      <CardContent className="space-y-3">
        {players.length === 0 ? (
          <p className="text-sm text-muted-foreground">No scores yet.</p>
        ) : (
          players.slice(0, 3).map((player) => {
            const isCurrent = player.id === currentPlayerId;
            const badgeVariant = RANK_BADGE_STYLES[player.rank] ?? "outline";

            return (
              <div
                key={player.id}
                className={cn(
                  "flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 transition-colors",
                  isCurrent
                    ? "border-tb-blue bg-tb-blue/8"
                    : "border-border bg-tb-cream/65",
                )}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <Badge variant={badgeVariant} className="shrink-0">
                    #{player.rank}
                  </Badge>
                  <div className="min-w-0">
                    <p className="truncate font-display text-lg font-bold text-tb-navy">
                      {player.displayName}
                    </p>
                    {!player.isActive ? (
                      <p className="text-xs font-medium text-muted-foreground">
                        Inactive
                      </p>
                    ) : null}
                  </div>
                </div>

                <div className="text-right">
                  <span className="font-display text-2xl font-extrabold tabular-nums text-tb-navy">
                    {player.totalScore}
                  </span>
                  <span className="ml-1 text-xs font-bold uppercase text-muted-foreground">
                    pts
                  </span>
                </div>
              </div>
            );
          })
        )}
      </CardContent>
    </Card>
  );
}
