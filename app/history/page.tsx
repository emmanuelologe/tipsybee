import {
  HistoryClient,
  type SerializedGameHistoryItem,
} from "@/components/admin/history-client";
import { HostPinGate } from "@/components/admin/host-pin-gate";
import { PublicShell } from "@/components/layout/public-shell";
import { listGameHistory } from "@/lib/game-engine";
import { hasValidHostSession } from "@/lib/security/cookies";

export const dynamic = "force-dynamic";

export default async function HistoryPage() {
  const authenticated = await hasValidHostSession();

  if (!authenticated) {
    return (
      <PublicShell headerBadge="Game History">
        <HostPinGate
          mode="host"
          title="Host Passcode Required"
          subtitle="Enter HOST_PIN to view previous games and resume paused sessions."
        />
      </PublicShell>
    );
  }

  const history = await listGameHistory();
  const serialized: SerializedGameHistoryItem[] = history.map((item) => ({
    gameId: item.gameId,
    roomCode: item.roomCode,
    status: item.status,
    currentRound: item.currentRound,
    totalRounds: item.totalRounds,
    playerCount: item.playerCount,
    winnerNames: item.winnerNames,
    totalWordsAttempted: item.totalWordsAttempted,
    createdAtIso: item.createdAt.toISOString(),
    completedAtIso: item.completedAt ? item.completedAt.toISOString() : null,
  }));

  return (
    <PublicShell headerBadge="Game History">
      <HistoryClient initialGames={serialized} />
    </PublicShell>
  );
}
