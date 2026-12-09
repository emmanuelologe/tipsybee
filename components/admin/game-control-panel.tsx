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
  Pause,
  Play,
  RotateCcw,
  SkipForward,
  Sparkles,
  Timer,
  Trophy,
  Tv,
  Volume2,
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
import { cn } from "@/lib/utils";
import { useAdminController } from "./admin-context";

export function GameControlPanel() {
  const { state, isSubmitting, clockOffsetMs, submitAction } =
    useAdminController();

  const [selectedVolunteerId, setSelectedVolunteerId] = useState<string>("");

  const effectiveVolunteerId =
    selectedVolunteerId &&
    state.eligibleStealVolunteers.some((v) => v.id === selectedVolunteerId)
      ? selectedVolunteerId
      : (state.eligibleStealVolunteers[0]?.id ?? "");

  // Keep local volunteer selection clean when volunteers change without synchronous setState warnings.
  useEffect(() => {
    if (state.phase !== "steal_window" && selectedVolunteerId) {
      const timer = setTimeout(() => setSelectedVolunteerId(""), 0);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [selectedVolunteerId, state.phase]);

  const isPaused = state.status === "paused";
  const turn = state.currentTurn;
  const hasActiveTimer =
    state.phase === "turn_active" ||
    state.phase === "steal_window" ||
    state.phase === "steal_active";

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
              <Play />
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
            <CardTitle className="pt-1 text-3xl">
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
              <Volume2 />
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
              >
                <Volume2 />
                Replay ({turn.pronunciationCount})
              </Button>

              {state.phase === "turn_ready" ? (
                <Button
                  variant="default"
                  disabled={isSubmitting || isPaused}
                  onClick={() =>
                    void submitAction({ action: "start_turn_timer" })
                  }
                >
                  <Timer />
                  Start Timer ({state.settings.turn_timer}s)
                </Button>
              ) : (
                <Button
                  variant="secondary"
                  disabled={isSubmitting || isPaused}
                  onClick={() => void submitAction({ action: "skip_word" })}
                >
                  <FastForward />
                  Skip Word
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
              >
                <Lightbulb />
                {turn.hintsUsed >= 1 ? "Hint 1 Shown" : "Hint 1 (75%)"}
              </Button>

              <Button
                variant="outline"
                disabled={isSubmitting || isPaused || turn.hintsUsed !== 1}
                onClick={() =>
                  void submitAction({ action: "reveal_hint", hintNumber: 2 })
                }
              >
                <Lightbulb />
                {turn.hintsUsed >= 2 ? "Hint 2 Shown" : "Hint 2 (50%)"}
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
                className="h-14 text-lg font-extrabold"
              >
                <Check />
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
                className="h-14 text-lg font-extrabold"
              >
                <X />
                Incorrect
              </Button>
            </div>

            {state.phase === "turn_ready" ? (
              <div className="grid grid-cols-2 gap-2.5">
                <Button
                  variant="outline"
                  disabled={isSubmitting || isPaused}
                  onClick={() => void submitAction({ action: "skip_word" })}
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
                >
                  <RotateCcw />
                  Undo
                </Button>
              </div>
            ) : null}
          </CardContent>
        </Card>
      ) : null}

      {/* Turn Judged -> Explicit Reveal Word Gate */}
      {turn && state.phase === "turn_judged" ? (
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
              <Eye />
              Reveal Word on TV
            </Button>

            <Button
              variant="outline"
              disabled={isSubmitting || isPaused || !state.canUndo}
              onClick={() => void submitAction({ action: "undo_last_action" })}
              className="w-full"
            >
              <RotateCcw />
              Undo Last Judgment
            </Button>
          </CardContent>
        </Card>
      ) : null}

      {/* Steal Window */}
      {state.phase === "steal_window" ? (
        <Card className="border-2 border-tb-orange bg-white">
          <CardHeader className="pb-3">
            <Badge variant="orange" className="w-fit">
              <Zap className="size-3.5" />
              Steal Opportunity (50% Base Points)
            </Badge>
            <CardTitle className="pt-1 text-xl">Select a Volunteer</CardTitle>
            <CardDescription>
              Pick any active player (excluding{" "}
              {state.currentPlayer?.displayName}) to attempt the same hidden
              word.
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
              <Timer />
              Start Steal Timer ({state.settings.steal_timer}s)
            </Button>

            <div className="grid grid-cols-2 gap-2.5">
              <Button
                variant="outline"
                disabled={isSubmitting || isPaused}
                onClick={() => void submitAction({ action: "skip_steal" })}
              >
                <SkipForward />
                No Steal
              </Button>
              <Button
                variant="outline"
                disabled={isSubmitting || isPaused || !state.canUndo}
                onClick={() =>
                  void submitAction({ action: "undo_last_action" })
                }
              >
                <RotateCcw />
                Undo Miss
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
            <CardTitle className="pt-1 text-2xl">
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
                className="h-14 text-lg font-extrabold"
              >
                <Check />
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
                className="h-14 text-lg font-extrabold"
              >
                <X />
                Steal Failed
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {/* Steal Judged -> Reveal Word Gate */}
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
            <CardDescription>
              Reveal the word on the TV before advancing to the next turn.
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
              <Eye />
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
              <ArrowRight />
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
              <Sparkles />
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
            <CardTitle className="pt-1 text-2xl text-white">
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
              <Zap />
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
              <Crown />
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
