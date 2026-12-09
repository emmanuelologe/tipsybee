"use client";

import { useEffect, useState } from "react";
import { PauseCircle, Timer } from "lucide-react";

import { cn } from "@/lib/utils";

interface CountdownTimerProps {
  startedAt: string | null;
  endsAt: string | null;
  remainingSeconds: number;
  isPaused: boolean;
  isExpired: boolean;
  clockOffsetMs?: number;
  label?: string;
  accent?: "blue" | "orange";
  className?: string;
}

export function CountdownTimer({
  startedAt,
  endsAt,
  remainingSeconds,
  isPaused,
  isExpired,
  clockOffsetMs = 0,
  label = "Time Remaining",
  accent = "blue",
  className,
}: CountdownTimerProps) {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    if (isPaused || !endsAt) {
      return;
    }

    const intervalId = setInterval(() => {
      setNowMs(Date.now());
    }, 100);

    return () => {
      clearInterval(intervalId);
    };
  }, [endsAt, isPaused]);

  const endMs = endsAt ? Date.parse(endsAt) : NaN;
  const startMs = startedAt ? Date.parse(startedAt) : NaN;

  let displaySeconds = Math.max(0, remainingSeconds);
  let progressPercent = 100;

  if (!isPaused && Number.isFinite(endMs)) {
    const serverAdjustedNow = nowMs + clockOffsetMs;
    const diffMs = Math.max(0, endMs - serverAdjustedNow);
    displaySeconds = Math.ceil(diffMs / 1000);

    if (Number.isFinite(startMs) && endMs > startMs) {
      progressPercent = Math.min(
        100,
        Math.max(0, (diffMs / (endMs - startMs)) * 100),
      );
    }
  } else if (isPaused && Number.isFinite(endMs) && Number.isFinite(startMs) && endMs > startMs) {
    const totalSeconds = (endMs - startMs) / 1000;
    progressPercent = Math.min(
      100,
      Math.max(0, (displaySeconds / totalSeconds) * 100),
    );
  } else if (displaySeconds <= 0) {
    progressPercent = 0;
  }

  const urgent = displaySeconds <= 5 || isExpired;
  const warning = !urgent && (displaySeconds <= 10 || accent === "orange");

  const barColorClass = urgent
    ? "bg-tb-coral"
    : warning
      ? "bg-tb-orange"
      : "bg-tb-blue";

  const textColorClass = urgent
    ? "text-tb-coral"
    : warning
      ? "text-tb-orange"
      : "text-tb-blue";

  return (
    <div
      className={cn(
        "rounded-2xl border-2 border-tb-navy/12 bg-white p-5 tb-card-shadow",
        className,
      )}
    >
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          {isPaused ? (
            <PauseCircle className="size-6 text-tb-orange" />
          ) : (
            <Timer className={cn("size-6", textColorClass)} />
          )}
          <span className="font-display text-base font-bold uppercase tracking-wider text-tb-navy/80">
            {isPaused ? `${label} (Paused)` : label}
          </span>
        </div>

        <span
          className={cn(
            "font-display text-5xl font-extrabold leading-none tabular-nums sm:text-6xl",
            textColorClass,
          )}
        >
          {displaySeconds}s
        </span>
      </div>

      <div
        className="mt-4 h-3.5 w-full overflow-hidden rounded-full bg-tb-cream"
        aria-hidden="true"
      >
        <div
          className={cn(
            "h-full rounded-full transition-[width] duration-150 ease-linear",
            barColorClass,
          )}
          style={{ width: `${progressPercent}%` }}
        />
      </div>
    </div>
  );
}
