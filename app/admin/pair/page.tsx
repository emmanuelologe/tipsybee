import { PairClaimClient } from "@/components/admin/pair-claim-client";
import { AdminShell } from "@/components/layout/admin-shell";

export const dynamic = "force-dynamic";

export default async function AdminPairPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string; code?: string }>;
}) {
  const { token, code } = await searchParams;

  return (
    <AdminShell title="Admin Pairing">
      <PairClaimClient
        token={token ?? null}
        roomCode={code ?? null}
      />
    </AdminShell>
  );
}
