import { HostPinGate } from "@/components/admin/host-pin-gate";
import { SetupWizard } from "@/components/admin/setup-wizard";
import { PublicShell } from "@/components/layout/public-shell";
import { listWordPacks } from "@/lib/imports/word-packs";
import { hasValidHostSession } from "@/lib/security/cookies";

export const dynamic = "force-dynamic";

export default async function SetupPage() {
  const authenticated = await hasValidHostSession();

  if (!authenticated) {
    return (
      <PublicShell headerBadge="Host Setup">
        <HostPinGate
          mode="host"
          title="Host Passcode Required"
          subtitle="Enter HOST PIN to create a TipsyBee game or manage reusable word packs."
        />
      </PublicShell>
    );
  }

  const packs = await listWordPacks();

  return (
    <PublicShell headerBadge="Host Setup">
      <div className="space-y-6">
        <div className="space-y-1">
          <h1 className="font-display text-3xl font-extrabold text-tb-navy sm:text-4xl">
            Host Setup &amp; Word Bank
          </h1>
          <p className="text-base text-muted-foreground">
            Configure players, rounds, and word packs, then pair your phone via
            a single-use QR code.
          </p>
        </div>

        <SetupWizard initialPacks={packs} />
      </div>
    </PublicShell>
  );
}
