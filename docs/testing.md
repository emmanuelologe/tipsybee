# TipsyBee Testing Guide

TipsyBee uses **Vitest** (`vitest.config.mts`) for unit, React DOM safety, API security, and live Neon PostgreSQL integration tests.

## Running Tests

| Command | Scope |
| :--- | :--- |
| `npm test` | Runs all 10 unit, component, API, and live Neon integration test files |
| `npm run test:watch` | Interactive Vitest watch mode |
| `npm run typecheck` | Strict TypeScript check (`tsc --noEmit`) |
| `npm run lint` | ESLint + Next.js + React 19 hooks verification |
| `npm run build` | Full production Next.js Turbopack build |
| `npm run db:check` | Standalone Neon PostgreSQL connection ping |

## Vitest Configuration Notes

- **Config:** [vitest.config.mts](../vitest.config.mts) aliases `@` to the repository root and maps `server-only` to [tests/mocks/server-only.ts](../tests/mocks/server-only.ts) so server modules can be tested directly outside the Next.js bundler while keeping production `server-only` guards intact.
- **Neon Execution:** `fileParallelism: false` and `testTimeout: 120000` ensure sequential execution of live Neon integration suites without WebSocket pool contention.
- **Automatic Cleanup:** Every Neon integration test tracks created `games`, `players`, and `word_packs` IDs and deletes them in `afterAll` before calling `closeDb()`.

## Automated Test Suites

| Test File | Coverage |
| :--- | :--- |
| `tests/scoring.test.ts` | Exact scoring matrix (`10/8/5/5`, `20/15/10/10`, `30/23/15/15`), `.5` round-up, flat 50% steals, competition ranking |
| `tests/timer.test.ts` | Server timer windows, remaining seconds, expiry detection, pause/resume preservation |
| `tests/imports-and-pool.test.ts` | CSV/TSV parsing, `snake_case` & `camelCase` header normalization, duplicate detection, pool size & `< 5` buffer validation, `Mixed` round difficulty |
| `tests/serializer.test.ts` | Public TV payload sanitizer (`spelling: null` until `isWordRevealed === true`, TTS `pronunciationPayload` isolation, no upcoming word leaks) |
| `tests/tv-display-reveal.test.tsx` | SSR DOM assertions across all 12 TV display states verifying `spelling` and `pronunciationPayload` never appear in HTML while hidden |
| `tests/pronunciation.test.ts` | Browser `SpeechSynthesis` autoplay unlock, rate clamping, voice selection/fallback, and unavailable-TTS handling |
| `tests/polling-and-origin.test.ts` | Exponential polling backoff (`1s -> 10s`), `needsTimerExpiryResolution` paused/active guards, Vercel/proxy `resolveAppBaseUrl` origin resolution |
| `tests/game-engine.integration.test.ts` | Live Neon integration: immutable `game_words` snapshots, pool blocks, single-use QR tokens, hidden-word reveal gate, same-word steals, pause/resume, `skipWord`, bounded `undoLastAction` (`undo_reversal` `score_events`), `togglePlayerActive`, tie-breakers |
| `tests/phase4-security-and-api.test.ts` | `HOST_PIN` cookie auth, single-use QR claim + replay rejection, unauthorized `401` admin API protection, `409` stale `state_version` rejection |
| `tests/phase5-sync-reliability.test.ts` | Concurrent double-tap `409` protection (`Promise.all`), disconnected timer auto-expiry (`turn_active`, `steal_window`, `steal_active`), pause/resume TV + Admin parity, full `turn -> miss -> steal -> reveal_word` sync cycle |

## Two-Device Manual Sync Checklist (TV + Phone)

1. Open `/setup`, sign in with `HOST_PIN`, create a room, and scan the single-use QR code from your phone.
2. Confirm the laptop automatically transitions from the QR screen to `/room/[code]` with no pairing token remaining.
3. Click **"Click to Enable Audio / Ready TV"** on `/room/[code]`.
4. Start Turn 1 on `/admin/[code]`; confirm TV pronounces the word while keeping `spelling` hidden, and verify refreshing `/room/[code]` mid-turn restores the exact phase, timer, hints, and non-blocking audio re-unlock button.
5. Toggle phone airplane mode or close/reopen the mobile browser tab: confirm `"Reconnecting..."` appears without clearing state and immediately re-syncs upon focus/reconnect.
6. Refresh `/admin/[code]` mid-game and confirm session recovery works cleanly (or prompts for `HOST_PIN` if cookies were cleared).
