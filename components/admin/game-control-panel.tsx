"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Check,
  Crown,
  Eye,
  FastForward,
  Lightbulb,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  SkipForward,
  Sparkles,
  Timer,
  Trophy,
  Tv,
  Volume2,
  Wine,
  X,
  Zap,
} from "lucide-react";

import { CountdownTimer } from "@/components/tv-display/countdown-timer";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { formatDrinkAmount } from "@/lib/tipsy";
import { cn } from "@/lib/utils";
import { useAdminController } from "./admin-context";

export function GameControlPanel() {
  const { state, isSubmitting, pendingAction, clockOffsetMs, submitAction } =
    useAdminController();

  const [selectedVolunteerId, setSelectedVolunteerId] = useState<string>("");
  const [selectedDrinkTargetId, setSelectedDrinkTargetId] =
    useState<string>("");

  const effectiveVolunteerId =
    selectedVolunteerId &&
    state.eligibleStealVolunteers.some((v) => v.id === selectedVolunteerId)
      ? selectedVolunteerId
      : (state.eligibleStealVolunteers[0]?.id ?? "");

  const activeDrinkTargets = state.players.filter((p) => p.isActive);
  const effectiveDrinkTargetId =
    selectedDrinkTargetId &&
    activeDrinkTargets.some((p) => p.id === selectedDrinkTargetId)
      ? selectedDrinkTargetId
      : (activeDrinkTargets.find((p) => p.id !== state.currentSteal?.volunteerPlayerId)
          ?.id ??
        activeDrinkTargets[0]?.id ??
        "");

  // Keep local volunteer / drink target selections clean when phases change.
  useEffect(() => {
    if (state.phase !== "steal_window" && selectedVolunteerId) {
      const timer = setTimeout(() => setSelectedVolunteerId(""), 0);
      return () => clearTimeout(timer);
    }
    if (state.phase !== "steal_judged" && selectedDrinkTargetId) {
      const timer = setTimeout(() => setSelectedDrinkTargetId(""), 0);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [selectedDrinkTargetId, selectedVolunteerId, state.phase]);

  const isPaused = state.status === "paused";
  const turn = state.currentTurn;
  const hasActiveTimer =
    state.phase === "turn_active" || state.phase === "steal_active";

  return (
    <div className="space-y-4">
      {/* Pause / Resume Bar (available anytime during active or paused game) */}
      {state.status === "active" || state.status === "paused" ? (
        <div className="flex gap-2.5">
          {isPaused ? (
            <Button
              variant="success"
              size="lg"
              disabled={isSubmitting}
              onClick={() => void submitAction({ action: "resume_game" })}
              className="flex-1"
            >
              <Play />
              Resume Game
            </Button>
          ) : (
            <Button
              variant="outline"
              size="default"
              disabled={isSubmitting}
              onClick={() => void submitAction({ action: "pause_game" })}
              className="flex-1"
            >
              <Pause />
              Pause Game
            </Button>
          )}

          <Link
            href={`/room/${state.roomCode}`}
            target="_blank"
            className={cn(
              buttonVariants({ variant: "outline", size: "default" }),
            )}
          >
            <Tv />
            TV
          </Link>
        </div>
      ) : null}

      {/* Lobby */}
      {state.phase === "lobby" ? (
        <Card className="border-2 border-tb-navy bg-tb-yellow">
          <CardHeader>
            <Badge variant="default" className="w-fit">
              Room {state.roomCode} Ready
            </Badge>
            <CardTitle className="pt-1 text-2xl">
              Lobby ({state.players.length} Players)
            </CardTitle>
            <CardDescription className="font-medium text-tb-navy/85">
              Make sure the TV display is open on{" "}
              <strong>/room/{state.roomCode}</strong> and audio is enabled, then
              start Round 1.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <Button
              variant="default"
              size="lg"
              disabled={isSubmitting || isPaused}
              onClick={() => void submitAction({ action: "start_game" })}
              className="w-full"
            >
              {pendingAction === "start_game" ? (
                <Loader2 className="animate-spin" />
              ) : (
                <Play />
              )}
              Start Game (Round 1)
            </Button>

            <Link
              href={`/room/${state.roomCode}`}
              target="_blank"
              className={cn(
                buttonVariants({ variant: "outline", size: "default" }),
                "w-full",
              )}
            >
              <Tv />
              Open Public TV Display
            </Link>
          </CardContent>
        </Card>
      ) : null}

      {/* Player Announcement */}
      {state.phase === "player_announcement" ? (
        <Card className="border-2 border-tb-navy bg-tb-yellow">
          <CardHeader>
            <Badge variant="blue" className="w-fit">
              {state.tieBreaker.active
                ? "Sudden-Death Tie-Breaker"
                : `Round ${state.currentRound} of ${state.totalRounds}`}
            </Badge>
            <CardTitle className="break-words pt-1 text-3xl">
              {state.currentPlayer?.displayName ?? "Next Player"}
            </CardTitle>
            <CardDescription className="font-semibold text-tb-navy/85">
              TV is announcing this player. Draw and pronounce their word when
              ready.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button
              variant="default"
              size="lg"
              disabled={isSubmitting || isPaused}
              onClick={() => void submitAction({ action: "begin_turn" })}
              className="w-full"
            >
              {pendingAction === "begin_turn" ? (
                <Loader2 className="animate-spin" />
              ) : (
                <Volume2 />
              )}
              Begin Turn &amp; Pronounce Word
            </Button>
          </CardContent>
        </Card>
      ) : null}

      {/* Active Word Card (Admin-Only Full Details) */}
      {turn ? (
        <Card className="border-2 border-tb-navy bg-white">
          <CardHeader className="border-b border-border bg-tb-cream/70 pb-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <Badge
                  variant={
                    turn.difficulty === "easy"
                      ? "mint"
                      : turn.difficulty === "medium"
                        ? "yellow"
                        : "coral"
                  }
                >
                  {turn.difficulty.toUpperCase()}
                </Badge>
                {turn.category ? (
                  <Badge variant="lavender">{turn.category}</Badge>
                ) : null}
              </div>

              <Badge variant={turn.isWordRevealed ? "mint" : "outline"}>
                {turn.isWordRevealed ? "Revealed on TV" : "Hidden on TV"}
              </Badge>
            </div>

            <div className="pt-2">
              <p className="text-[11px] font-extrabold uppercase tracking-widest text-tb-blue">
                Admin-Only Spelling
              </p>
              <p className="font-display text-3xl font-extrabold tracking-wide text-tb-navy break-words">
                {turn.spelling}
              </p>
            </div>
          </CardHeader>

          <CardContent className="space-y-3 pt-4 text-sm">
            <div>
              <p className="text-xs font-bold uppercase text-muted-foreground">
                Definition (read aloud anytime — does not count as a hint)
              </p>
              <p className="font-semibold text-tb-navy">{turn.definition}</p>
            </div>

            {turn.exampleSentence ? (
              <div>
                <p className="text-xs font-bold uppercase text-muted-foreground">
                  Example Sentence
                </p>
                <p className="italic text-tb-navy/85">{turn.exampleSentence}</p>
              </div>
            ) : null}

            <div className="grid gap-2 rounded-xl bg-tb-cream p-3 text-xs">
              <div>
                <span className="font-extrabold text-tb-navy">Hint 1: </span>
                <span className="text-tb-navy/90">{turn.hintOne}</span>
              </div>
              <div>
                <span className="font-extrabold text-tb-navy">Hint 2: </span>
                <span className="text-tb-navy/90">{turn.hintTwo}</span>
              </div>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {/* Live Countdown Timer (when active) */}
      {hasActiveTimer ? (
        <CountdownTimer
          startedAt={state.timer.startedAt}
          endsAt={state.timer.endsAt}
          remainingSeconds={state.timer.remainingSeconds}
          isPaused={isPaused}
          isExpired={state.timer.isExpired}
          clockOffsetMs={clockOffsetMs}
          label={
            state.phase === "steal_window"
              ? "Volunteer Window"
              : state.phase === "steal_active"
                ? "Steal Timer"
                : "Turn Timer"
          }
          accent={state.phase === "turn_active" ? "blue" : "orange"}
        />
      ) : null}

      {/* Turn Ready & Turn Active Controls */}
      {turn && (state.phase === "turn_ready" || state.phase === "turn_active") ? (
        <Card>
          <CardContent className="space-y-4 p-4">
            <div className="grid grid-cols-2 gap-2.5">
              <Button
                variant="outline"
                disabled={isSubmitting || isPaused}
                onClick={() =>
                  void submitAction({ action: "replay_pronunciation" })
                }
                className="min-w-0 px-2.5 text-sm sm:px-5 sm:text-base"
              >
                <Volume2 />
                <span className="truncate">
                  Replay ({turn.pronunciationCount})
                </span>
              </Button>

              {state.phase === "turn_ready" ? (
                <Button
                  variant="default"
                  disabled={isSubmitting || isPaused}
                  onClick={() =>
                    void submitAction({ action: "start_turn_timer" })
                  }
                  className="min-w-0 px-2.5 text-sm sm:px-5 sm:text-base"
                >
                  {pendingAction === "start_turn_timer" ? (
                    <Loader2 className="animate-spin" />
                  ) : (
                    <Timer />
                  )}
                  <span className="truncate">
                    Start ({state.settings.turn_timer}s)
                  </span>
                </Button>
              ) : (
                <Button
                  variant="secondary"
                  disabled={isSubmitting || isPaused}
                  onClick={() => void submitAction({ action: "skip_word" })}
                  className="min-w-0 px-2.5 text-sm sm:px-5 sm:text-base"
                >
                  <FastForward />
                  <span className="truncate">Skip Word</span>
                </Button>
              )}
            </div>

            {/* Hints */}
            <div className="grid grid-cols-2 gap-2.5">
              <Button
                variant="outline"
                disabled={isSubmitting || isPaused || turn.hintsUsed >= 1}
                onClick={() =>
                  void submitAction({ action: "reveal_hint", hintNumber: 1 })
                }
                className="min-w-0 px-2.5 text-sm sm:px-5 sm:text-base"
              >
                <Lightbulb />
                <span className="truncate">
                  {turn.hintsUsed >= 1 ? "Hint 1 Shown" : "Hint 1 (75%)"}
                </span>
              </Button>

              <Button
                variant="outline"
                disabled={isSubmitting || isPaused || turn.hintsUsed !== 1}
                onClick={() =>
                  void submitAction({ action: "reveal_hint", hintNumber: 2 })
                }
                className="min-w-0 px-2.5 text-sm sm:px-5 sm:text-base"
              >
                <Lightbulb />
                <span className="truncate">
                  {turn.hintsUsed >= 2 ? "Hint 2 Shown" : "Hint 2 (50%)"}
                </span>
              </Button>
            </div>

            {/* Large One-Hand Judging Buttons */}
            <div className="grid grid-cols-2 gap-3 pt-1">
              <Button
                variant="success"
                size="lg"
                disabled={isSubmitting || isPaused}
                onClick={() =>
                  void submitAction({ action: "judge_turn", result: "correct" })
                }
                className="h-14 min-w-0 px-3 text-base font-extrabold sm:px-7 sm:text-lg"
              >
                {pendingAction === "judge_turn" ? (
                  <Loader2 className="animate-spin" />
                ) : (
                  <Check />
                )}
                Correct
              </Button>

              <Button
                variant="destructive"
                size="lg"
                disabled={isSubmitting || isPaused}
                onClick={() =>
                  void submitAction({
                    action: "judge_turn",
                    result: "incorrect",
                  })
                }
                className="h-14 min-w-0 px-3 text-base font-extrabold sm:px-7 sm:text-lg"
              >
                {pendingAction === "judge_turn" ? (
                  <Loader2 className="animate-spin" />
                ) : (
                  <X />
                )}
                Incorrect
              </Button>
            </div>

            {state.phase === "turn_ready" ? (
              <div className="grid grid-cols-2 gap-2.5">
                <Button
                  variant="outline"
                  disabled={isSubmitting || isPaused}
                  onClick={() => void submitAction({ action: "skip_word" })}
                  className="min-w-0 px-2.5 text-sm sm:px-5 sm:text-base"
                >
                  <FastForward />
                  Skip Word
                </Button>
                <Button
                  variant="outline"
                  disabled={isSubmitting || isPaused || !state.canUndo}
                  onClick={() =>
                    void submitAction({ action: "undo_last_action" })
                  }
                  className="min-w-0 px-2.5 text-sm sm:px-5 sm:text-base"
                >
                  <RotateCcw />
                  Undo
                </Button>
              </div>
            ) : null}
          </CardContent>
        </Card>
      ) : null}

      {/* Turn Judged -> Correct: Reveal Gate; Miss/Timeout: Drink Callout + Open Steal / No Steal */}
      {turn && state.phase === "turn_judged" ? (
        turn.answerResult === "correct" ? (
          <Card className="border-2 border-tb-mint bg-tb-mint/20">
            <CardHeader className="pb-3">
              <CardTitle className="text-xl">
                Correct! (+{turn.pointsAwarded} pts)
              </CardTitle>
              <CardDescription className="font-semibold text-tb-navy/85">
                Spelling is still hidden on the TV until you click Reveal Word.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <Button
                variant="accent"
                size="lg"
                disabled={isSubmitting || isPaused}
                onClick={() => void submitAction({ action: "reveal_word" })}
                className="w-full"
              >
                {pendingAction === "reveal_word" ? (
                  <Loader2 className="animate-spin" />
                ) : (
                  <Eye />
                )}
                Reveal Word on TV
              </Button>

              <Button
                variant="outline"
                disabled={isSubmitting || isPaused || !state.canUndo}
                onClick={() =>
                  void submitAction({ action: "undo_last_action" })
                }
                className="w-full"
              >
                <RotateCcw />
                Undo Last Judgment
              </Button>
            </CardContent>
          </Card>
        ) : (
          <Card className="border-2 border-tb-coral bg-tb-coral/10">
            <CardHeader className="pb-3">
              <Badge variant="coral" className="w-fit">
                {turn.answerResult === "timeout" ? "Time's Up" : "Missed Word"}
              </Badge>
              <CardTitle className="pt-1 text-xl">
                {state.currentPlayer?.displayName} missed this word
              </CardTitle>
              {state.activeDrinkCallout?.kind === "turn_miss" ? (
                <div className="mt-2 flex items-center gap-2 rounded-xl border-2 border-tb-navy bg-tb-yellow px-3.5 py-2.5 text-sm font-extrabold text-tb-navy">
                  <Wine className="size-4 shrink-0 text-tb-coral" />
                  <span>{state.activeDrinkCallout.headline}</span>
                </div>
              ) : null}
              <CardDescription className="pt-1 font-medium text-tb-navy/80">
                Let the room react and drink, then open stealing or skip steal.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {state.eligibleStealVolunteers.length > 0 ? (
                <>
                  <Button
                    variant="destructive"
                    size="lg"
                    disabled={isSubmitting || isPaused}
                    onClick={() =>
                      void submitAction({ action: "open_steal_window" })
                    }
                    className="h-14 w-full text-lg font-extrabold"
                  >
                    {pendingAction === "open_steal_window" ? (
                      <Loader2 className="animate-spin" />
                    ) : (
                      <Zap />
                    )}
                    Open Steal
                  </Button>

                  <div className="grid grid-cols-2 gap-2.5">
                    <Button
                      variant="outline"
                      disabled={isSubmitting || isPaused}
                      onClick={() => void submitAction({ action: "skip_steal" })}
                      className="min-w-0 px-2.5 text-sm sm:px-5 sm:text-base"
                    >
                      <SkipForward />
                      <span className="truncate">No Steal</span>
                    </Button>
                    <Button
                      variant="outline"
                      disabled={isSubmitting || isPaused || !state.canUndo}
                      onClick={() =>
                        void submitAction({ action: "undo_last_action" })
                      }
                      className="min-w-0 px-2.5 text-sm sm:px-5 sm:text-base"
                    >
                      <RotateCcw />
                      <span className="truncate">Undo Miss</span>
                    </Button>
                  </div>
                </>
              ) : (
                <>
                  <Button
                    variant="accent"
                    size="lg"
                    disabled={isSubmitting || isPaused}
                    onClick={() =>
                      void submitAction({ action: "reveal_word" })
                    }
                    className="w-full"
                  >
                    {pendingAction === "reveal_word" ? (
                      <Loader2 className="animate-spin" />
                    ) : (
                      <Eye />
                    )}
                    Reveal Word on TV
                  </Button>
                  <Button
                    variant="outline"
                    disabled={isSubmitting || isPaused || !state.canUndo}
                    onClick={() =>
                      void submitAction({ action: "undo_last_action" })
                    }
                    className="w-full"
                  >
                    <RotateCcw />
                    Undo Miss
                  </Button>
                </>
              )}
            </CardContent>
          </Card>
        )
      ) : null}

      {/* Steal Window (Untimed Pulsing Red TV Alert Active) */}
      {state.phase === "steal_window" ? (
        <Card className="border-2 border-[#EF4444] bg-white">
          <CardHeader className="pb-3">
            <Badge variant="coral" className="w-fit animate-pulse">
              <Zap className="size-3.5" />
              STEAL OPEN ON TV (Untimed)
            </Badge>
            <CardTitle className="pt-1 text-xl">Select a Volunteer</CardTitle>
            <CardDescription>
              TV stays pulsing red until you select a stealer or tap No One
              Took It.
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-4">
            <select
              value={effectiveVolunteerId}
              onChange={(e) => setSelectedVolunteerId(e.target.value)}
              className="h-12 w-full rounded-xl border-2 border-border bg-tb-cream/60 px-4 text-base font-bold text-tb-navy"
            >
              {state.eligibleStealVolunteers.map((player) => (
                <option key={player.id} value={player.id}>
                  {player.displayName} ({player.totalScore} pts)
                </option>
              ))}
            </select>

            <Button
              variant="default"
              size="lg"
              disabled={isSubmitting || isPaused || !effectiveVolunteerId}
              onClick={() =>
                void submitAction({
                  action: "select_steal_volunteer",
                  volunteerPlayerId: effectiveVolunteerId,
                })
              }
              className="w-full"
            >
              {pendingAction === "select_steal_volunteer" ? (
                <Loader2 className="animate-spin" />
              ) : (
                <Timer />
              )}
              Start Steal Timer ({state.settings.steal_timer}s)
            </Button>

            <div className="grid grid-cols-2 gap-2.5">
              <Button
                variant="outline"
                disabled={isSubmitting || isPaused}
                onClick={() => void submitAction({ action: "skip_steal" })}
                className="min-w-0 px-2.5 text-sm sm:px-5 sm:text-base"
              >
                <SkipForward />
                <span className="truncate">No One Took It</span>
              </Button>
              <Button
                variant="outline"
                disabled={isSubmitting || isPaused || !state.canUndo}
                onClick={() =>
                  void submitAction({ action: "undo_last_action" })
                }
                className="min-w-0 px-2.5 text-sm sm:px-5 sm:text-base"
              >
                <RotateCcw />
                <span className="truncate">Close Steal</span>
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {/* Steal Active */}
      {state.phase === "steal_active" ? (
        <Card className="border-2 border-tb-blue bg-white">
          <CardHeader className="pb-3">
            <Badge variant="blue" className="w-fit">
              Steal Attempt Active
            </Badge>
            <CardTitle className="break-words pt-1 text-2xl">
              {state.currentSteal?.volunteerPlayerName ?? "Stealer"}
            </CardTitle>
          </CardHeader>

          <CardContent className="space-y-3">
            <Button
              variant="outline"
              disabled={isSubmitting || isPaused}
              onClick={() =>
                void submitAction({ action: "replay_pronunciation" })
              }
              className="w-full"
            >
              <Volume2 />
              Replay Pronunciation ({turn?.pronunciationCount ?? 1})
            </Button>

            <div className="grid grid-cols-2 gap-3">
              <Button
                variant="success"
                size="lg"
                disabled={isSubmitting || isPaused}
                onClick={() =>
                  void submitAction({
                    action: "judge_steal",
                    result: "correct",
                  })
                }
                className="h-14 min-w-0 px-3 text-base font-extrabold sm:px-7 sm:text-lg"
              >
                {pendingAction === "judge_steal" ? (
                  <Loader2 className="animate-spin" />
                ) : (
                  <Check />
                )}
                Steal Correct
              </Button>

              <Button
                variant="destructive"
                size="lg"
                disabled={isSubmitting || isPaused}
                onClick={() =>
                  void submitAction({
                    action: "judge_steal",
                    result: "incorrect",
                  })
                }
                className="h-14 min-w-0 px-3 text-base font-extrabold sm:px-7 sm:text-lg"
              >
                {pendingAction === "judge_steal" ? (
                  <Loader2 className="animate-spin" />
                ) : (
                  <X />
                )}
                Steal Failed
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {/* Steal Judged -> Drink Callout / Assign Drink + Reveal Word Gate */}
      {state.phase === "steal_judged" ? (
        <Card className="border-2 border-tb-navy bg-white">
          <CardHeader className="pb-3">
            <CardTitle className="text-xl">
              {state.currentSteal?.status === "completed" &&
              state.currentSteal.result === "correct"
                ? `Steal Won! (+${state.currentSteal.pointsAwarded} pts to ${state.currentSteal.volunteerPlayerName})`
                : state.currentSteal?.status === "no_volunteer"
                  ? "No Steal Attempted"
                  : "Steal Unsuccessful"}
            </CardTitle>
            {state.activeDrinkCallout ? (
              <div className="mt-2 flex items-center gap-2 rounded-xl border-2 border-tb-navy bg-tb-yellow px-3.5 py-2.5 text-sm font-extrabold text-tb-navy">
                <Wine className="size-4 shrink-0 text-tb-coral" />
                <span>{state.activeDrinkCallout.headline}</span>
              </div>
            ) : null}
            <CardDescription className="pt-1">
              Reveal the word on the TV before advancing to the next turn.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {state.currentSteal?.status === "completed" &&
            state.currentSteal.result === "correct" &&
            state.tipsyMode.mode !== "off" &&
            state.tipsyMode.successfulStealAssign > 0 &&
            !state.currentSteal.drinkAssignedToPlayerId &&
            !state.currentSteal.drinkAssignmentSkipped ? (
              <div className="space-y-3 rounded-2xl border-2 border-tb-orange bg-tb-yellow/25 p-3.5">
                <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-tb-navy">
                  <Wine className="size-4 text-tb-coral" />
                  Assign Steal Drink (
                  {formatDrinkAmount(
                    state.tipsyMode.successfulStealAssign,
                    state.tipsyMode.mode,
                  )}
                  )
                </div>

                <select
                  value={effectiveDrinkTargetId}
                  onChange={(e) => setSelectedDrinkTargetId(e.target.value)}
                  className="h-12 w-full rounded-xl border border-border bg-white px-3 text-sm font-bold text-tb-navy"
                >
                  {activeDrinkTargets.map((player) => (
                    <option key={player.id} value={player.id}>
                      {player.displayName} (
                      {formatDrinkAmount(
                        player.drinksAssigned,
                        state.tipsyMode.mode,
                      )}
                      )
                    </option>
                  ))}
                </select>

                <div className="grid grid-cols-2 gap-2.5">
                  <Button
                    variant="default"
                    disabled={isSubmitting || isPaused || !effectiveDrinkTargetId}
                    onClick={() =>
                      void submitAction({
                        action: "assign_steal_drink",
                        targetPlayerId: effectiveDrinkTargetId,
                      })
                    }
                    className="min-w-0 px-2.5 text-sm sm:px-4 sm:text-base"
                  >
                    {pendingAction === "assign_steal_drink" ? (
                      <Loader2 className="animate-spin" />
                    ) : (
                      <Wine />
                    )}
                    <span className="truncate">
                      Assign{" "}
                      {formatDrinkAmount(
                        state.tipsyMode.successfulStealAssign,
                        state.tipsyMode.mode,
                      )}
                    </span>
                  </Button>

                  <Button
                    variant="outline"
                    disabled={isSubmitting || isPaused}
                    onClick={() =>
                      void submitAction({
                        action: "assign_steal_drink",
                        targetPlayerId: null,
                      })
                    }
                    className="min-w-0 px-2.5 text-sm sm:px-4 sm:text-base"
                  >
                    <span className="truncate">Skip Drink</span>
                  </Button>
                </div>
              </div>
            ) : null}

            <Button
              variant="accent"
              size="lg"
              disabled={isSubmitting || isPaused}
              onClick={() => void submitAction({ action: "reveal_word" })}
              className="w-full"
            >
              {pendingAction === "reveal_word" ? (
                <Loader2 className="animate-spin" />
              ) : (
                <Eye />
              )}
              Reveal Word on TV
            </Button>

            <Button
              variant="outline"
              disabled={isSubmitting || isPaused || !state.canUndo}
              onClick={() => void submitAction({ action: "undo_last_action" })}
              className="w-full"
            >
              <RotateCcw />
              Undo Steal Judgment
            </Button>
          </CardContent>
        </Card>
      ) : null}

      {/* Word Revealed -> Advance After Turn */}
      {state.phase === "word_revealed" ? (
        <Card className="border-2 border-tb-blue bg-white">
          <CardHeader className="pb-3">
            <CardTitle className="text-xl">Word Revealed on TV</CardTitle>
            <CardDescription>
              Advance when players are ready for the next turn or round summary.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button
              variant="default"
              size="lg"
              disabled={isSubmitting || isPaused}
              onClick={() =>
                void submitAction({ action: "advance_after_turn" })
              }
              className="w-full"
            >
              {pendingAction === "advance_after_turn" ? (
                <Loader2 className="animate-spin" />
              ) : (
                <ArrowRight />
              )}
              Next Turn / Round Results
            </Button>
          </CardContent>
        </Card>
      ) : null}

      {/* Round Results -> Advance to Next Round */}
      {state.phase === "round_results" ? (
        <Card className="border-2 border-tb-navy bg-tb-yellow">
          <CardHeader className="pb-3">
            <CardTitle className="text-2xl">
              Round {state.currentRound} Complete!
            </CardTitle>
            <CardDescription className="font-semibold text-tb-navy/85">
              TV is showing full round standings.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button
              variant="default"
              size="lg"
              disabled={isSubmitting || isPaused}
              onClick={() =>
                void submitAction({ action: "advance_to_next_round" })
              }
              className="w-full"
            >
              {pendingAction === "advance_to_next_round" ? (
                <Loader2 className="animate-spin" />
              ) : (
                <Sparkles />
              )}
              {state.currentRound < state.totalRounds
                ? `Start Round ${state.currentRound + 1}`
                : "Finish & Check Final Standings"}
            </Button>
          </CardContent>
        </Card>
      ) : null}

      {/* Tie-Breaker */}
      {state.phase === "tie_breaker" ? (
        <Card className="border-2 border-tb-navy bg-tb-lavender text-white">
          <CardHeader className="pb-3">
            <Badge variant="yellow" className="w-fit">
              1st Place Tie
            </Badge>
            <CardTitle className="break-words pt-1 text-2xl text-white">
              {state.tieBreaker.playerNames.join(" & ")} are tied!
            </CardTitle>
            <CardDescription className="text-white/90">
              Start a sudden-death tie-breaker round or crown shared winners.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <Button
              variant="secondary"
              size="lg"
              disabled={isSubmitting || isPaused}
              onClick={() =>
                void submitAction({
                  action: "resolve_tie_breaker",
                  decision: "sudden_death",
                })
              }
              className="w-full"
            >
              {pendingAction === "resolve_tie_breaker" ? (
                <Loader2 className="animate-spin" />
              ) : (
                <Zap />
              )}
              Start Sudden-Death Round
            </Button>

            <Button
              variant="outline"
              size="lg"
              disabled={isSubmitting || isPaused}
              onClick={() =>
                void submitAction({
                  action: "resolve_tie_breaker",
                  decision: "shared_winner",
                })
              }
              className="w-full"
            >
              {pendingAction === "resolve_tie_breaker" ? (
                <Loader2 className="animate-spin" />
              ) : (
                <Crown />
              )}
              Declare Shared Winner
            </Button>
          </CardContent>
        </Card>
      ) : null}

      {/* Final Results */}
      {state.phase === "final_results" ? (
        <Card className="border-2 border-tb-navy bg-tb-mint/30">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-2xl">
              <Trophy className="size-6 text-tb-orange" />
              Game Finished!
            </CardTitle>
            <CardDescription className="font-semibold text-tb-navy/85">
              Leader: {state.currentLeader?.displayName ?? "—"} (
              {state.currentLeader?.totalScore ?? 0} pts)
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <Link
              href={`/results/${state.gameId}`}
              className={cn(
                buttonVariants({ variant: "default", size: "lg" }),
                "w-full",
              )}
            >
              <Trophy />
              Open Full Results Page
            </Link>
            <Link
              href="/history"
              className={cn(
                buttonVariants({ variant: "outline", size: "default" }),
                "w-full",
              )}
            >
              View Game History
            </Link>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
