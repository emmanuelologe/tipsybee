"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  ExternalLink,
  History,
  LogOut,
  Plus,
  QrCode,
  Rocket,
  Smartphone,
  Trash2,
  Tv,
  Users,
} from "lucide-react";
import QRCode from "qrcode";

import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  WordBankManager,
  type WordPackSummaryItem,
} from "@/components/word-bank/word-bank-manager";
import type { DifficultyMode } from "@/lib/db/schema";
import { validateWordPoolSize } from "@/lib/imports/parser";
import {
  DEFAULT_TIPSY_MODE,
  toHalfUnit,
  type TipsyModeType,
} from "@/lib/tipsy";
import { cn } from "@/lib/utils";

interface SetupWizardProps {
  initialPacks: WordPackSummaryItem[];
}

interface PairingScreenState {
  gameId: string;
  roomCode: string;
  pairingToken: string;
  pairingUrl: string;
  pairingExpiresAt: string;
  qrDataUrl: string;
}

export function SetupWizard({ initialPacks }: SetupWizardProps) {
  const router = useRouter();

  const [activeTab, setActiveTab] = useState<"setup" | "words">("setup");
  const [packs, setPacks] = useState<WordPackSummaryItem[]>(initialPacks);
  const [selectedPackId, setSelectedPackId] = useState<string>(
    initialPacks[0]?.id ?? "",
  );

  const [players, setPlayers] = useState<string[]>(["Player 1", "Player 2"]);
  const [rounds, setRounds] = useState<number>(10);
  const [turnTimer, setTurnTimer] = useState<number>(45);
  const [stealTimer, setStealTimer] = useState<number>(20);
  const [difficultyMode, setDifficultyMode] =
    useState<DifficultyMode>("mixed");
  const [easyPts, setEasyPts] = useState<number>(10);
  const [mediumPts, setMediumPts] = useState<number>(20);
  const [hardPts, setHardPts] = useState<number>(30);
  const [tipsyMode, setTipsyMode] = useState<TipsyModeType>(
    DEFAULT_TIPSY_MODE.mode,
  );
  const [easyMissDrinks, setEasyMissDrinks] = useState<number>(
    DEFAULT_TIPSY_MODE.easyMiss,
  );
  const [mediumMissDrinks, setMediumMissDrinks] = useState<number>(
    DEFAULT_TIPSY_MODE.mediumMiss,
  );
  const [hardMissDrinks, setHardMissDrinks] = useState<number>(
    DEFAULT_TIPSY_MODE.hardMiss,
  );
  const [failedStealDrinks, setFailedStealDrinks] = useState<number>(
    DEFAULT_TIPSY_MODE.failedSteal,
  );
  const [stealAssignDrinks, setStealAssignDrinks] = useState<number>(
    DEFAULT_TIPSY_MODE.successfulStealAssign,
  );

  const [submitting, setSubmitting] = useState(false);
  const [claimingHere, setClaimingHere] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pairingInfo, setPairingInfo] = useState<PairingScreenState | null>(
    null,
  );

  const selectedPack = packs.find((p) => p.id === selectedPackId) ?? null;
  const cleanedPlayers = useMemo(
    () => players.map((p) => p.trim()).filter((p) => p.length > 0),
    [players],
  );

  const poolCheck = useMemo(() => {
    const available = selectedPack?.totalWords ?? 0;
    return validateWordPoolSize(available, cleanedPlayers.length, rounds);
  }, [cleanedPlayers.length, rounds, selectedPack]);

  // Poll pairing status while QR screen is displayed; redirect laptop to TV once phone claims.
  useEffect(() => {
    if (!pairingInfo) return;

    let active = true;
    const pollStatus = async () => {
      try {
        const res = await fetch(
          `/api/host/games/${encodeURIComponent(pairingInfo.roomCode)}/pairing-status`,
          { cache: "no-store" },
        );
        if (!active || !res.ok) return;
        const data = (await res.json()) as { claimed?: boolean };
        if (data.claimed && active) {
          router.replace(`/room/${pairingInfo.roomCode}`);
        }
      } catch {
        // Ignore transient network drops while polling.
      }
    };

    const intervalId = setInterval(() => {
      void pollStatus();
    }, 1500);

    return () => {
      active = false;
      clearInterval(intervalId);
    };
  }, [pairingInfo, router]);

  function movePlayer(index: number, direction: -1 | 1) {
    const nextIndex = index + direction;
    if (nextIndex < 0 || nextIndex >= players.length) return;
    setPlayers((prev) => {
      const copy = [...prev];
      const temp = copy[index];
      copy[index] = copy[nextIndex];
      copy[nextIndex] = temp;
      return copy;
    });
  }

  async function handleCreateGame(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting || !selectedPackId || !poolCheck.isValid) return;

    if (cleanedPlayers.length < 2) {
      setError("Please enter at least 2 player names.");
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const response = await fetch("/api/host/games", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          wordPackId: selectedPackId,
          playerNames: cleanedPlayers,
          settings: {
            rounds,
            turn_timer: turnTimer,
            steal_timer: stealTimer,
            difficulty_mode: difficultyMode,
            scoring_config: {
              easy: easyPts,
              medium: mediumPts,
              hard: hardPts,
            },
            tipsy_mode: {
              mode: tipsyMode,
              easyMiss: toHalfUnit(easyMissDrinks),
              mediumMiss: toHalfUnit(mediumMissDrinks),
              hardMiss: toHalfUnit(hardMissDrinks),
              failedSteal: toHalfUnit(failedStealDrinks),
              successfulStealAssign: toHalfUnit(stealAssignDrinks),
            },
          },
        }),
      });

      const data = (await response.json()) as {
        state?: { gameId: string; roomCode: string };
        pairingToken?: string;
        pairingUrl?: string;
        pairingExpiresAt?: string;
        error?: string;
      };

      if (!response.ok || !data.state || !data.pairingToken || !data.pairingUrl) {
        setError(data.error ?? "Failed to create game.");
        return;
      }

      const qrDataUrl = await QRCode.toDataURL(data.pairingUrl, {
        width: 260,
        margin: 2,
        color: {
          dark: "#172554",
          light: "#FFFFFF",
        },
      });

      setPairingInfo({
        gameId: data.state.gameId,
        roomCode: data.state.roomCode,
        pairingToken: data.pairingToken,
        pairingUrl: data.pairingUrl,
        pairingExpiresAt: data.pairingExpiresAt ?? "",
        qrDataUrl,
      });
    } catch {
      setError("Network error creating game. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleClaimOnThisDevice() {
    if (!pairingInfo || claimingHere) return;
    setClaimingHere(true);
    setError(null);

    try {
      const response = await fetch("/api/admin/pair/claim", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pairingToken: pairingInfo.pairingToken }),
      });

      const data = (await response.json()) as {
        roomCode?: string;
        error?: string;
      };
      if (!response.ok || !data.roomCode) {
        setError(data.error ?? "Unable to claim pairing token.");
        return;
      }

      router.push(`/admin/${data.roomCode}`);
    } finally {
      setClaimingHere(false);
    }
  }

  async function handleSignOut() {
    await fetch("/api/host/auth", { method: "DELETE" });
    router.refresh();
  }

  if (pairingInfo) {
    return (
      <div className="mx-auto max-w-2xl space-y-6">
        <Card className="border-2 border-tb-navy bg-tb-yellow">
          <CardHeader className="text-center">
            <Badge variant="default" className="mx-auto w-fit">
              <QrCode className="size-3.5" />
              Single-Use Admin Pairing
            </Badge>
            <CardTitle className="pt-2 text-3xl sm:text-4xl">
              Scan with Your Phone
            </CardTitle>
            <CardDescription className="text-base font-medium text-tb-navy/85">
              Room <strong>{pairingInfo.roomCode}</strong> is ready. Once your
              phone claims the QR code, this screen will automatically switch to
              the public TV lobby.
            </CardDescription>
          </CardHeader>

          <CardContent className="flex flex-col items-center space-y-6">
            <div className="rounded-3xl border-2 border-tb-navy bg-white p-4 shadow-md">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={pairingInfo.qrDataUrl}
                alt={`Private admin pairing QR code for room ${pairingInfo.roomCode}`}
                width={260}
                height={260}
                className="rounded-xl"
              />
            </div>

            <div className="flex items-center gap-2 rounded-full border border-tb-navy/20 bg-white px-4 py-2 text-sm font-bold text-tb-navy">
              <span className="size-2.5 animate-pulse rounded-full bg-tb-blue" />
              Waiting for admin phone to scan and claim...
            </div>

            {error ? (
              <div className="w-full rounded-xl border border-tb-coral bg-white p-3 text-sm font-semibold text-tb-coral">
                {error}
              </div>
            ) : null}

            <div className="flex flex-wrap justify-center gap-3">
              <Button
                variant="default"
                onClick={() => void handleClaimOnThisDevice()}
                disabled={claimingHere}
              >
                <Smartphone />
                {claimingHere
                  ? "Pairing..."
                  : "Open Admin Controller on This Device"}
              </Button>
              <Link
                href={`/room/${pairingInfo.roomCode}`}
                className={cn(
                  buttonVariants({ variant: "outline", size: "default" }),
                )}
              >
                <Tv />
                Open Public TV Display
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header Navigation Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          <Button
            variant={activeTab === "setup" ? "default" : "outline"}
            onClick={() => setActiveTab("setup")}
          >
            <Rocket />
            Game Setup
          </Button>
          <Button
            variant={activeTab === "words" ? "default" : "outline"}
            onClick={() => setActiveTab("words")}
          >
            Word Bank ({packs.length})
          </Button>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link
            href="/history"
            className={cn(
              buttonVariants({ variant: "outline", size: "default" }),
            )}
          >
            <History />
            History
          </Link>
          <Button variant="ghost" onClick={() => void handleSignOut()}>
            <LogOut />
            Lock Host
          </Button>
        </div>
      </div>

      {activeTab === "words" ? (
        <WordBankManager
          initialPacks={packs}
          onPacksChanged={(updated) => {
            setPacks(updated);
            if (
              updated.length > 0 &&
              !updated.some((p) => p.id === selectedPackId)
            ) {
              setSelectedPackId(updated[0].id);
            }
          }}
        />
      ) : (
        <form
          onSubmit={(e) => void handleCreateGame(e)}
          className="space-y-6"
        >
          {/* Players Roster */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-xl">
                <Users className="size-5 text-tb-blue" />
                Players &amp; Turn Order
              </CardTitle>
              <CardDescription>
                Add at least 2 players. Turn order locks once Round 1 begins.
              </CardDescription>
            </CardHeader>

            <CardContent className="space-y-3">
              {players.map((name, index) => (
                <div
                  key={index}
                  className="flex items-center gap-2 rounded-2xl border border-border bg-tb-cream/60 p-2.5"
                >
                  <Badge variant="yellow" className="shrink-0">
                    #{index + 1}
                  </Badge>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => {
                      const val = e.target.value;
                      setPlayers((prev) =>
                        prev.map((p, idx) => (idx === index ? val : p)),
                      );
                    }}
                    placeholder={`Player ${index + 1} name`}
                    className="h-11 min-w-0 flex-1 rounded-xl border border-border bg-white px-3 text-sm font-semibold text-tb-navy outline-none focus:border-tb-blue"
                    required
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={index === 0}
                    onClick={() => movePlayer(index, -1)}
                    aria-label="Move player up"
                    className="min-h-11"
                  >
                    <ArrowUp className="size-4" />
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={index === players.length - 1}
                    onClick={() => movePlayer(index, 1)}
                    aria-label="Move player down"
                    className="min-h-11"
                  >
                    <ArrowDown className="size-4" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={players.length <= 2}
                    onClick={() =>
                      setPlayers((prev) =>
                        prev.filter((_, idx) => idx !== index),
                      )
                    }
                    aria-label="Remove player"
                    className="min-h-11"
                  >
                    <Trash2 className="size-4 text-tb-coral" />
                  </Button>
                </div>
              ))}

              <Button
                type="button"
                variant="secondary"
                onClick={() =>
                  setPlayers((prev) => [...prev, `Player ${prev.length + 1}`])
                }
                disabled={players.length >= 20}
              >
                <Plus />
                Add Player
              </Button>
            </CardContent>
          </Card>

          {/* Word Pack Selection & Pool Validation */}
          <Card>
            <CardHeader>
              <CardTitle className="text-xl">Word Pack &amp; Pool Check</CardTitle>
              <CardDescription>
                Selected words are snapshotted into the game so future edits
                never alter live rounds.
              </CardDescription>
            </CardHeader>

            <CardContent className="space-y-4">
              {packs.length === 0 ? (
                <div className="space-y-3 rounded-2xl border-2 border-tb-yellow bg-tb-yellow/20 p-4">
                  <p className="text-sm font-semibold text-tb-navy">
                    No word packs found. Create and import a word pack first.
                  </p>
                  <Button
                    type="button"
                    variant="default"
                    onClick={() => setActiveTab("words")}
                  >
                    Open Word Bank
                    <ExternalLink />
                  </Button>
                </div>
              ) : (
                <>
                  <select
                    value={selectedPackId}
                    onChange={(e) => setSelectedPackId(e.target.value)}
                    className="h-12 w-full rounded-xl border-2 border-border bg-white px-4 text-sm font-bold text-tb-navy outline-none focus:border-tb-blue"
                  >
                    {packs.map((pack) => (
                      <option key={pack.id} value={pack.id}>
                        {pack.name} ({pack.totalWords} words — Easy{" "}
                        {pack.easyCount} / Med {pack.mediumCount} / Hard{" "}
                        {pack.hardCount})
                      </option>
                    ))}
                  </select>

                  <div
                    className={cn(
                      "flex items-start gap-3 rounded-2xl border-2 p-4 text-sm font-semibold text-tb-navy",
                      !poolCheck.isValid
                        ? "border-tb-coral bg-tb-coral/12"
                        : poolCheck.hasLowBufferWarning
                          ? "border-tb-orange bg-tb-yellow/25"
                          : "border-tb-mint bg-tb-mint/20",
                    )}
                  >
                    {!poolCheck.isValid || poolCheck.hasLowBufferWarning ? (
                      <AlertTriangle
                        className={cn(
                          "mt-0.5 size-5 shrink-0",
                          !poolCheck.isValid
                            ? "text-tb-coral"
                            : "text-tb-orange",
                        )}
                      />
                    ) : (
                      <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-tb-navy" />
                    )}
                    <span>{poolCheck.message}</span>
                  </div>
                </>
              )}
            </CardContent>
          </Card>

          {/* Rules, Timers & Scoring */}
          <Card>
            <CardHeader>
              <CardTitle className="text-xl">Game Rules &amp; Timers</CardTitle>
            </CardHeader>

            <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <label className="space-y-1.5 text-sm font-bold text-tb-navy">
                <span>Rounds (min 5)</span>
                <input
                  type="number"
                  min={5}
                  max={30}
                  value={rounds}
                  onChange={(e) => setRounds(Number(e.target.value) || 5)}
                  className="h-12 w-full rounded-xl border border-border bg-tb-cream/60 px-3.5 text-base font-bold text-tb-navy"
                />
              </label>

              <label className="space-y-1.5 text-sm font-bold text-tb-navy">
                <span>Turn Timer (sec)</span>
                <input
                  type="number"
                  min={5}
                  max={180}
                  value={turnTimer}
                  onChange={(e) => setTurnTimer(Number(e.target.value) || 45)}
                  className="h-12 w-full rounded-xl border border-border bg-tb-cream/60 px-3.5 text-base font-bold text-tb-navy"
                />
              </label>

              <label className="space-y-1.5 text-sm font-bold text-tb-navy">
                <span>Steal Attempt Timer (sec)</span>
                <input
                  type="number"
                  min={5}
                  max={120}
                  value={stealTimer}
                  onChange={(e) => setStealTimer(Number(e.target.value) || 20)}
                  className="h-12 w-full rounded-xl border border-border bg-tb-cream/60 px-3.5 text-base font-bold text-tb-navy"
                />
              </label>

              <div className="space-y-1.5 text-sm font-bold text-tb-navy">
                <span>Steal Window</span>
                <div className="flex h-12 items-center rounded-xl border border-border bg-tb-cream/40 px-3.5 text-xs font-semibold text-muted-foreground">
                  Manual Host-Triggered (Untimed Pulsing Alert)
                </div>
              </div>

              <label className="space-y-1.5 text-sm font-bold text-tb-navy">
                <span>Difficulty Mode</span>
                <select
                  value={difficultyMode}
                  onChange={(e) =>
                    setDifficultyMode(e.target.value as DifficultyMode)
                  }
                  className="h-12 w-full rounded-xl border border-border bg-tb-cream/60 px-3.5 text-sm font-bold text-tb-navy"
                >
                  <option value="mixed">Mixed (Round-Matched)</option>
                  <option value="easy">Easy Only</option>
                  <option value="medium">Medium Only</option>
                  <option value="hard">Hard Only</option>
                </select>
              </label>

              <div className="space-y-1.5 text-sm font-bold text-tb-navy">
                <span>Base Points (E / M / H)</span>
                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="number"
                    min={1}
                    max={1000}
                    value={easyPts}
                    onChange={(e) => setEasyPts(Number(e.target.value) || 10)}
                    aria-label="Easy base points"
                    className="h-12 rounded-xl border border-border bg-tb-cream/60 px-2.5 text-center font-bold text-tb-navy"
                  />
                  <input
                    type="number"
                    min={1}
                    max={1000}
                    value={mediumPts}
                    onChange={(e) =>
                      setMediumPts(Number(e.target.value) || 20)
                    }
                    aria-label="Medium base points"
                    className="h-12 rounded-xl border border-border bg-tb-cream/60 px-2.5 text-center font-bold text-tb-navy"
                  />
                  <input
                    type="number"
                    min={1}
                    max={1000}
                    value={hardPts}
                    onChange={(e) => setHardPts(Number(e.target.value) || 30)}
                    aria-label="Hard base points"
                    className="h-12 rounded-xl border border-border bg-tb-cream/60 px-2.5 text-center font-bold text-tb-navy"
                  />
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Tipsy Mode Drinking Penalties */}
          <Card>
            <CardHeader>
              <CardTitle className="text-xl">Tipsy Mode</CardTitle>
              <CardDescription>
                Assign automatic drink penalties on misses and let successful
                stealers dish out drinks (0.5 half-units supported).
              </CardDescription>
            </CardHeader>

            <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <label className="space-y-1.5 text-sm font-bold text-tb-navy">
                <span>Unit Mode</span>
                <select
                  value={tipsyMode}
                  onChange={(e) => setTipsyMode(e.target.value as TipsyModeType)}
                  className="h-12 w-full rounded-xl border border-border bg-tb-cream/60 px-3.5 text-sm font-bold text-tb-navy"
                >
                  <option value="shots">Shots (Half-Shot Ready)</option>
                  <option value="sips">Sips</option>
                  <option value="off">Off (Score Only)</option>
                </select>
              </label>

              <label className="space-y-1.5 text-sm font-bold text-tb-navy">
                <span>Easy Miss</span>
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
                  className="h-12 w-full rounded-xl border border-border bg-tb-cream/60 px-3.5 text-base font-bold text-tb-navy disabled:opacity-50"
                />
              </label>

              <label className="space-y-1.5 text-sm font-bold text-tb-navy">
                <span>Medium Miss</span>
                <input
                  type="number"
                  min={0}
                  max={10}
                  step={0.5}
                  disabled={tipsyMode === "off"}
                  value={mediumMissDrinks}
                  onChange={(e) =>
                    setMediumMissDrinks(toHalfUnit(Number(e.target.value) || 0))
                  }
                  className="h-12 w-full rounded-xl border border-border bg-tb-cream/60 px-3.5 text-base font-bold text-tb-navy disabled:opacity-50"
                />
              </label>

              <label className="space-y-1.5 text-sm font-bold text-tb-navy">
                <span>Hard Miss</span>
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
                  className="h-12 w-full rounded-xl border border-border bg-tb-cream/60 px-3.5 text-base font-bold text-tb-navy disabled:opacity-50"
                />
              </label>

              <label className="space-y-1.5 text-sm font-bold text-tb-navy">
                <span>Failed Steal</span>
                <input
                  type="number"
                  min={0}
                  max={10}
                  step={0.5}
                  disabled={tipsyMode === "off"}
                  value={failedStealDrinks}
                  onChange={(e) =>
                    setFailedStealDrinks(toHalfUnit(Number(e.target.value) || 0))
                  }
                  className="h-12 w-full rounded-xl border border-border bg-tb-cream/60 px-3.5 text-base font-bold text-tb-navy disabled:opacity-50"
                />
              </label>

              <label className="space-y-1.5 text-sm font-bold text-tb-navy">
                <span>Successful Steal Assign</span>
                <input
                  type="number"
                  min={0}
                  max={10}
                  step={0.5}
                  disabled={tipsyMode === "off"}
                  value={stealAssignDrinks}
                  onChange={(e) =>
                    setStealAssignDrinks(toHalfUnit(Number(e.target.value) || 0))
                  }
                  className="h-12 w-full rounded-xl border border-border bg-tb-cream/60 px-3.5 text-base font-bold text-tb-navy disabled:opacity-50"
                />
              </label>
            </CardContent>
          </Card>

          {error ? (
            <div className="flex items-start gap-2.5 rounded-2xl border-2 border-tb-coral bg-tb-coral/12 p-4 text-sm font-semibold text-tb-navy">
              <AlertTriangle className="mt-0.5 size-5 shrink-0 text-tb-coral" />
              <span>{error}</span>
            </div>
          ) : null}

          <Button
            type="submit"
            variant="accent"
            size="lg"
            disabled={
              submitting || !selectedPackId || !poolCheck.isValid || rounds < 5
            }
            className="w-full sm:w-auto"
          >
            <QrCode />
            {submitting
              ? "Creating Room..."
              : "Create Room & Generate Admin QR"}
          </Button>
        </form>
      )}
    </div>
  );
}
