# TipsyBee System Architecture

**Source of Truth:** [TIPSYBEE_PID.md](../TIPSYBEE_PID.md) (v1.1)

## High-Level Topology

TipsyBee strictly separates public display surfaces from private host administration while keeping **Neon PostgreSQL** (via Drizzle ORM) as the single authoritative source of game state:

```text
  Public TV Display (/room/[code])           Private Admin Phone (/admin/[code]/*)
  ├─ Polls GET /api/rooms/[code]/state       ├─ Authenticated via single-use QR -> HTTP-only cookie
  ├─ Passes state_version for 1s fast-path   ├─ Submits state-versioned mutations (/api/admin/[code]/actions)
  ├─ Pauses polling when tab hidden          └─ Displays full spelling, hints & host controls
  └─ Speaks pronunciationPayload via TTS
                     │                                        │
                     ▼                                        ▼
         Next.js App Router API & Server Components (Server Authority)
         ├─ lib/game-engine/   (PostgreSQL transactions + FOR UPDATE row locks)
         ├─ lib/scoring/       (Integer half-up points + audit score_events)
         ├─ lib/timer/         (Server timer_started_at / timer_ends_at)
         ├─ lib/imports/       (CSV/TSV parser + reusable word-pack CRUD)
         ├─ lib/security/      (HOST_PIN cookies + hashed single-use admin_sessions)
         └─ lib/db/            (Neon Serverless WebSocket Pool + Drizzle ORM)
```

## Security & Authentication Model

1. **Global Host Passcode (`HOST_PIN`):** `/setup`, `/history`, `/api/host/*`, and global Word Bank mutations (`/api/word-packs/*`) verify `HOST_PIN` timing-safely via `POST /api/host/auth` and issue an HMAC-signed HTTP-only cookie (`tipsybee_host_session`).
2. **Single-Use QR Pairing Flow:** Game creation issues a random single-use `pairingToken` stored only as a SHA-256 hash in `admin_sessions.pairing_token_hash`. When the phone opens `/admin/pair?token=...` and submits `POST /api/admin/pair/claim`, the server atomically clears `pairing_token_hash`, stores a new hashed `session_token_hash`, and sets a per-room HTTP-only admin cookie (`tipsybee_admin_[CODE]`). The setup laptop polls `/api/host/games/[code]/pairing-status` and redirects straight to `/room/[code]` once claimed.
3. **Public Isolation:** `/room/[code]` and `/api/rooms/[code]/state` never grant admin permissions, never accept mutations, and keep `spelling: null` until `turns.is_word_revealed === true`.
4. **Session Recovery:** Expired phone sessions prompt for `HOST_PIN` recovery via `POST /api/admin/[code]/recover` without losing game state.

## Synchronisation & Reliability (Phase 5)

1. **1s `state_version` Polling & Backoff:** Both `useRoomPolling` (`/room/[code]`) and `useAdminPolling` (`/admin/[code]`) poll every `1000ms` passing `state_version`, receive lightweight `{ unchanged: true }` responses when idle, pause automatically on `document.visibilityState === "hidden"`, resume immediately on `focus`/`visibilitychange`/`online`, and apply exponential retry backoff (`1s -> 2s -> 4s -> 8s -> 10s` via [lib/polling/backoff.ts](../lib/polling/backoff.ts)) without clearing rendered game state during transient blips.
2. **Server-Authoritative Timer Auto-Expiry:** [lib/game-engine/expiry.ts](../lib/game-engine/expiry.ts) (`resolveExpiredTimerIfNeeded`) executes inside a row-locked PostgreSQL transaction before `state_version` unchanged short-circuits and before admin action dispatch, cleanly auto-transitioning expired `turn_active`, `steal_window`, and `steal_active` timers even when all clients are disconnected (while never expiring `paused` games or leaking word spellings).
3. **Concurrency & Double-Tap Protection:** All mutations lock `games` `FOR UPDATE` and enforce `expectedStateVersion`. The Admin UI locks buttons while `isSubmitting` is active and automatically re-syncs if a `409 Conflict` is returned.
4. **Deployment-Ready Pairing URLs:** [lib/security/origin.ts](../lib/security/origin.ts) resolves QR pairing base URLs dynamically from request `origin` / `x-forwarded-host` / `x-forwarded-proto` headers, `NEXT_PUBLIC_APP_URL`, and `VERCEL_URL` without hardcoding `localhost`.

## Implemented Routes (Through Phase 4)

| Route | Access | Purpose |
| :--- | :--- | :--- |
| `/` | Public | Welcome page, scoring preview, design system showcase, and live health card |
| `/setup` | `HOST_PIN` cookie | Game setup, word pack manager, and single-use QR pairing screen |
| `/history` | `HOST_PIN` cookie | Completed & resumable game history with resume/end controls |
| `/room/[code]` | Public | 16:9 TV display covering all 12 game states |
| `/results/[gameId]` | Public | Final results podium and round-by-round breakdown |
| `/admin/pair` | Single-use QR token | Exchanges single-use QR pairing token for HTTP-only admin cookie |
| `/admin/[code]` | Admin room cookie | Private mobile Game Control |
| `/admin/[code]/leaderboard` | Admin room cookie | Full leaderboard & auditable manual score adjustments |
| `/admin/[code]/words` | Admin room cookie | Word Bank import/editing & mid-game word loading |
| `/admin/[code]/settings` | Admin room cookie | Live timers, speech rate/voice, player toggles/renames, pause/end |
| `/api/health` | Public | Server, `HOST_PIN`, and Neon connectivity check |
| `/api/rooms/[code]/state` | Public | Read-only public room polling endpoint with `state_version` fast-path |
| `/api/host/*` | `HOST_PIN` cookie | Host auth, game creation, pairing status, resume, and end game |
| `/api/word-packs/*` | Host or Admin cookie | Reusable word pack & word CRUD |
| `/api/admin/*` | Pairing token / Admin cookie | QR claim, recovery, admin state polling, and `state_version` action dispatch |
