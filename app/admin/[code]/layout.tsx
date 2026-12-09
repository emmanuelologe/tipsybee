import type { ReactNode } from "react";
import Link from "next/link";
import { AlertTriangle, ArrowLeft } from "lucide-react";

import { AdminControllerProvider } from "@/components/admin/admin-context";
import { HostPinGate } from "@/components/admin/host-pin-gate";
import { AdminShell } from "@/components/layout/admin-shell";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getAdminGameState } from "@/lib/game-engine";
import { verifyAdminRoomAccess } from "@/lib/security/cookies";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function AdminRoomLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;
  const access = await verifyAdminRoomAccess(code);

  if (!access.authorized) {
    if (access.gameNotFound) {
      return (
        <AdminShell title="Room Not Found">
          <Card className="border-2 border-tb-navy bg-white text-center">
            <CardHeader className="items-center space-y-2">
              <AlertTriangle className="size-8 text-tb-coral" />
              <CardTitle>Room Not Found</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <p className="text-sm text-muted-foreground">
                No TipsyBee room exists for code &ldquo;{code.toUpperCase()}
                &rdquo;.
              </p>
              <Link
                href="/setup"
                className={cn(
                  buttonVariants({ variant: "default", size: "default" }),
                )}
              >
                <ArrowLeft />
                Go to Host Setup
              </Link>
            </CardContent>
          </Card>
        </AdminShell>
      );
    }

    return (
      <AdminShell title={`Room ${access.roomCode ?? code.toUpperCase()}`}>
        <HostPinGate
          mode="admin-recovery"
          roomCode={access.roomCode ?? code.toUpperCase()}
          title="Admin Authentication Required"
          subtitle="Scan the game setup QR code or enter HOST_PIN to recover controller access for this room."
        />
      </AdminShell>
    );
  }

  const now = new Date();
  const initialState = await getAdminGameState(access.gameId, now);

  return (
    <AdminControllerProvider
      initialState={initialState}
      initialServerNow={now.toISOString()}
    >
      {children}
    </AdminControllerProvider>
  );
}
