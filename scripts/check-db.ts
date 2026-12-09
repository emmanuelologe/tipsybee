import { config } from "dotenv";
import { neon } from "@neondatabase/serverless";

config({ path: ".env.local" });
config({ path: ".env" });

const PLACEHOLDER_TOKEN = "USER:PASSWORD@HOST";

async function main() {
  const databaseUrl = process.env.DATABASE_URL?.trim();

  if (!databaseUrl || databaseUrl.includes(PLACEHOLDER_TOKEN)) {
    console.log(
      "[db:check] DATABASE_URL is not configured yet. Copy .env.example to .env.local and add your Neon PostgreSQL connection string to verify live connectivity.",
    );
    process.exit(0);
  }

  const startedAt = Date.now();
  try {
    const sql = neon(databaseUrl);
    const rows = await sql`SELECT 1 AS ok, current_database() AS db_name`;
    const latencyMs = Date.now() - startedAt;
    const dbName = rows[0]?.db_name ?? "unknown";

    console.log(
      `[db:check] Connected to Neon PostgreSQL database "${dbName}" in ${latencyMs}ms.`,
    );
    process.exit(0);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unknown connection error";
    console.error(`[db:check] Neon PostgreSQL connection failed: ${message}`);
    process.exit(1);
  }
}

void main();
