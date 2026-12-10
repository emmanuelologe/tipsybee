"use client";

import { createContext, useContext, type ReactNode } from "react";
import { AlertTriangle, Loader2, WifiOff, X } from "lucide-react";

import { AdminShell } from "@/components/layout/admin-shell";
import { Badge } from "@/components/ui/badge";
import {
  useAdminPolling,
  type AdminActionBody,
  type AdminConnectionStatus,
} from "@/hooks/use-admin-polling";
import type { AdminGameState } from "@/lib/game-engine/serializer";
import { AdminNav } from "./admin-nav";
import { HostPinGate } from "./host-pin-gate";
import { LiveOverviewBar } from "./live-overview-bar";

interface AdminControllerContextValue {
  state: AdminGameState;
  connectionStatus: AdminConnectionStatus;
  isSubmitting: boolean;
  pendingAction: AdminActionBody["action"] | null;
  errorMessage: string | null;
  clockOffsetMs: number;
  clearError: () => void;
  submitAction: (
    body: AdminActionBody,
  ) => Promise<{ ok: boolean; state?: AdminGameState; addedCount?: number }>;
  refreshNow: (forceFull?: boolean) => void;
}

const AdminControllerContext =
  createContext<AdminControllerContextValue | null>(null);

export function useAdminController(): AdminControllerContextValue {
  const ctx = useContext(AdminControllerContext);
  if (!ctx) {
    throw new Error(
      "useAdminController must be used inside AdminControllerProvider.",
    );
  }
  return ctx;
}

interface AdminControllerProviderProps {
  initialState: AdminGameState;
  initialServerNow: string;
  children: ReactNode;
}

export function AdminControllerProvider({
  initialState,
  initialServerNow,
  children,
}: AdminControllerProviderProps) {
  const polling = useAdminPolling({
    roomCode: initialState.roomCode,
    initialState,
    initialServerNow,
    intervalMs: 1000,
  });

  if (polling.sessionExpired) {
    return (
      <AdminShell title={`Room ${initialState.roomCode}`}>
        <HostPinGate
          mode="admin-recovery"
          roomCode={initialState.roomCode}
          title="Admin Session Expired"
          subtitle="Enter HOST_PIN to reconnect your admin phone to this live game."
        />
      </AdminShell>
    );
  }

  return (
    <AdminControllerContext.Provider
      value={{
        state: polling.state,
        connectionStatus: polling.connectionStatus,
        isSubmitting: polling.isSubmitting,
        pendingAction: polling.pendingAction,
        errorMessage: polling.errorMessage,
        clockOffsetMs: polling.clockOffsetMs,
        clearError: polling.clearError,
        submitAction: polling.submitAction,
        refreshNow: polling.refreshNow,
      }}
    >
      <AdminShell title={`Room ${polling.state.roomCode}`}>
        <div className="space-y-4 pb-8">
          {polling.connectionStatus === "reconnecting" ? (
            <div className="flex items-center gap-2 rounded-2xl border border-tb-coral bg-tb-coral/15 px-4 py-2.5 text-xs font-bold text-tb-navy">
              <WifiOff className="size-4 text-tb-coral" />
              Reconnecting — keeping your last synced game state...
            </div>
          ) : null}

          {polling.isSubmitting ? (
            <div className="flex items-center justify-between rounded-xl border border-tb-blue/30 bg-tb-blue/8 px-3.5 py-2 text-xs font-bold text-tb-blue">
              <span className="flex items-center gap-2">
                <Loader2 className="size-3.5 shrink-0 animate-spin" />
                Syncing action with server...
              </span>
              <span>v{polling.state.stateVersion}</span>
            </div>
          ) : null}

          <LiveOverviewBar state={polling.state} />

          <AdminNav roomCode={polling.state.roomCode} />

          {polling.errorMessage ? (
            <div className="flex items-start gap-2.5 rounded-2xl border-2 border-tb-coral bg-tb-coral/12 p-3.5 text-sm font-semibold text-tb-navy">
              <AlertTriangle className="mt-0.5 size-4 shrink-0 text-tb-coral" />
              <span className="flex-1">{polling.errorMessage}</span>
              <button
                type="button"
                onClick={polling.clearError}
                className="rounded-lg p-1 hover:bg-white/60"
                aria-label="Dismiss error"
              >
                <X className="size-4" />
              </button>
            </div>
          ) : null}

          {polling.state.status === "paused" ? (
            <div className="flex items-center justify-between gap-2 rounded-2xl border-2 border-tb-orange bg-tb-yellow px-4 py-2.5">
              <span className="text-sm font-extrabold text-tb-navy">
                Game Paused
              </span>
              <Badge variant="default">v{polling.state.stateVersion}</Badge>
            </div>
          ) : null}

          {children}
        </div>
      </AdminShell>
    </AdminControllerContext.Provider>
  );
}
