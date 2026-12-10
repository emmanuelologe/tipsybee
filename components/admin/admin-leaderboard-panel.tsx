"use client";

import { useState, type FormEvent } from "react";
import { CheckCircle2, SlidersHorizontal, Trophy, Wine } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { formatDrinkAmount } from "@/lib/tipsy";
import { useAdminController } from "./admin-context";

export function AdminLeaderboardPanel() {
  const { state, isSubmitting, submitAction } = useAdminController();
  const [selectedPlayerId, setSelectedPlayerId] = useState<string>(
    state.players[0]?.id ?? "",
  );
  const [pointsDelta, setPointsDelta] = useState<string>("5");
  const [reason, setReason] = useState<string>("");
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const effectivePlayerId =
    selectedPlayerId && state.players.some((p) => p.id === selectedPlayerId)
      ? selectedPlayerId
      : (state.players[0]?.id ?? "");

  const roundNumbers = Array.from(
    { length: Math.max(state.currentRound, state.totalRounds) },
    (_, idx) => idx + 1,
  ).filter((round) =>
    state.players.some((p) => p.pointsByRound[round] !== undefined),
  );

  async function handleAdjustment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const delta = Number(pointsDelta);
    if (
      !effectivePlayerId ||
      !Number.isInteger(delta) ||
      delta === 0 ||
      !reason.trim()
    ) {
      return;
    }

    setSavedNotice(null);
    const res = await submitAction({
      action: "adjust_player_score",
      gamePlayerId: effectivePlayerId,
      pointsDelta: delta,
      reason: reason.trim(),
    });

    if (res.ok) {
      setReason("");
      setSavedNotice("Score adjustment recorded in audit log.");
    }
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-xl">
            <Trophy className="size-5 text-tb-orange" />
            Full Leaderboard
          </CardTitle>
        </CardHeader>

        <CardContent className="space-y-3">
          {state.players.map((player) => (
            <div
              key={player.id}
              className="space-y-2 rounded-2xl border border-border bg-tb-cream/65 p-3.5"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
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
                  <span className="truncate font-display text-base font-extrabold text-tb-navy">
                    {player.displayName}
                  </span>
                  {!player.isActive ? (
                    <Badge variant="outline">Inactive</Badge>
                  ) : null}
                </div>

                <span className="shrink-0 font-display text-xl font-extrabold tabular-nums text-tb-blue">
                  {player.totalScore} pts
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-muted-foreground">
                <span>{player.correctCount} correct</span>
                <span>•</span>
                <span>{player.incorrectCount} missed</span>
                <span>•</span>
                <span>
                  {player.stealsSucceeded} steals won
                  {player.stealsFailed > 0
                    ? ` (${player.stealsFailed} missed)`
                    : ""}
                </span>
                {state.tipsyMode.mode !== "off" ? (
                  <>
                    <span>•</span>
                    <span className="inline-flex items-center gap-1 font-bold text-tb-coral">
                      <Wine className="size-3.5" />
                      {formatDrinkAmount(
                        player.drinksAssigned,
                        state.tipsyMode.mode,
                      )}
                    </span>
                  </>
                ) : null}
              </div>

              {roundNumbers.length > 0 ? (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {roundNumbers.map((r) => (
                    <span
                      key={r}
                      className="rounded-lg bg-white px-2 py-0.5 text-[11px] font-bold text-tb-navy"
                    >
                      R{r}: {player.pointsByRound[r] ?? 0}
                    </span>
                  ))}
                </div>
              ) : null}
            </div>
          ))}
        </CardContent>
      </Card>

      {/* Auditable Manual Score Adjustment */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-lg">
            <SlidersHorizontal className="size-5 text-tb-blue" />
            Manual Score Override
          </CardTitle>
          <CardDescription>
            Every adjustment writes an auditable{" "}
            <code className="text-xs">score_events</code> record with your
            required reason.
          </CardDescription>
        </CardHeader>

        <CardContent>
          <form onSubmit={(e) => void handleAdjustment(e)} className="space-y-3">
            <select
              value={effectivePlayerId}
              onChange={(e) => setSelectedPlayerId(e.target.value)}
              className="h-12 w-full rounded-xl border border-border bg-tb-cream/60 px-3 text-sm font-bold text-tb-navy"
            >
              {state.players.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.displayName} ({p.totalScore} pts)
                </option>
              ))}
            </select>

            <div className="grid grid-cols-[96px_minmax(0,1fr)] gap-2.5 sm:grid-cols-[120px_minmax(0,1fr)]">
              <input
                type="number"
                value={pointsDelta}
                onChange={(e) => setPointsDelta(e.target.value)}
                placeholder="+/- pts"
                className="h-12 rounded-xl border border-border bg-tb-cream/60 px-3 text-center text-base font-extrabold text-tb-navy"
                required
              />
              <input
                type="text"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Required reason (e.g. Judge correction)"
                className="h-12 rounded-xl border border-border bg-tb-cream/60 px-3 text-sm font-semibold text-tb-navy"
                required
              />
            </div>

            {savedNotice ? (
              <div className="flex items-center gap-2 rounded-xl bg-tb-mint/20 p-3 text-xs font-bold text-tb-navy">
                <CheckCircle2 className="size-4" />
                {savedNotice}
              </div>
            ) : null}

            <Button
              type="submit"
              variant="default"
              disabled={
                isSubmitting ||
                !reason.trim() ||
                !Number.isInteger(Number(pointsDelta)) ||
                Number(pointsDelta) === 0
              }
              className="w-full"
            >
              Apply Score Adjustment
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
