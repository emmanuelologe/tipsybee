"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { CheckCircle2, Radio, Volume2, VolumeX, WifiOff } from "lucide-react";

import { TipsyBeeLogo } from "@/components/branding/tipsybee-logo";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useRoomPolling } from "@/hooks/use-room-polling";
import type { PublicGameState } from "@/lib/game-engine/serializer";
import {
  isAnyAudioPlaybackSupported,
  playPronunciation,
  stopSpeaking,
  unlockSpeechSynthesis,
} from "@/lib/pronunciation";
import { CompactLeaderboard } from "./compact-leaderboard";
import { TvStage } from "./tv-stage";
import { cn } from "@/lib/utils";

interface TvDisplayClientProps {
  initialState: PublicGameState;
  initialServerNow: string;
}

const emptySubscribe = () => () => {};

const ACTIVE_SIDEBAR_PHASES = new Set([
  "player_announcement",
  "turn_ready",
  "turn_active",
  "turn_judged",
  "steal_window",
  "steal_active",
  "steal_judged",
  "word_revealed",
]);

const SPEAKABLE_PHASES = new Set([
  "turn_ready",
  "turn_active",
  "steal_window",
  "steal_active",
]);

export function TvDisplayClient({
  initialState,
  initialServerNow,
}: TvDisplayClientProps) {
  const { state, connectionStatus, clockOffsetMs } = useRoomPolling({
    roomCode: initialState.roomCode,
    initialState,
    initialServerNow,
    intervalMs: 1000,
  });

  const ttsAvailable = useSyncExternalStore(
    emptySubscribe,
    () => isAnyAudioPlaybackSupported(),
    () => false,
  );

  const [audioUnlocked, setAudioUnlocked] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);

  const lastSpokenKeyRef = useRef<string | null>(null);

  const handleEnableAudio = useCallback(() => {
    const unlocked = unlockSpeechSynthesis();
    setAudioUnlocked(unlocked);

    if (
      unlocked &&
      state.currentTurn &&
      SPEAKABLE_PHASES.has(state.phase) &&
      state.currentTurn.pronunciationCount > 0
    ) {
      const key = `${state.currentTurn.id}:${state.currentTurn.pronunciationCount}`;
      lastSpokenKeyRef.current = key;
      void playPronunciation({
        turnId: state.currentTurn.id,
        ttsFallbackText: state.currentTurn.pronunciationPayload,
        rate: state.speechSettings.rate,
        voiceUri: state.speechSettings.voiceUri,
        onStart: () => setIsSpeaking(true),
        onEnd: () => setIsSpeaking(false),
        onError: () => setIsSpeaking(false),
      });
    }
  }, [state.currentTurn, state.phase, state.speechSettings]);

  useEffect(() => {
    if (!audioUnlocked || !ttsAvailable) {
      return;
    }

    if (
      !state.currentTurn ||
      !SPEAKABLE_PHASES.has(state.phase) ||
      state.status === "paused" ||
      state.currentTurn.pronunciationCount <= 0
    ) {
      return;
    }

    const key = `${state.currentTurn.id}:${state.currentTurn.pronunciationCount}`;
    if (lastSpokenKeyRef.current === key) {
      return;
    }

    lastSpokenKeyRef.current = key;
    void playPronunciation({
      turnId: state.currentTurn.id,
      ttsFallbackText: state.currentTurn.pronunciationPayload,
      rate: state.speechSettings.rate,
      voiceUri: state.speechSettings.voiceUri,
      onStart: () => setIsSpeaking(true),
      onEnd: () => setIsSpeaking(false),
      onError: () => setIsSpeaking(false),
    });
  }, [
    audioUnlocked,
    ttsAvailable,
    state.currentTurn,
    state.phase,
    state.status,
    state.speechSettings.rate,
    state.speechSettings.voiceUri,
  ]);

  useEffect(() => {
    return () => {
      stopSpeaking();
    };
  }, []);

  const showSidebarLeaderboard = ACTIVE_SIDEBAR_PHASES.has(state.phase);
  const isStealWindowOpen = state.phase === "steal_window";

  return (
    <div
      className={cn(
        "min-h-screen bg-tb-cream text-tb-navy transition-shadow duration-300",
        isStealWindowOpen ? "tb-steal-pulse-screen" : "",
      )}
    >
      <div
        className={cn(
          "h-2.5 w-full transition-colors duration-300",
          isStealWindowOpen ? "animate-pulse bg-[#EF4444]" : "bg-tb-yellow",
        )}
        aria-hidden="true"
      />

      <header className="border-b border-border bg-white/90 backdrop-blur-sm">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3.5 sm:px-6 lg:px-8">
          <div className="flex items-center gap-4">
            <Link
              href="/"
              aria-label="TipsyBee Home"
              className="inline-flex cursor-pointer items-center rounded-xl transition-opacity hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <TipsyBeeLogo size="sm" />
            </Link>
            <Badge variant="yellow" className="text-sm">
              Room {state.roomCode}
            </Badge>
            {state.currentRound > 0 ? (
              <Badge variant="blue" className="text-sm">
                {state.tieBreaker.active
                  ? "Tie-Breaker"
                  : `Round ${state.currentRound} / ${state.totalRounds}`}
              </Badge>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {!ttsAvailable ? (
              <Badge variant="coral">
                <VolumeX className="size-3.5" />
                Audio Unavailable
              </Badge>
            ) : audioUnlocked ? (
              <Badge variant="mint">
                <CheckCircle2 className="size-3.5" />
                Audio Ready
              </Badge>
            ) : (
              <Button
                variant="accent"
                size="sm"
                onClick={handleEnableAudio}
                className="min-h-10"
              >
                <Volume2 className="size-4" />
                {state.phase === "lobby"
                  ? "Enable Audio"
                  : "Click to Enable Audio"}
              </Button>
            )}

            {connectionStatus === "connected" ? (
              <Badge variant="outline">
                <Radio className="size-3.5 text-tb-mint" />
                Live
              </Badge>
            ) : (
              <Badge variant="coral">
                <WifiOff className="size-3.5" />
                {connectionStatus === "not_found"
                  ? "Room Unavailable"
                  : "Reconnecting..."}
              </Badge>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col justify-center px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
        {showSidebarLeaderboard ? (
          <div className="grid items-start gap-6 lg:grid-cols-[1fr_320px] xl:grid-cols-[1fr_360px]">
            <TvStage
              state={state}
              audioUnlocked={audioUnlocked}
              ttsAvailable={ttsAvailable}
              isSpeaking={isSpeaking}
              clockOffsetMs={clockOffsetMs}
              onEnableAudio={handleEnableAudio}
            />

            <CompactLeaderboard
              players={state.topThreeLeaderboard}
              currentPlayerId={state.currentPlayer?.id}
            />
          </div>
        ) : (
          <div className="mx-auto w-full max-w-6xl">
            <TvStage
              state={state}
              audioUnlocked={audioUnlocked}
              ttsAvailable={ttsAvailable}
              isSpeaking={isSpeaking}
              clockOffsetMs={clockOffsetMs}
              onEnableAudio={handleEnableAudio}
            />
          </div>
        )}
      </main>
    </div>
  );
}
