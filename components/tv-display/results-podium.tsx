import { Crown, Sparkles, Trophy, Wine } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { PlayerLeaderboardEntry } from "@/lib/game-engine/serializer";
import {
  formatDrinkAmount,
  getMostTipsyPlayers,
  type TipsyModeConfig,
} from "@/lib/tipsy";
import { cn } from "@/lib/utils";

interface ResultsPodiumProps {
  leaderboard: readonly PlayerLeaderboardEntry[];
  totalRounds?: number;
  showRoundBreakdown?: boolean;
  tipsyMode?: TipsyModeConfig;
  className?: string;
}

export function ResultsPodium({
  leaderboard,
  totalRounds = 0,
  showRoundBreakdown = false,
  tipsyMode,
  className,
}: ResultsPodiumProps) {
  const winners = leaderboard.filter((player) => player.rank === 1);
  const topThree = leaderboard.slice(0, 3);
  const isSharedWin = winners.length > 1;
  const showDrinks = Boolean(tipsyMode && tipsyMode.mode !== "off");
  const mostTipsy = showDrinks ? getMostTipsyPlayers(leaderboard) : [];

  const roundNumbers = Array.from(
    new Set(
      leaderboard.flatMap((p) =>
        Object.keys(p.pointsByRound).map((r) => Number(r)),
      ),
    ),
  ).sort((a, b) => a - b);

  const displayRounds =
    roundNumbers.length > 0
      ? roundNumbers
      : Array.from({ length: totalRounds }, (_, idx) => idx + 1);

  return (
    <div className={cn("space-y-6", className)}>
      {/* Winner Celebration Banner */}
      <Card className="overflow-hidden border-2 border-tb-navy bg-tb-yellow tb-card-shadow">
        <CardContent className="p-6 sm:p-8">
          <div className="flex flex-col items-center text-center">
            <div className="flex size-16 items-center justify-center rounded-2xl border-2 border-tb-navy bg-white text-tb-orange shadow-sm">
              <Crown className="size-9" />
            </div>

            <Badge variant="default" className="mt-4">
              <Sparkles className="size-3.5" />
              {isSharedWin ? "Shared Champions" : "Spelling Champion"}
            </Badge>

            <h2 className="mt-3 max-w-full break-words font-display text-3xl font-extrabold tracking-tight text-tb-navy sm:text-5xl">
              {winners.length > 0
                ? winners.map((w) => w.displayName).join(" & ")
                : "Game Complete"}
            </h2>

            {winners[0] ? (
              <p className="mt-2 text-lg font-bold text-tb-navy/85">
                Winning Score: {winners[0].totalScore} points
              </p>
            ) : null}

            {mostTipsy.length > 0 && tipsyMode ? (
              <div className="mt-4 inline-flex flex-wrap items-center justify-center gap-2 rounded-2xl border-2 border-tb-navy bg-tb-coral px-5 py-2.5 text-white shadow-sm">
                <Wine className="size-5 shrink-0" />
                <span className="font-display text-base font-extrabold sm:text-lg">
                  Most Tipsy:{" "}
                  {mostTipsy.map((p) => p.displayName).join(" & ")} —{" "}
                  {formatDrinkAmount(mostTipsy[0].drinksAssigned, tipsyMode.mode)}
                </span>
              </div>
            ) : null}
          </div>

          {/* Top 3 Podium Cards */}
          {topThree.length > 0 ? (
            <div className="mt-8 grid gap-4 md:grid-cols-3">
              {topThree.map((entry) => (
                <div
                  key={entry.id}
                  className={cn(
                    "flex min-w-0 flex-col justify-between rounded-2xl border-2 border-tb-navy bg-white p-5",
                    entry.rank === 1 ? "ring-4 ring-tb-blue/25" : "",
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <Badge
                      variant={
                        entry.rank === 1
                          ? "yellow"
                          : entry.rank === 2
                            ? "blue"
                            : "orange"
                      }
                    >
                      #{entry.rank} Place
                    </Badge>
                    <Trophy
                      className={cn(
                        "size-5",
                        entry.rank === 1
                          ? "text-tb-orange"
                          : entry.rank === 2
                            ? "text-tb-blue"
                            : "text-tb-navy/60",
                      )}
                    />
                  </div>

                  <div className="mt-4">
                    <p className="truncate font-display text-2xl font-extrabold text-tb-navy">
                      {entry.displayName}
                    </p>
                    <p className="mt-1 font-display text-3xl font-extrabold tabular-nums text-tb-blue">
                      {entry.totalScore}{" "}
                      <span className="text-sm font-bold uppercase text-muted-foreground">
                        pts
                      </span>
                    </p>
                  </div>

                  <div className="mt-4 flex flex-wrap gap-2 text-xs font-semibold text-muted-foreground">
                    <span className="rounded-lg bg-tb-cream px-2.5 py-1 text-tb-navy">
                      {entry.correctCount} correct
                    </span>
                    <span className="rounded-lg bg-tb-cream px-2.5 py-1 text-tb-navy">
                      {entry.stealsSucceeded} steal
                      {entry.stealsSucceeded === 1 ? "" : "s"}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          ) : null}
        </CardContent>
      </Card>

      {/* Full Standings Table */}
      <Card className="border-2 border-tb-navy/12 bg-white">
        <CardHeader>
          <CardTitle className="text-xl">Final Standings</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm sm:text-base">
              <thead>
                <tr className="border-b border-border text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  <th className="pb-3 pr-3">Rank</th>
                  <th className="pb-3 px-2">Player</th>
                  <th className="pb-3 px-2 text-right">Score</th>
                  <th className="pb-3 px-2 text-right">Correct</th>
                  <th className="pb-3 px-2 text-right">Missed</th>
                  <th className="pb-3 px-2 text-right">Steals</th>
                  {showDrinks ? (
                    <th className="pb-3 px-2 text-right">Drinks</th>
                  ) : null}
                  {showRoundBreakdown
                    ? displayRounds.map((round) => (
                        <th key={round} className="pb-3 pl-2 text-right">
                          R{round}
                        </th>
                      ))
                    : null}
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70">
                {leaderboard.map((player) => (
                  <tr key={player.id} className="font-semibold">
                    <td className="py-3.5 pr-3">
                      <Badge
                        variant={
                          player.rank === 1
                            ? "yellow"
                            : player.rank === 2
                              ? "blue"
                              : player.rank === 3
                                ? "orange"
                                : "outline"
                        }
                      >
                        #{player.rank}
                      </Badge>
                    </td>
                    <td className="max-w-[200px] py-3.5 px-2 text-tb-navy sm:max-w-xs">
                      <span className="inline-block max-w-full truncate align-bottom">
                        {player.displayName}
                      </span>
                      {!player.isActive ? (
                        <Badge variant="outline" className="ml-2 text-[10px]">
                          Inactive
                        </Badge>
                      ) : null}
                    </td>
                    <td className="py-3.5 px-2 text-right font-display text-lg font-extrabold tabular-nums text-tb-blue">
                      {player.totalScore}
                    </td>
                    <td className="py-3.5 px-2 text-right tabular-nums text-tb-navy">
                      {player.correctCount}
                    </td>
                    <td className="py-3.5 px-2 text-right tabular-nums text-muted-foreground">
                      {player.incorrectCount}
                    </td>
                    <td className="py-3.5 px-2 text-right tabular-nums text-tb-navy">
                      {player.stealsSucceeded}
                      {player.stealsFailed > 0
                        ? ` / ${player.stealsSucceeded + player.stealsFailed}`
                        : ""}
                    </td>
                    {showDrinks && tipsyMode ? (
                      <td className="py-3.5 px-2 text-right font-bold tabular-nums text-tb-coral">
                        {player.drinksAssigned > 0
                          ? formatDrinkAmount(
                              player.drinksAssigned,
                              tipsyMode.mode,
                            )
                          : "0"}
                      </td>
                    ) : null}
                    {showRoundBreakdown
                      ? displayRounds.map((round) => (
                          <td
                            key={round}
                            className="py-3.5 pl-2 text-right tabular-nums text-muted-foreground"
                          >
                            {player.pointsByRound[round] ?? 0}
                          </td>
                        ))
                      : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
