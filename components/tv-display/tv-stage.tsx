import Link from "next/link";
import {
  AlertCircle,
  CheckCircle2,
  EyeOff,
  Flame,
  Lightbulb,
  PauseCircle,
  Sparkles,
  Tv,
  Users,
  Volume2,
  VolumeX,
  Wine,
  Zap,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { Difficulty } from "@/lib/db/schema";
import type {
  ActiveDrinkCallout,
  PublicGameState,
  PublicTurnState,
} from "@/lib/game-engine/serializer";
import { cn } from "@/lib/utils";
import { AudioWave } from "./audio-wave";
import { CountdownTimer } from "./countdown-timer";
import { ResultsPodium } from "./results-podium";

interface TvStageProps {
  state: PublicGameState;
  audioUnlocked: boolean;
  ttsAvailable: boolean;
  isSpeaking: boolean;
  clockOffsetMs?: number;
  onEnableAudio?: () => void;
}

const DIFFICULTY_BADGE: Record<
  Difficulty,
  { label: string; variant: "mint" | "yellow" | "coral" }
> = {
  easy: { label: "Easy • 10 pts", variant: "mint" },
  medium: { label: "Medium • 20 pts", variant: "yellow" },
  hard: { label: "Hard • 30 pts", variant: "coral" },
};

function RevealedHintsPanel({ turn }: { turn: PublicTurnState }) {
  if (turn.revealedHints.length === 0) {
    return null;
  }

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {turn.revealedHints.map((hint, idx) => (
        <div
          key={idx}
          className="rounded-2xl border-2 border-tb-lavender/40 bg-tb-lavender/10 p-4"
        >
          <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-tb-navy">
            <Lightbulb className="size-4 text-tb-orange" />
            Hint {idx + 1}
          </div>
          <p className="mt-1.5 text-lg font-semibold leading-snug text-tb-navy">
            {hint}
          </p>
        </div>
      ))}
    </div>
  );
}

function DrinkCalloutBanner({
  callout,
}: {
  callout: ActiveDrinkCallout | null;
}) {
  if (!callout) {
    return null;
  }

  const isPendingAssign = callout.kind === "steal_assign_pending";
  const isAssigned = callout.kind === "steal_assigned";

  return (
    <div
      className={cn(
        "flex flex-wrap items-center justify-center gap-3 rounded-2xl border-2 border-tb-navy px-6 py-4 text-center shadow-sm",
        isPendingAssign
          ? "bg-tb-yellow text-tb-navy"
          : isAssigned
            ? "bg-tb-orange text-white"
            : "bg-tb-navy text-white",
      )}
    >
      <Wine
        className={cn(
          "size-7 shrink-0",
          isPendingAssign ? "text-tb-coral" : "text-tb-yellow",
        )}
      />
      <span className="font-display text-2xl font-extrabold tracking-tight sm:text-3xl">
        {callout.headline}
      </span>
    </div>
  );
}

function HiddenWordBar() {
  return (
    <div
      className="mx-auto mt-5 flex justify-center"
      aria-label="Word hidden"
    >
      <span
        className="block h-3 w-[45%] min-w-[160px] max-w-[340px] rounded-full bg-tb-navy"
        aria-hidden="true"
      />
    </div>
  );
}

function DefinitionAndExampleSection({
  definition,
  exampleSentence,
}: {
  definition: string;
  exampleSentence: string | null;
}) {
  return (
    <div className="mt-6 space-y-3 border-t border-border/80 pt-5 text-left">
      <div>
        <p className="text-xs font-extrabold uppercase tracking-wider text-tb-blue">
          Definition
        </p>
        <p className="mt-1 font-display text-xl font-bold leading-snug text-tb-navy sm:text-2xl">
          {definition}
        </p>
      </div>

      {exampleSentence ? (
        <div className="border-t border-border/60 pt-3">
          <p className="text-xs font-extrabold uppercase tracking-wider text-muted-foreground">
            Example Sentence
          </p>
          <p className="mt-1 text-lg font-medium italic leading-snug text-tb-navy/90 sm:text-xl">
            &ldquo;{exampleSentence}&rdquo;
          </p>
        </div>
      ) : null}
    </div>
  );
}

function HiddenWordMetadataCard({
  turn,
  audioUnlocked,
  ttsAvailable,
  isSpeaking,
  subtitle,
}: {
  turn: PublicTurnState;
  audioUnlocked: boolean;
  ttsAvailable: boolean;
  isSpeaking: boolean;
  subtitle?: string;
}) {
  const diff = DIFFICULTY_BADGE[turn.difficulty];

  return (
    <Card className="border-2 border-tb-navy bg-white">
      <CardHeader className="pb-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <Badge variant={diff.variant} className="px-4 py-1.5 text-sm">
              {diff.label}
            </Badge>
            {turn.category ? (
              <Badge variant="lavender" className="px-4 py-1.5 text-sm">
                {turn.category}
              </Badge>
            ) : null}
          </div>

          <Badge variant="outline" className="px-3.5 py-1.5 text-xs">
            <EyeOff className="size-3.5" />
            Word Hidden
          </Badge>
        </div>
      </CardHeader>

      <CardContent className="space-y-5">
        <div className="rounded-2xl border border-border bg-tb-cream px-6 py-7 text-center">
          <p className="text-xs font-extrabold uppercase tracking-widest text-tb-blue">
            Current Word
          </p>
          <HiddenWordBar />
          <DefinitionAndExampleSection
            definition={turn.definition}
            exampleSentence={turn.exampleSentence}
          />
        </div>

        <RevealedHintsPanel turn={turn} />

        <div className="space-y-2.5 text-center">
          <AudioWave
            isSpeaking={isSpeaking}
            audioUnlocked={audioUnlocked}
            ttsAvailable={ttsAvailable}
            pronunciationCount={turn.pronunciationCount}
          />
          {subtitle ? (
            <p className="text-sm font-semibold text-muted-foreground">
              {subtitle}
            </p>
          ) : null}
        </div>
      </CardContent>
    </Card>
  );
}

export function TvStage({
  state,
  audioUnlocked,
  ttsAvailable,
  isSpeaking,
  clockOffsetMs = 0,
  onEnableAudio,
}: TvStageProps) {
  const isPaused = state.status === "paused";
  const roundLabel = state.tieBreaker.active
    ? "Tie-Breaker Round"
    : `Round ${state.currentRound} of ${state.totalRounds}`;

  const pauseBanner = isPaused ? (
    <div className="flex items-center justify-center gap-3 rounded-2xl border-2 border-tb-orange bg-tb-yellow px-5 py-3.5 text-tb-navy tb-card-shadow">
      <PauseCircle className="size-6 shrink-0 text-tb-orange" />
      <span className="font-display text-lg font-extrabold tracking-tight sm:text-xl">
        Game Paused — Waiting for host to resume
      </span>
    </div>
  ) : null;

  // 1. Welcome / Lobby
  if (state.phase === "lobby") {
    return (
      <div className="space-y-6">
        {pauseBanner}

        <Card className="overflow-hidden border-2 border-tb-navy bg-tb-yellow tb-card-shadow">
          <CardContent className="p-6 sm:p-10">
            <div className="grid items-center gap-8 lg:grid-cols-[1.15fr_0.85fr]">
              <div className="space-y-5">
                <div className="flex flex-wrap items-center gap-2.5">
                  <Badge variant="default">
                    <Tv className="size-3.5" />
                    TV Lobby
                  </Badge>
                  <Badge variant="outline">
                    {state.totalRounds} Rounds • {state.remainingWordsCount} Words Ready
                  </Badge>
                </div>

                <div>
                  <p className="text-sm font-extrabold uppercase tracking-widest text-tb-navy/75">
                    Room Code
                  </p>
                  <p className="font-display text-5xl font-extrabold tracking-widest text-tb-navy sm:text-7xl">
                    {state.roomCode}
                  </p>
                </div>

                <p className="max-w-xl text-lg font-medium leading-relaxed text-tb-navy/90">
                  Enable audio on this TV so words are spoken aloud automatically
                  when the host starts Round 1.
                </p>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  {!ttsAvailable ? (
                    <div className="flex items-center gap-3 rounded-2xl border-2 border-tb-coral bg-white px-5 py-3.5 text-tb-navy">
                      <VolumeX className="size-6 text-tb-coral" />
                      <span className="font-semibold">
                        Speech synthesis unavailable in this browser — host can
                        read words aloud.
                      </span>
                    </div>
                  ) : audioUnlocked ? (
                    <div className="inline-flex items-center gap-2.5 rounded-2xl border-2 border-tb-navy bg-tb-mint px-6 py-3.5 font-display text-lg font-extrabold text-tb-navy shadow-sm">
                      <CheckCircle2 className="size-6" />
                      TV Audio Ready
                    </div>
                  ) : (
                    <Button
                      variant="default"
                      size="lg"
                      onClick={onEnableAudio}
                      className="border-2 border-tb-navy shadow-md"
                    >
                      <Volume2 />
                      Click to Enable Audio / Ready TV
                    </Button>
                  )}
                </div>
              </div>

              {/* Joined Players */}
              <Card className="border-2 border-tb-navy bg-white">
                <CardHeader className="pb-3">
                  <CardTitle className="flex items-center gap-2.5 text-xl">
                    <Users className="size-5 text-tb-blue" />
                    Players ({state.lobbyPlayers.length})
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-1">
                    {state.lobbyPlayers.map((player) => (
                      <div
                        key={player.id}
                        className="flex items-center justify-between gap-2 rounded-xl border border-border bg-tb-cream/70 px-4 py-2.5"
                      >
                        <span className="min-w-0 truncate font-display text-base font-bold text-tb-navy">
                          {player.playingOrder}. {player.displayName}
                        </span>
                        <Badge variant="mint" className="shrink-0">
                          Ready
                        </Badge>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  // 2. Player Announcement
  if (state.phase === "player_announcement") {
    return (
      <div className="space-y-6">
        {pauseBanner}

        <Card className="border-2 border-tb-navy bg-tb-yellow p-8 text-center sm:p-14">
          <div className="mx-auto max-w-2xl space-y-5">
            <Badge variant="blue" className="px-4 py-1.5 text-sm">
              <Sparkles className="size-4" />
              {roundLabel} • Up Next
            </Badge>

            <h1 className="break-words font-display text-5xl font-extrabold tracking-tight text-tb-navy sm:text-7xl">
              {state.currentPlayer?.displayName ?? "Next Player"}
            </h1>

            <p className="text-xl font-semibold text-tb-navy/85 sm:text-2xl">
              Step up and get ready to spell aloud!
            </p>
          </div>
        </Card>
      </div>
    );
  }

  // 3, 4, 5. Turn Ready, Active Countdown, and Hint Revealed (NEVER render spelling)
  if (
    (state.phase === "turn_ready" || state.phase === "turn_active") &&
    state.currentTurn
  ) {
    const isTimerActive = state.phase === "turn_active";

    return (
      <div className="space-y-5">
        {pauseBanner}

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-tb-navy bg-tb-yellow px-6 py-4">
          <div className="flex min-w-0 items-center gap-3">
            <Badge variant="default" className="shrink-0">
              {roundLabel}
            </Badge>
            <span className="truncate font-display text-2xl font-extrabold text-tb-navy sm:text-3xl">
              {state.currentPlayer?.displayName ?? "Current Player"}
            </span>
          </div>
          <Badge variant={isTimerActive ? "orange" : "blue"} className="shrink-0 text-sm">
            {isTimerActive ? "Timer Running" : "Listen & Get Ready"}
          </Badge>
        </div>

        {isTimerActive ? (
          <CountdownTimer
            startedAt={state.timer.startedAt}
            endsAt={state.timer.endsAt}
            remainingSeconds={state.timer.remainingSeconds}
            isPaused={isPaused}
            isExpired={state.timer.isExpired}
            clockOffsetMs={clockOffsetMs}
            label="Turn Timer"
          />
        ) : null}

        <HiddenWordMetadataCard
          turn={state.currentTurn}
          audioUnlocked={audioUnlocked}
          ttsAvailable={ttsAvailable}
          isSpeaking={isSpeaking}
          subtitle={
            isTimerActive
              ? "Spell the word clearly out loud before time runs out!"
              : "Timer will start when the host is ready."
          }
        />
      </div>
    );
  }

  // 6. Turn Judged (Spelling STILL hidden until Reveal Word!)
  if (state.phase === "turn_judged" && state.currentTurn) {
    const isCorrect = state.currentTurn.answerResult === "correct";
    const isTimeout = state.currentTurn.answerResult === "timeout";

    return (
      <div className="space-y-5">
        {pauseBanner}

        <Card
          className={cn(
            "border-2 border-tb-navy p-8 text-center sm:p-10",
            isCorrect ? "bg-tb-mint" : "bg-tb-coral text-white",
          )}
        >
          <div className="mx-auto max-w-2xl space-y-4">
            <div className="mx-auto flex size-16 items-center justify-center rounded-2xl border-2 border-tb-navy bg-white text-tb-navy">
              {isCorrect ? (
                <CheckCircle2 className="size-9 text-tb-mint" />
              ) : (
                <AlertCircle className="size-9 text-tb-coral" />
              )}
            </div>

            <h1 className="font-display text-4xl font-extrabold sm:text-6xl">
              {isCorrect ? "Correct!" : isTimeout ? "Time's Up!" : "Incorrect"}
            </h1>

            <p className="break-words text-xl font-bold sm:text-2xl">
              {state.currentPlayer?.displayName}{" "}
              {isCorrect
                ? `earned +${state.currentTurn.pointsAwarded} points!`
                : "missed this word."}
            </p>

            {state.activeDrinkCallout?.kind === "turn_miss" ? (
              <DrinkCalloutBanner callout={state.activeDrinkCallout} />
            ) : null}

            <div className="inline-flex items-center gap-2 rounded-full border-2 border-tb-navy bg-white px-5 py-2 text-sm font-bold text-tb-navy">
              <EyeOff className="size-4" />
              Spelling stays hidden until host clicks Reveal
            </div>
          </div>
        </Card>

        <Card className="border-2 border-tb-navy/20 bg-white">
          <CardContent className="p-6">
            <div className="rounded-2xl border border-border bg-tb-cream px-6 py-7 text-center">
              <p className="text-xs font-extrabold uppercase tracking-widest text-tb-blue">
                Current Word
              </p>
              <HiddenWordBar />
              <DefinitionAndExampleSection
                definition={state.currentTurn.definition}
                exampleSentence={state.currentTurn.exampleSentence}
              />
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  // 7. Steal Opportunity (Untimed pulsing red/coral alert; spelling STILL hidden)
  if (state.phase === "steal_window" && state.currentTurn) {
    return (
      <div className="space-y-5">
        {pauseBanner}

        <Card className="tb-steal-pulse-card border-4 border-tb-navy bg-[#EF4444] p-6 text-white sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center gap-2.5">
                <Badge variant="yellow" className="px-4 py-1.5 text-sm">
                  <Zap className="size-4" />
                  STEAL OPEN! • Flat 50% Points
                </Badge>
                <Badge variant="outline" className="border-white bg-white/95 text-xs">
                  No Timer — Host-Paced
                </Badge>
              </div>
              <h1 className="font-display text-4xl font-extrabold tracking-tight sm:text-5xl">
                STEAL OPEN! Who wants it?
              </h1>
              <p className="text-base font-semibold text-white/95 sm:text-lg">
                Any active player except{" "}
                <span className="underline decoration-2 underline-offset-4">
                  {state.currentPlayer?.displayName}
                </span>{" "}
                can volunteer for the same word!
              </p>
            </div>
          </div>
        </Card>

        <HiddenWordMetadataCard
          turn={state.currentTurn}
          audioUnlocked={audioUnlocked}
          ttsAvailable={ttsAvailable}
          isSpeaking={isSpeaking}
          subtitle="Same word, definition, masked example, and prior hints remain visible."
        />
      </div>
    );
  }

  // 8. Steal Attempt (selected stealer + steal timer + prior hints; spelling STILL hidden)
  if (state.phase === "steal_active" && state.currentTurn) {
    return (
      <div className="space-y-5">
        {pauseBanner}

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-tb-navy bg-tb-blue px-6 py-4 text-white">
          <div className="flex min-w-0 items-center gap-3">
            <Badge variant="yellow" className="shrink-0">
              <Flame className="size-3.5" />
              Steal Attempt
            </Badge>
            <span className="truncate font-display text-2xl font-extrabold sm:text-3xl">
              {state.currentSteal?.volunteerPlayerName ?? "Stealer"}
            </span>
          </div>
          <Badge variant="orange" className="shrink-0">
            Flat 50% Points
          </Badge>
        </div>

        <CountdownTimer
          startedAt={state.timer.startedAt}
          endsAt={state.timer.endsAt}
          remainingSeconds={state.timer.remainingSeconds}
          isPaused={isPaused}
          isExpired={state.timer.isExpired}
          clockOffsetMs={clockOffsetMs}
          label="Steal Timer"
          accent="orange"
        />

        <HiddenWordMetadataCard
          turn={state.currentTurn}
          audioUnlocked={audioUnlocked}
          ttsAvailable={ttsAvailable}
          isSpeaking={isSpeaking}
          subtitle="Same word, any prior hints kept visible."
        />
      </div>
    );
  }

  // 8b. Steal Resolved (spelling STILL hidden until host clicks Reveal)
  if (state.phase === "steal_judged" && state.currentTurn) {
    const stealWon =
      state.currentSteal?.status === "completed" &&
      state.currentSteal.result === "correct";
    const noVolunteer =
      !state.currentSteal || state.currentSteal.status === "no_volunteer";

    return (
      <div className="space-y-5">
        {pauseBanner}

        <Card
          className={cn(
            "border-2 border-tb-navy p-8 text-center sm:p-10",
            stealWon
              ? "bg-tb-mint text-tb-navy"
              : noVolunteer
                ? "bg-tb-yellow text-tb-navy"
                : "bg-tb-coral text-white",
          )}
        >
          <div className="mx-auto max-w-2xl space-y-4">
            <h1 className="font-display text-4xl font-extrabold sm:text-6xl">
              {stealWon
                ? "Steal Successful!"
                : noVolunteer
                  ? "No Steal Attempted"
                  : "Steal Missed"}
            </h1>

            <p className="break-words text-xl font-bold sm:text-2xl">
              {stealWon
                ? `${state.currentSteal?.volunteerPlayerName} stole +${state.currentSteal?.pointsAwarded} points!`
                : noVolunteer
                  ? "Nobody volunteered during the steal window."
                  : `${state.currentSteal?.volunteerPlayerName ?? "Challenger"} did not get the steal.`}
            </p>

            {state.activeDrinkCallout ? (
              <DrinkCalloutBanner callout={state.activeDrinkCallout} />
            ) : null}

            <div className="inline-flex items-center gap-2 rounded-full border-2 border-tb-navy bg-white px-5 py-2 text-sm font-bold text-tb-navy">
              <EyeOff className="size-4" />
              Spelling stays hidden until host clicks Reveal
            </div>
          </div>
        </Card>

        <Card className="border-2 border-tb-navy/20 bg-white">
          <CardContent className="p-6">
            <div className="rounded-2xl border border-border bg-tb-cream px-6 py-7 text-center">
              <p className="text-xs font-extrabold uppercase tracking-widest text-tb-blue">
                Current Word
              </p>
              <HiddenWordBar />
              <DefinitionAndExampleSection
                definition={state.currentTurn.definition}
                exampleSentence={state.currentTurn.exampleSentence}
              />
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  // 9. Answer Reveal (ONLY when isWordRevealed === true)
  if (state.phase === "word_revealed" && state.currentTurn) {
    if (!state.currentTurn.isWordRevealed || !state.currentTurn.spelling) {
      return (
        <div className="space-y-5">
          {pauseBanner}
          <Card className="border-2 border-tb-navy bg-white p-10 text-center">
            <p className="font-display text-2xl font-bold text-tb-navy">
              Waiting for host to reveal the spelling...
            </p>
          </Card>
        </div>
      );
    }

    const diff = DIFFICULTY_BADGE[state.currentTurn.difficulty];

    return (
      <div className="space-y-5">
        {pauseBanner}

        <Card className="overflow-hidden border-2 border-tb-navy bg-white tb-card-shadow">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-tb-navy bg-tb-yellow px-6 py-4">
            <div className="flex items-center gap-2.5">
              <Badge variant="default">Answer Reveal</Badge>
              <Badge variant={diff.variant}>{diff.label}</Badge>
            </div>
            <span className="font-display text-base font-extrabold text-tb-navy">
              {roundLabel}
            </span>
          </div>

          <CardContent className="p-8 text-center sm:p-10">
            <div className="rounded-2xl border border-border bg-tb-cream/70 px-6 py-8 sm:px-10 sm:py-10">
              <p className="text-xs font-extrabold uppercase tracking-widest text-tb-blue">
                Correct Spelling
              </p>

              <h1 className="word-reveal-display mt-2 break-words">
                {state.currentTurn.spelling}
              </h1>

              <DefinitionAndExampleSection
                definition={state.currentTurn.definition}
                exampleSentence={state.currentTurn.exampleSentence}
              />
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  // 10. Round Results
  if (state.phase === "round_results") {
    const standings = state.fullLeaderboard ?? state.topThreeLeaderboard;

    return (
      <div className="space-y-6">
        {pauseBanner}

        <Card className="border-2 border-tb-navy bg-white tb-card-shadow">
          <CardHeader className="border-b-2 border-tb-navy bg-tb-yellow">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <Badge variant="blue">Round Complete</Badge>
                <CardTitle className="mt-2 text-3xl sm:text-4xl">
                  {roundLabel} Standings
                </CardTitle>
              </div>
              <Badge variant="outline" className="text-sm">
                {state.remainingWordsCount} words left in pool
              </Badge>
            </div>
          </CardHeader>

          <CardContent className="pt-6">
            <div className="grid gap-3">
              {standings.map((player) => (
                <div
                  key={player.id}
                  className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-border bg-tb-cream/65 px-5 py-4"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-4">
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
                      className="shrink-0 px-3.5 py-1.5 text-sm"
                    >
                      #{player.rank}
                    </Badge>
                    <div className="min-w-0">
                      <p className="truncate font-display text-xl font-extrabold text-tb-navy">
                        {player.displayName}
                      </p>
                      <p className="text-xs font-semibold text-muted-foreground">
                        {player.correctCount} correct • {player.stealsSucceeded}{" "}
                        steals • +{player.pointsByRound[state.currentRound] ?? 0}{" "}
                        pts this round
                      </p>
                    </div>
                  </div>

                  <span className="shrink-0 font-display text-3xl font-extrabold tabular-nums text-tb-blue">
                    {player.totalScore} pts
                  </span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  // 11. Tie-Breaker
  if (state.phase === "tie_breaker") {
    const standings = state.fullLeaderboard ?? state.topThreeLeaderboard;

    return (
      <div className="space-y-6">
        {pauseBanner}

        <Card className="border-2 border-tb-navy bg-tb-lavender p-8 text-center text-white sm:p-12">
          <div className="mx-auto max-w-2xl space-y-4">
            <Badge variant="yellow" className="px-4 py-1.5 text-sm">
              <Zap className="size-4" />
              1st Place Tie Detected
            </Badge>

            <h1 className="font-display text-4xl font-extrabold sm:text-6xl">
              Sudden-Death Tie-Breaker!
            </h1>

            <p className="text-xl font-bold">
              Tied Leaders:{" "}
              {state.tieBreaker.playerNames.length > 0
                ? state.tieBreaker.playerNames.join(" vs. ")
                : "Top Players"}
            </p>

            <p className="text-base font-medium text-white/90">
              Waiting for the host to start Sudden Death or declare a Shared
              Winner.
            </p>
          </div>
        </Card>

        <Card className="border-2 border-tb-navy/15 bg-white">
          <CardHeader>
            <CardTitle>Current Standings</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-2.5 sm:grid-cols-2">
            {standings.map((p) => (
              <div
                key={p.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-border bg-tb-cream/60 px-4 py-3"
              >
                <span className="min-w-0 truncate font-display font-bold text-tb-navy">
                  #{p.rank} {p.displayName}
                </span>
                <span className="shrink-0 font-display font-extrabold text-tb-blue">
                  {p.totalScore} pts
                </span>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    );
  }

  // 12. Final Results
  const finalStandings = state.fullLeaderboard ?? state.topThreeLeaderboard;
  return (
    <div className="space-y-6">
      <ResultsPodium
        leaderboard={finalStandings}
        totalRounds={state.totalRounds}
        tipsyMode={state.tipsyMode}
      />

      <div className="flex justify-center">
        <Link
          href={`/results/${state.gameId}`}
          className={cn(buttonVariants({ variant: "default", size: "lg" }))}
        >
          View Full Breakdown &amp; Round Scores
        </Link>
      </div>
    </div>
  );
}
