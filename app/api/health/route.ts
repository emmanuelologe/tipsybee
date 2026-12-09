import { NextResponse } from "next/server";

import { checkDatabaseConnection } from "@/lib/db";
import { isHostPinConfigured } from "@/lib/env";

export const dynamic = "force-dynamic";

export async function GET() {
  const database = await checkDatabaseConnection();
  const hostPinConfigured = isHostPinConfigured();

  const status = !database.configured
    ? "unconfigured"
    : database.connected
      ? "ok"
      : "degraded";

  const httpStatus = status === "degraded" ? 503 : 200;

  return NextResponse.json(
    {
      status,
      database,
      hostPinConfigured,
      timestamp: new Date().toISOString(),
    },
    { status: httpStatus },
  );
}
