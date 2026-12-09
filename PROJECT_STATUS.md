# TipsyBee Project Status

**Current Phase:** Phase 5 — Synchronisation and Reliability (Complete & Verified)  
**Source of Truth:** [TIPSYBEE_PID.md](./TIPSYBEE_PID.md) (v1.1)  
**Last Updated:** 2026-12-09

---

## Development Phase Tracker

| Phase | Name | Status | Notes |
| :--- | :--- | :--- | :--- |
| **Phase 1** | Foundation and Design System | **Complete (Verified)** | App scaffolded, design system & welcome page built, live Neon connectivity confirmed via `npm run db:check`. |
| **Phase 2** | Database and Game Engine | **Complete (Verified)** | All 11 Drizzle tables migrated to Neon, server-authoritative game engine & domain modules implemented. |
| **Phase 3** | Public TV Display | **Complete (Verified)** | Read-only room polling API, browser `SpeechSynthesis`, visibility-aware polling hook, 16:9 `/room/[code]` display, `/results/[gameId]`. |
| **Phase 4** | Private Admin Controller | **Complete (Verified)** | `HOST_PIN` gate, `/setup` + single-use QR pairing handoff, Admin/Host/Word-Bank API routes, mobile `/admin/[code]/*` controller, `/history`. |
| **Phase 5** | Synchronisation and Reliability | **Complete (Verified)** | Hardened 1s `state_version` polling with backoff & `online`/`offline` recovery, server-authoritative disconnected timer auto-expiry, concurrent `409` protection & auto-sync, Vercel-ready pairing origin resolver, and full sync test coverage. |
| **Phase 6** | Testing and Polish | Not Started | Ready to start next (end-to-end polish, starter pack verification, final v1.0 release checks). |

---

## Phase 5 Deliverables Checklist

- [x] **Server-Authoritative Timer Auto-Expiry (`lib/timer/index.ts`, `lib/game-engine/expiry.ts`, `lib/game-engine/queries.ts`, `app/api/admin/[code]/state/route.ts`, `app/api/admin/[code]/actions/route.ts`):** Added `needsTimerExpiryResolution` + row-locked transactional `resolveExpiredTimerIfNeeded` so expired `turn_active`, `steal_window`, and `steal_active` timers resolve cleanly on the next poll or action even when all clients are disconnected (preserving `isWordRevealed = false` and never expiring paused games).
- [x] **Polling Backoff & Network Recovery (`lib/polling/backoff.ts`, `hooks/use-room-polling.ts`, `hooks/use-admin-polling.ts`):** Aligned both TV and Admin hooks to `1000ms` base polling with `state_version` fast-path, `visibilitychange` + `focus` pause/resume, `online`/`offline` listeners, exponential backoff (`1s -> 2s -> 4s -> 8s -> 10s`), and non-destructive `"Reconnecting..."` retention of prior rendered state.
- [x] **Concurrency & In-Flight Locking (`hooks/use-admin-polling.ts`, `components/admin/admin-context.tsx`):** Added `pendingAction` tracking, button locking during in-flight requests, `"Syncing action with server..."` indicator, and automatic state refresh when HTTP `409` (`STATE_VERSION_CONFLICT`) occurs.
- [x] **Reconnect, Refresh & Deployment-Ready Pairing (`components/tv-display/tv-display-client.tsx`, `lib/security/origin.ts`, `app/api/host/games/route.ts`):** Kept mid-game `"Click to Enable Audio"` re-unlock prompt non-blocking on TV refreshes, and extracted `resolveAppBaseUrl` / `resolveRequestBaseUrl` supporting `origin`, `x-forwarded-host`/`x-forwarded-proto`, `NEXT_PUBLIC_APP_URL`, and `VERCEL_URL` without hardcoding `localhost`.
- [x] **Phase 5 Tests & Documentation:** Added `tests/polling-and-origin.test.ts` and `tests/phase5-sync-reliability.test.ts`; created `docs/testing.md`; updated `docs/architecture.md` and `PROJECT_STATUS.md`.

---

## Phase 5 Verification Results

| Check | Command | Result |
| :--- | :--- | :--- |
| Supabase Absence | `Select-String -Path package.json -Pattern "supabase" -SimpleMatch` | **Passed** (0 matches) |
| TypeScript | `npm run typecheck` (`tsc --noEmit`) | **Passed** (exit 0) |
| ESLint | `npm run lint` (`eslint .`) | **Passed** (exit 0, 0 errors/warnings) |
| Production Build | `npm run build` (`next build`) | **Passed** (all Phase 1–5 pages and API routes compiled cleanly) |
| Automated Tests | `npm test` (`vitest run`) | **Passed** — **10 test files, 30 tests passed** (unit, TV DOM reveal, pronunciation, import parsing, Phase 4 security/API, Phase 5 sync/expiry/concurrency, and live Neon integration suites) |
