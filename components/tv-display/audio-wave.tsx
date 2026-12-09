import { Volume2, VolumeX } from "lucide-react";

import { cn } from "@/lib/utils";

interface AudioWaveProps {
  isSpeaking: boolean;
  audioUnlocked: boolean;
  ttsAvailable: boolean;
  pronunciationCount?: number;
  className?: string;
}

const BAR_HEIGHTS = ["h-3", "h-6", "h-8", "h-5", "h-7", "h-4"] as const;

export function AudioWave({
  isSpeaking,
  audioUnlocked,
  ttsAvailable,
  pronunciationCount = 0,
  className,
}: AudioWaveProps) {
  const statusLabel = !ttsAvailable
    ? "Audio unavailable on this browser — host can read the word aloud"
    : !audioUnlocked
      ? "Click Enable Audio above to hear automatic pronunciation"
      : isSpeaking
        ? "Pronouncing word..."
        : pronunciationCount > 1
          ? `Word pronounced (${pronunciationCount}×)`
          : "Word pronounced";

  return (
    <div
      className={cn(
        "flex items-center justify-between gap-4 rounded-2xl border border-border bg-tb-cream/85 px-5 py-3.5",
        className,
      )}
    >
      <div className="flex items-center gap-3.5">
        <div
          className={cn(
            "flex size-11 shrink-0 items-center justify-center rounded-xl",
            !ttsAvailable
              ? "bg-tb-coral/15 text-tb-coral"
              : isSpeaking
                ? "bg-tb-blue text-white"
                : "bg-tb-blue/12 text-tb-blue",
          )}
        >
          {ttsAvailable ? (
            <Volume2 className="size-6" />
          ) : (
            <VolumeX className="size-6" />
          )}
        </div>

        <div className="space-y-0.5">
          <p className="font-display text-sm font-bold uppercase tracking-wider text-tb-navy/70">
            Pronunciation
          </p>
          <p className="text-base font-semibold text-tb-navy">{statusLabel}</p>
        </div>
      </div>

      <div
        className="flex h-9 items-center gap-1.5"
        aria-hidden="true"
      >
        {BAR_HEIGHTS.map((heightClass, index) => (
          <span
            key={index}
            className={cn(
              "w-1.5 rounded-full transition-all duration-200",
              heightClass,
              !ttsAvailable
                ? "bg-tb-coral/35"
                : isSpeaking
                  ? "animate-pulse bg-tb-blue"
                  : audioUnlocked
                    ? "bg-tb-yellow"
                    : "bg-border",
            )}
            style={
              isSpeaking
                ? { animationDelay: `${index * 90}ms` }
                : undefined
            }
          />
        ))}
      </div>
    </div>
  );
}
