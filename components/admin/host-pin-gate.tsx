"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, KeyRound, LockOpen } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

interface HostPinGateProps {
  mode?: "host" | "admin-recovery";
  roomCode?: string;
  title?: string;
  subtitle?: string;
  onSuccess?: () => void;
}

export function HostPinGate({
  mode = "host",
  roomCode,
  title = "Host Passcode Required",
  subtitle = "Enter the server HOST_PIN to access host setup, word packs, and game history.",
  onSuccess,
}: HostPinGateProps) {
  const router = useRouter();
  const [pin, setPin] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!pin.trim() || submitting) return;

    setSubmitting(true);
    setError(null);

    try {
      const endpoint =
        mode === "admin-recovery" && roomCode
          ? `/api/admin/${encodeURIComponent(roomCode)}/recover`
          : "/api/host/auth";

      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pin }),
      });

      const data = (await response.json()) as { error?: string };
      if (!response.ok) {
        setError(data.error ?? "Invalid host passcode.");
        return;
      }

      setPin("");
      if (onSuccess) {
        onSuccess();
      } else {
        router.refresh();
      }
    } catch {
      setError("Network error verifying passcode. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Card className="mx-auto max-w-md border-2 border-tb-navy bg-white">
      <CardHeader className="space-y-2">
        <div className="flex size-12 items-center justify-center rounded-2xl bg-tb-yellow text-tb-navy">
          <KeyRound className="size-6" />
        </div>
        <CardTitle className="text-2xl">{title}</CardTitle>
        <CardDescription className="text-sm">{subtitle}</CardDescription>
      </CardHeader>

      <CardContent>
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div className="space-y-2">
            <label
              htmlFor="host-pin-input"
              className="block text-sm font-bold text-tb-navy"
            >
              HOST PIN Passcode
            </label>
            <input
              id="host-pin-input"
              type="password"
              autoComplete="current-password"
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              placeholder="Enter HOST PIN"
              className="h-12 w-full rounded-xl border-2 border-border bg-tb-cream/60 px-4 text-base font-semibold text-tb-navy outline-none focus:border-tb-blue"
              required
            />
          </div>

          {error ? (
            <div className="flex items-start gap-2.5 rounded-xl border border-tb-coral bg-tb-coral/12 p-3 text-sm font-semibold text-tb-navy">
              <AlertTriangle className="mt-0.5 size-4 shrink-0 text-tb-coral" />
              <span>{error}</span>
            </div>
          ) : null}

          <Button
            type="submit"
            variant="default"
            size="default"
            disabled={submitting || !pin.trim()}
            className="w-full"
          >
            <LockOpen />
            {submitting
              ? "Verifying..."
              : mode === "admin-recovery"
                ? "Recover Admin Session"
                : "Unlock Host Access"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
