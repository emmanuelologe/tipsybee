import "server-only";

import { Pool, neonConfig } from "@neondatabase/serverless";
import { sql } from "drizzle-orm";
import { drizzle, type NeonDatabase } from "drizzle-orm/neon-serverless";
import ws from "ws";

import { getDatabaseUrl, isDatabaseConfigured } from "@/lib/env";
import * as schema from "./schema";

if (typeof globalThis.WebSocket === "undefined") {
  neonConfig.webSocketConstructor = ws;
}

export type Database = NeonDatabase<typeof schema>;
export type DbTransaction = Parameters<Parameters<Database["transaction"]>[0]>[0];
export type DbClient = Database | DbTransaction;

export interface DatabaseCheckResult {
  configured: boolean;
  connected: boolean;
  latencyMs?: number;
  message: string;
}

let cachedPool: Pool | null = null;
let cachedDb: Database | null = null;

/**
 * Lazily creates and returns the Neon WebSocket Pool.
 * Avoids throwing during build-time imports when DATABASE_URL is absent.
 */
export function getPool(): Pool {
  if (cachedPool) {
    return cachedPool;
  }

  const databaseUrl = getDatabaseUrl();
  if (!databaseUrl) {
    throw new Error(
      "DATABASE_URL is not configured. Copy .env.example to .env.local and set your Neon PostgreSQL connection string.",
    );
  }

  cachedPool = new Pool({
    connectionString: databaseUrl,
    max: 5,
    idleTimeoutMillis: 60_000,
    connectionTimeoutMillis: 20_000,
  });
  cachedPool.on("error", () => {
    // Allow pg/Neon Pool to drop & recreate dead idle connections without crashing Node.
  });
  cachedPool.on(
    "connect",
    (client: { on: (event: "error", cb: (err: Error) => void) => unknown }) => {
      client.on("error", () => {
        // Prevent unexpected WebSocket close on a checked-out/idle client from becoming an uncaught exception.
      });
    },
  );
  return cachedPool;
}

/**
 * Lazily creates and returns the Drizzle ORM client backed by Neon Serverless Pool.
 * Supports full PostgreSQL interactive ACID transactions.
 */
export function getDb(): Database {
  if (cachedDb) {
    return cachedDb;
  }

  const pool = getPool();
  cachedDb = drizzle(pool, { schema });
  return cachedDb;
}

/**
 * Closes the cached Neon Pool so standalone scripts/tests exit cleanly.
 */
export async function closeDb(): Promise<void> {
  if (cachedPool) {
    const pool = cachedPool;
    cachedPool = null;
    cachedDb = null;
    await pool.end();
  }
}

/**
 * Verifies Neon PostgreSQL connectivity without exposing credentials.
 */
export async function checkDatabaseConnection(): Promise<DatabaseCheckResult> {
  if (!isDatabaseConfigured()) {
    return {
      configured: false,
      connected: false,
      message:
        "DATABASE_URL is not set in .env.local yet. Copy .env.example to .env.local and add your Neon connection string.",
    };
  }

  const startedAt = Date.now();
  try {
    const db = getDb();
    await db.execute(sql`SELECT 1 AS ok`);
    const latencyMs = Date.now() - startedAt;

    return {
      configured: true,
      connected: true,
      latencyMs,
      message: "Connected to Neon PostgreSQL.",
    };
  } catch {
    return {
      configured: true,
      connected: false,
      message:
        "Unable to connect to Neon PostgreSQL. Verify DATABASE_URL and network access.",
    };
  }
}
