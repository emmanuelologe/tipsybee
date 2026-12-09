"use client";

import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Database, KeyRound, RefreshCw, AlertTriangle } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

interface HealthResponse {
  status: "ok" | "unconfigured" | "degraded";
  database: {
    configured: boolean;
    connected: boolean;
    latencyMs?: number;
    message: string;
  };
  hostPinConfigured: boolean;
  timestamp: string;
}

async function loadHealthPayload(): Promise<HealthResponse> {
  const response = await fetch("/api/health", { cache: "no-store" });
  return (await response.json()) as HealthResponse;
}

export function SystemStatusCard() {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleRecheck = useCallback(() => {
    setLoading(true);
    setErrorMessage(null);
    loadHealthPayload()
      .then((data) => {
        setHealth(data);
      })
      .catch(() => {
        setErrorMessage("Could not reach /api/health endpoint.");
      })
      .finally(() => {
        setLoading(false);
      });
  }, []);

  useEffect(() => {
    let active = true;

    loadHealthPayload()
      .then((data) => {
        if (!active) return;
        setHealth(data);
        setErrorMessage(null);
      })
      .catch(() => {
        if (!active) return;
        setErrorMessage("Could not reach /api/health endpoint.");
      })
      .finally(() => {
        if (!active) return;
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const dbBadge = (() => {
    if (loading && !health) {
      return <Badge variant="outline">Checking...</Badge>;
    }
    if (!health) {
      return <Badge variant="coral">Unavailable</Badge>;
    }
    if (health.database.connected) {
      return (
        <Badge variant="mint">
          Connected
          {typeof health.database.latencyMs === "number"
            ? ` (${health.database.latencyMs}ms)`
            : ""}
        </Badge>
      );
    }
    if (!health.database.configured) {
      return <Badge variant="yellow">Awaiting DATABASE_URL</Badge>;
    }
    return <Badge variant="coral">Connection Error</Badge>;
  })();

  return (
    <Card className="border-2 border-tb-navy/10">
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-4 pb-4">
        <div className="space-y-1">
          <CardTitle className="flex items-center gap-2 text-lg">
            <Database className="size-5 text-tb-blue" />
            Foundation &amp; Neon Status
          </CardTitle>
          <CardDescription>
            Live server check via <code className="rounded bg-muted px-1.5 py-0.5 text-xs font-semibold text-tb-navy">GET /api/health</code>
          </CardDescription>
        </div>

        <Button
          variant="outline"
          size="sm"
          onClick={handleRecheck}
          disabled={loading}
          className="min-h-12 sm:min-h-10"
        >
          <RefreshCw className={loading ? "animate-spin" : undefined} />
          {loading ? "Checking..." : "Check Connection"}
        </Button>
      </CardHeader>

      <CardContent className="space-y-4">
        {errorMessage ? (
          <div className="flex items-start gap-2.5 rounded-xl border border-tb-coral/40 bg-tb-coral/10 p-3.5 text-sm text-tb-navy">
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-tb-coral" />
            <span>{errorMessage}</span>
          </div>
        ) : null}

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-tb-cream/70 p-3.5">
            <div className="flex items-center gap-2.5">
              <Database className="size-4 text-tb-blue" />
              <span className="text-sm font-semibold text-tb-navy">
                Neon PostgreSQL
              </span>
            </div>
            {dbBadge}
          </div>

          <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-tb-cream/70 p-3.5">
            <div className="flex items-center gap-2.5">
              <KeyRound className="size-4 text-tb-orange" />
              <span className="text-sm font-semibold text-tb-navy">
                HOST_PIN
              </span>
            </div>
            {loading && !health ? (
              <Badge variant="outline">Checking...</Badge>
            ) : health?.hostPinConfigured ? (
              <Badge variant="mint">Configured</Badge>
            ) : (
              <Badge variant="lavender">Not Set Yet</Badge>
            )}
          </div>
        </div>

        <div className="flex items-start gap-2.5 rounded-xl bg-muted/60 p-3.5 text-sm text-tb-navy">
          <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-tb-blue" />
          <p className="leading-relaxed">
            {health?.database.message ??
              "Checking server environment configuration..."}
          </p>
        </div>
      </CardContent>
    </Card>
  );
}
