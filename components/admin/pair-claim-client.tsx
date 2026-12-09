"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, CheckCircle2, KeyRound, Loader2 } from "lucide-react";

import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { cn } from "@/lib/utils";

interface PairClaimClientProps {
  token: string | null;
  roomCode: string | null;
}

export function PairClaimClient({ token, roomCode }: PairClaimClientProps) {
  const router = useRouter();
  const [status, setStatus] = useState<"claiming" | "claimed" | "error">(
    token ? "claiming" : "error",
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(
    token ? null : "Missing single-use pairing token.",
  );

  useEffect(() => {
    if (!token) return;
    let active = true;

    fetch("/api/admin/pair/claim", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pairingToken: token }),
    })
      .then(async (response) => {
        const data = (await response.json()) as {
          roomCode?: string;
          error?: string;
        };
        if (!active) return;

        if (!response.ok || !data.roomCode) {
          setStatus("error");
          setErrorMessage(
            data.error ??
              "This pairing link is invalid, expired, or already claimed.",
          );
          return;
        }

        setStatus("claimed");
        router.replace(`/admin/${data.roomCode}`);
      })
      .catch(() => {
        if (!active) return;
        setStatus("error");
        setErrorMessage("Network error claiming admin pairing session.");
      });

    return () => {
      active = false;
    };
  }, [router, token]);

  return (
    <Card className="mx-auto max-w-md border-2 border-tb-navy bg-white text-center">
      <CardHeader className="items-center space-y-3">
        <div className="flex size-14 items-center justify-center rounded-2xl bg-tb-yellow text-tb-navy">
          {status === "claiming" ? (
            <Loader2 className="size-7 animate-spin text-tb-blue" />
          ) : status === "claimed" ? (
            <CheckCircle2 className="size-7 text-tb-mint" />
          ) : (
            <AlertTriangle className="size-7 text-tb-coral" />
          )}
        </div>

        <CardTitle className="text-2xl">
          {status === "claiming"
            ? "Pairing Admin Phone..."
            : status === "claimed"
              ? "Admin Controller Paired!"
              : "Pairing Link Unavailable"}
        </CardTitle>

        <CardDescription>
          {status === "claiming"
            ? "Exchanging single-use QR token for a secure admin session..."
            : status === "claimed"
              ? "Redirecting to your mobile admin controller..."
              : errorMessage}
        </CardDescription>
      </CardHeader>

      {status === "error" ? (
        <CardContent className="flex flex-col gap-3">
          {roomCode ? (
            <Link
              href={`/admin/${roomCode.toUpperCase()}`}
              className={cn(buttonVariants({ variant: "default", size: "lg" }))}
            >
              <KeyRound />
              Recover Room {roomCode.toUpperCase()} with HOST_PIN
            </Link>
          ) : null}
          <Link
            href="/setup"
            className={cn(buttonVariants({ variant: "outline", size: "lg" }))}
          >
            Go to Host Setup
          </Link>
        </CardContent>
      ) : null}
    </Card>
  );
}
