# TipsyBee Project Status

**Current Phase:** Phase 5 + Post-Testing Polish Fixes (Complete & Verified)  
**Source of Truth:** [TIPSYBEE_PID.md](./TIPSYBEE_PID.md) (v1.1)  
**Last Updated:** 2026-12-09

---

## Development Phase Tracker

| Phase | Name | Status | Notes |
| :--- | :--- | :--- | :--- |
| **Phase 1** | Foundation and Design System | **Complete (Verified)** | App scaffolded, design system & welcome page built, live Neon connectivity confirmed via `npm run db:check`. |
| **Phase 2** | Database and Game Engine | **Complete (Verified)** | All 11 Drizzle tables migrated to Neon, server-authoritative game engine & domain modules implemented. |
| **Phase 3** | Public TV Display | **Complete (Verified)** | Read-only room polling API, audio engine, visibility-aware polling hook, 16:9 `/room/[code]` display, `/results/[gameId]`. |
| **Phase 4** | Private Admin Controller | **Complete (Verified)** | `HOST_PIN` gate, `/setup` + single-use QR pairing handoff, Admin/Host/Word-Bank API routes, mobile `/admin/[code]/*` controller, `/history`. |
| **Phase 5** | Synchronisation and Reliability | **Complete (Verified)** | Hardened 1s `state_version` polling with backoff & `online`/`offline` recovery, server-authoritative disconnected timer auto-expiry, concurrent `409` protection, Vercel-ready pairing origin resolver. |
| **Post-Testing Polish** | TV Cleanup, Home Logo, Mid-Game Rounds, Audio Upgrade | **Complete (Verified)** | Removed definition/example sentence from TV (replaced hidden word with prominent long dash `—`), made top logo clickable to `/`, enforced 5-round minimum + mid-game `update_rounds` bounds, upgraded pronunciation to dictionary MP3 first with smart TTS fallback (`0.9` rate). |
| **Phase 6** | Testing and Polish | Not Started | Ready to start next. |

---

## Post-Testing Polish Deliverables Checklist

- [x] **TV Definition & Example Sentence Removed (`lib/game-engine/serializer.ts`, `components/tv-display/tv-stage.tsx`, `components/admin/game-control-panel.tsx`):** Removed `definition` and `exampleSentence` from `PublicTurnState` and TV rendering (both before and after Reveal), displaying a clean prominent long dash (`—`) while hidden and keeping definition/example sentence on the private Admin Controller for host read-aloud without counting as a hint.
- [x] **Clickable Top Logo (`components/layout/public-shell.tsx`, `components/layout/admin-shell.tsx`, `components/tv-display/tv-display-client.tsx`):** Wrapped `TipsyBeeLogo` in `<Link href="/">` with pointer cursor and subtle hover opacity across all public, TV, setup, history, results, and admin views without altering live Neon state.
- [x] **Minimum 5 Rounds & Mid-Game Round Adjustments (`lib/validation/schemas.ts`, `lib/game-engine/rounds.ts`, `lib/game-engine/engine.ts`, `app/api/admin/[code]/actions/route.ts`, `components/admin/setup-wizard.tsx`, `components/admin/admin-settings-panel.tsx`):** Enforced minimum 5 rounds at setup and added transactional `updateGameRounds` / `update_rounds` checking lower bound `Math.max(5, currentRound)` and unused `game_words` upper bound (`maxSupportedRounds`), syncing live across Admin and TV views.
- [x] **Dictionary Human Audio + Smart TTS Fallback (`lib/pronunciation/dictionary.ts`, `app/api/pronunciation/route.ts`, `lib/pronunciation/index.ts`, `components/tv-display/tv-display-client.tsx`):** Added cached `GET /api/pronunciation` querying `api.dictionaryapi.dev` using actual `spelling`, HTML5 MP3 playback with ~100ms Bluetooth lead-in buffer, and automatic fallback to smart-ranked `SpeechSynthesis` voices at default rate `0.9`.

---

## Latest Verification Results

| Check | Command | Result |
| :--- | :--- | :--- |
| TypeScript | `npm run typecheck` (`tsc --noEmit`) | **Passed** (exit 0) |
| ESLint | `npm run lint` (`eslint .`) | **Passed** (exit 0, 0 errors/warnings) |
| Production Build | `npm run build` (`next build`) | **Passed** (including `/api/pronunciation`) |
| Automated Tests | `npm test` (`vitest run`) | **Passed** — **11 test files, 34 tests passed** (unit, TV DOM reveal safety, dictionary + smart TTS pronunciation, polling/origin, security/API, Phase 5 sync/expiry, polish fixes, and live Neon integration suites) |
