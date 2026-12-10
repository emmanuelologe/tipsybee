"use client";

import { useEffect, useState, type FormEvent } from "react";
import {
  CheckCircle2,
  FlagOff,
  Minus,
  Pause,
  Play,
  Plus,
  Repeat,
  Save,
  Sliders,
  Users,
  Volume2,
  Wine,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { getAvailableVoices } from "@/lib/pronunciation";
import { toHalfUnit, type TipsyModeType } from "@/lib/tipsy";
import { useAdminController } from "./admin-context";

export function AdminSettingsPanel() {
  const { state, isSubmitting, submitAction } = useAdminController();

  const [turnTimer, setTurnTimer] = useState<number>(
    state.settings.turn_timer,
  );
  const [stealTimer, setStealTimer] = useState<number>(
    state.settings.steal_timer,
  );
  const [tipsyMode, setTipsyMode] = useState<TipsyModeType>(
    state.tipsyMode.mode,
  );
  const [easyMissDrinks, setEasyMissDrinks] = useState<number>(
    state.tipsyMode.easyMiss,
  );
  const [mediumMissDrinks, setMediumMissDrinks] = useState<number>(
    state.tipsyMode.mediumMiss,
  );
  const [hardMissDrinks, setHardMissDrinks] = useState<number>(
    state.tipsyMode.hardMiss,
  );
  const [failedStealDrinks, setFailedStealDrinks] = useState<number>(
    state.tipsyMode.failedSteal,
  );
  const [stealAssignDrinks, setStealAssignDrinks] = useState<number>(
    state.tipsyMode.successfulStealAssign,
  );
  const [speechRate, setSpeechRate] = useState<number>(
    state.settings.speech_rate ?? 0.9,
  );
  const [targetRounds, setTargetRounds] = useState<number>(state.totalRounds);
  const [voiceUri, setVoiceUri] = useState<string>(
    state.settings.voice_uri ?? "",
  );
  const [voices, setVoices] = useState<
    Array<{ voiceURI: string; name: string; lang: string }>
  >([]);

  const [editingPlayerId, setEditingPlayerId] = useState<string | null>(null);
  const [nameDraft, setNameDraft] = useState<string>("");
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [savedBanner, setSavedBanner] = useState<string | null>(null);

  useEffect(() => {
    const syncVoices = () => {
      const list = getAvailableVoices().map((v) => ({
        voiceURI: v.voiceURI,
        name: v.name,
        lang: v.lang,
      }));
      setVoices(list);
    };

    const initialTimer = setTimeout(syncVoices, 0);
    if (
      typeof window !== "undefined" &&
      "speechSynthesis" in window &&
      typeof window.speechSynthesis.addEventListener === "function"
    ) {
      window.speechSynthesis.addEventListener("voiceschanged", syncVoices);
      return () => {
        clearTimeout(initialTimer);
        window.speechSynthesis.removeEventListener(
          "voiceschanged",
          syncVoices,
        );
      };
    }

    return () => clearTimeout(initialTimer);
  }, []);

  async function handleSaveSettings(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSavedBanner(null);

    const res = await submitAction({
      action: "update_live_settings",
      patch: {
        turn_timer: turnTimer,
        steal_timer: stealTimer,
        speech_rate: speechRate,
        voice_uri: voiceUri.trim() ? voiceUri.trim() : null,
        tipsy_mode: {
          mode: tipsyMode,
          easyMiss: toHalfUnit(easyMissDrinks),
          mediumMiss: toHalfUnit(mediumMissDrinks),
          hardMiss: toHalfUnit(hardMissDrinks),
          failedSteal: toHalfUnit(failedStealDrinks),
          successfulStealAssign: toHalfUnit(stealAssignDrinks),
        },
      },
    });

    if (res.ok) {
      setSavedBanner("Timers, speech, and Tipsy Mode settings updated.");
    }
  }

  async function handleSavePlayerRename(playerId: string) {
    if (!nameDraft.trim()) return;
    setSavedBanner(null);
    const res = await submitAction({
      action: "rename_player",
      gamePlayerId: playerId,
      displayName: nameDraft.trim(),
    });
    if (res.ok) {
      setEditingPlayerId(null);
      setNameDraft("");
      setSavedBanner("Player display name updated.");
    }
  }

  const isPaused = state.status === "paused";
  const isFinished =
    state.status === "completed" || state.status === "abandoned";
  const minAllowedRounds = Math.max(5, state.currentRound);
  const canAdjustRounds =
    !isFinished &&
    state.phase !== "tie_breaker" &&
    state.currentRound <= state.totalRounds;

  async function handleSaveRounds(nextRounds: number) {
    setSavedBanner(null);
    const res = await submitAction({
      action: "update_rounds",
      rounds: nextRounds,
    });
    if (res.ok && res.state) {
      setTargetRounds(res.state.totalRounds);
      setSavedBanner(`Total rounds updated to ${res.state.totalRounds}.`);
    }
  }

  return (
    <div className="space-y-4">
      {savedBanner ? (
        <div className="flex items-center gap-2 rounded-2xl border-2 border-tb-mint bg-tb-mint/20 p-3.5 text-sm font-bold text-tb-navy">
          <CheckCircle2 className="size-5 shrink-0" />
          <span>{savedBanner}</span>
        </div>
      ) : null}

      {/* Mid-Game Round Count Adjustment */}
      {canAdjustRounds ? (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-xl">
              <Repeat className="size-5 text-tb-orange" />
              Total Rounds
            </CardTitle>
            <CardDescription>
              Currently Round {state.currentRound} of {state.totalRounds}.
              Allowed range: {minAllowedRounds}–
              {Math.max(minAllowedRounds, state.maxSupportedRounds)} rounds
              (based on {state.remainingWordsCount} unused words).
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-3">
            <div className="flex items-center gap-2.5">
              <Button
                type="button"
                variant="outline"
                size="icon"
                disabled={isSubmitting || targetRounds <= minAllowedRounds}
                onClick={() =>
                  setTargetRounds((r) => Math.max(minAllowedRounds, r - 1))
                }
                aria-label="Decrease rounds"
              >
                <Minus />
              </Button>

              <input
                type="number"
                min={minAllowedRounds}
                max={30}
                value={targetRounds}
                onChange={(e) =>
                  setTargetRounds(Number(e.target.value) || minAllowedRounds)
                }
                aria-label="Total rounds"
                className="h-12 min-w-0 flex-1 rounded-xl border border-border bg-tb-cream/60 px-3 text-center text-lg font-extrabold text-tb-navy"
              />

              <Button
                type="button"
                variant="outline"
                size="icon"
                disabled={isSubmitting || targetRounds >= 30}
                onClick={() => setTargetRounds((r) => Math.min(30, r + 1))}
                aria-label="Increase rounds"
              >
                <Plus />
              </Button>
            </div>

            <Button
              type="button"
              variant="secondary"
              disabled={
                isSubmitting ||
                targetRounds === state.totalRounds ||
                targetRounds < minAllowedRounds
              }
              onClick={() => void handleSaveRounds(targetRounds)}
              className="w-full"
            >
              <Save />
              Apply Total Rounds ({targetRounds})
            </Button>
          </CardContent>
        </Card>
      ) : null}

      {/* Timers & Speech Settings */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-xl">
            <Sliders className="size-5 text-tb-blue" />
            Timers &amp; Pronunciation
          </CardTitle>
          <CardDescription>
            Adjust turn/steal durations and TV speech preferences live.
          </CardDescription>
        </CardHeader>

        <CardContent>
          <form onSubmit={(e) => void handleSaveSettings(e)} className="space-y-4">
            <div className="grid grid-cols-2 gap-2.5">
              <label className="space-y-1 text-xs font-bold text-tb-navy">
                <span>Turn Timer (s)</span>
                <input
                  type="number"
                  min={5}
                  max={180}
                  value={turnTimer}
                  onChange={(e) => setTurnTimer(Number(e.target.value) || 45)}
                  className="h-12 w-full rounded-xl border border-border bg-tb-cream/60 px-2.5 text-center text-base font-bold text-tb-navy"
                />
              </label>

              <label className="space-y-1 text-xs font-bold text-tb-navy">
                <span>Steal Timer (s)</span>
                <input
                  type="number"
                  min={5}
                  max={120}
                  value={stealTimer}
                  onChange={(e) => setStealTimer(Number(e.target.value) || 20)}
                  className="h-12 w-full rounded-xl border border-border bg-tb-cream/60 px-2.5 text-center text-base font-bold text-tb-navy"
                />
              </label>
            </div>

            <div className="space-y-3 rounded-2xl border border-border bg-tb-cream/55 p-3.5">
              <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-tb-navy">
                <Wine className="size-4 text-tb-coral" />
                Tipsy Mode
              </div>

              <label className="block space-y-1 text-xs font-bold text-tb-navy">
                <span>Unit Mode</span>
                <select
                  value={tipsyMode}
                  onChange={(e) => setTipsyMode(e.target.value as TipsyModeType)}
                  className="h-12 w-full rounded-xl border border-border bg-white px-3 text-sm font-bold text-tb-navy"
                >
                  <option value="shots">Shots</option>
                  <option value="sips">Sips</option>
                  <option value="off">Off</option>
                </select>
              </label>

              <div className="grid grid-cols-3 gap-2">
                <label className="space-y-1 text-[11px] font-bold text-tb-navy">
                  <span>Easy</span>
                  <input
                    type="number"
                    min={0}
                    max={10}
                    step={0.5}
                    disabled={tipsyMode === "off"}
                    value={easyMissDrinks}
                    onChange={(e) =>
                      setEasyMissDrinks(toHalfUnit(Number(e.target.value) || 0))
                    }
                    className="h-12 w-full rounded-xl border border-border bg-white px-2 text-center text-sm font-bold text-tb-navy disabled:opacity-50"
                  />
                </label>
                <label className="space-y-1 text-[11px] font-bold text-tb-navy">
                  <span>Medium</span>
                  <input
                    type="number"
                    min={0}
                    max={10}
                    step={0.5}
                    disabled={tipsyMode === "off"}
                    value={mediumMissDrinks}
                    onChange={(e) =>
                      setMediumMissDrinks(
                        toHalfUnit(Number(e.target.value) || 0),
                      )
                    }
                    className="h-12 w-full rounded-xl border border-border bg-white px-2 text-center text-sm font-bold text-tb-navy disabled:opacity-50"
                  />
                </label>
                <label className="space-y-1 text-[11px] font-bold text-tb-navy">
                  <span>Hard</span>
                  <input
                    type="number"
                    min={0}
                    max={10}
                    step={0.5}
                    disabled={tipsyMode === "off"}
                    value={hardMissDrinks}
                    onChange={(e) =>
                      setHardMissDrinks(toHalfUnit(Number(e.target.value) || 0))
                    }
                    className="h-12 w-full rounded-xl border border-border bg-white px-2 text-center text-sm font-bold text-tb-navy disabled:opacity-50"
                  />
                </label>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1 text-[11px] font-bold text-tb-navy">
                  <span>Failed Steal</span>
                  <input
                    type="number"
                    min={0}
                    max={10}
                    step={0.5}
                    disabled={tipsyMode === "off"}
                    value={failedStealDrinks}
                    onChange={(e) =>
                      setFailedStealDrinks(
                        toHalfUnit(Number(e.target.value) || 0),
                      )
                    }
                    className="h-12 w-full rounded-xl border border-border bg-white px-2 text-center text-sm font-bold text-tb-navy disabled:opacity-50"
                  />
                </label>
                <label className="space-y-1 text-[11px] font-bold text-tb-navy">
                  <span>Steal Assign</span>
                  <input
                    type="number"
                    min={0}
                    max={10}
                    step={0.5}
                    disabled={tipsyMode === "off"}
                    value={stealAssignDrinks}
                    onChange={(e) =>
                      setStealAssignDrinks(
                        toHalfUnit(Number(e.target.value) || 0),
                      )
                    }
                    className="h-12 w-full rounded-xl border border-border bg-white px-2 text-center text-sm font-bold text-tb-navy disabled:opacity-50"
                  />
                </label>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs font-bold text-tb-navy">
                <span className="flex items-center gap-1.5">
                  <Volume2 className="size-4 text-tb-blue" />
                  Speech Rate
                </span>
                <span>{speechRate.toFixed(2)}×</span>
              </div>
              <input
                type="range"
                min={0.5}
                max={1.5}
                step={0.05}
                value={speechRate}
                onChange={(e) => setSpeechRate(Number(e.target.value))}
                className="w-full accent-tb-blue"
              />
            </div>

            <label className="block space-y-1.5 text-xs font-bold text-tb-navy">
              <span>Preferred Speech Voice</span>
              <select
                value={voiceUri}
                onChange={(e) => setVoiceUri(e.target.value)}
                className="h-12 w-full rounded-xl border border-border bg-tb-cream/60 px-3 text-sm font-semibold text-tb-navy"
              >
                <option value="">Automatic Browser English Voice</option>
                {voices.map((v) => (
                  <option key={v.voiceURI} value={v.voiceURI}>
                    {v.name} ({v.lang})
                  </option>
                ))}
              </select>
            </label>

            <Button
              type="submit"
              variant="default"
              disabled={isSubmitting}
              className="w-full"
            >
              <Save />
              Save Settings
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* Mid-Game Player Management */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-xl">
            <Users className="size-5 text-tb-orange" />
            Players ({state.players.length})
          </CardTitle>
          <CardDescription>
            Turn order is locked, but you can rename players or mark a player
            inactive/skip mid-game.
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-2.5">
          {state.players
            .slice()
            .sort((a, b) => a.playingOrder - b.playingOrder)
            .map((player) => (
              <div
                key={player.id}
                className="space-y-2 rounded-2xl border border-border bg-tb-cream/60 p-3"
              >
                {editingPlayerId === player.id ? (
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={nameDraft}
                      onChange={(e) => setNameDraft(e.target.value)}
                      className="h-12 min-w-0 flex-1 rounded-xl border border-border bg-white px-3 text-sm font-bold text-tb-navy"
                    />
                    <Button
                      variant="success"
                      size="sm"
                      disabled={isSubmitting}
                      onClick={() => void handleSavePlayerRename(player.id)}
                      className="min-h-12"
                    >
                      Save
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setEditingPlayerId(null)}
                      className="min-h-12"
                    >
                      Cancel
                    </Button>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex min-w-0 flex-1 items-center gap-2">
                      <Badge variant="yellow" className="shrink-0">
                        #{player.playingOrder}
                      </Badge>
                      <span className="min-w-0 truncate font-display text-sm font-extrabold text-tb-navy">
                        {player.displayName}
                      </span>
                      <Badge
                        variant={player.isActive ? "mint" : "outline"}
                        className="shrink-0"
                      >
                        {player.isActive ? "Active" : "Inactive"}
                      </Badge>
                    </div>

                    <div className="flex gap-1.5">
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={isSubmitting}
                        onClick={() => {
                          setEditingPlayerId(player.id);
                          setNameDraft(player.displayName);
                        }}
                        className="min-h-12"
                      >
                        Rename
                      </Button>

                      <Button
                        variant={player.isActive ? "outline" : "secondary"}
                        size="sm"
                        disabled={isSubmitting}
                        onClick={() =>
                          void submitAction({
                            action: "toggle_player_active",
                            gamePlayerId: player.id,
                            isActive: !player.isActive,
                          })
                        }
                        className="min-h-12"
                      >
                        {player.isActive ? "Mark Inactive" : "Reactivate"}
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            ))}
        </CardContent>
      </Card>

      {/* Game Lifecycle Controls */}
      {!isFinished ? (
        <Card className="border-2 border-tb-coral/30">
          <CardHeader className="pb-3">
            <CardTitle className="text-lg">Game Lifecycle</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {state.status === "active" || state.status === "paused" ? (
              <Button
                variant={isPaused ? "success" : "secondary"}
                disabled={isSubmitting}
                onClick={() =>
                  void submitAction({
                    action: isPaused ? "resume_game" : "pause_game",
                  })
                }
                className="w-full"
              >
                {isPaused ? <Play /> : <Pause />}
                {isPaused ? "Resume Game" : "Pause Entire Game"}
              </Button>
            ) : null}

            {confirmEnd ? (
              <div className="grid grid-cols-2 gap-2.5">
                <Button
                  variant="destructive"
                  disabled={isSubmitting}
                  onClick={() =>
                    void submitAction({
                      action: "end_game_early",
                      finalStatus: "completed",
                    })
                  }
                >
                  Confirm End Game
                </Button>
                <Button
                  variant="outline"
                  onClick={() => setConfirmEnd(false)}
                >
                  Cancel
                </Button>
              </div>
            ) : (
              <Button
                variant="destructive"
                disabled={isSubmitting}
                onClick={() => setConfirmEnd(true)}
                className="w-full"
              >
                <FlagOff />
                End Game Early
              </Button>
            )}
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
