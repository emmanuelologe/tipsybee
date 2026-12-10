# TipsyBee Project Status

**Current Phase:** Gameplay Polish Update — **Complete (v1.1 Verified)**  
**Source of Truth:** [TIPSYBEE_PID.md](./TIPSYBEE_PID.md) (v1.1)  
**Last Updated:** 2026-12-10

---

## Development Phase Tracker

| Phase | Name | Status | Notes |
| :--- | :--- | :--- | :--- |
| **Phase 1** | Foundation and Design System | **Complete (Verified)** | App scaffolded, design system & welcome page built, live Neon connectivity confirmed via `npm run db:check`. |
| **Phase 2** | Database and Game Engine | **Complete (Verified)** | Initial Drizzle tables migrated to Neon, server-authoritative game engine & domain modules implemented. |
| **Phase 3** | Public TV Display | **Complete (Verified)** | Read-only room polling API, audio engine, visibility-aware polling hook, 16:9 `/room/[code]` display, `/results/[gameId]`. |
| **Phase 4** | Private Admin Controller | **Complete (Verified)** | `HOST_PIN` gate, `/setup` + single-use QR pairing handoff, Admin/Host/Word-Bank API routes, mobile `/admin/[code]/*` controller, `/history`. |
| **Phase 5** | Synchronisation and Reliability | **Complete (Verified)** | Hardened 1s `state_version` polling with backoff & `online`/`offline` recovery, server-authoritative disconnected timer auto-expiry, concurrent `409` protection, Vercel-ready pairing origin resolver. |
| **Post-Testing Polish** | TV Cleanup, Home Logo, Mid-Game Rounds, Audio Upgrade | **Complete (Verified)** | Made top logo clickable to `/`, enforced 5-round minimum + mid-game `update_rounds` bounds, upgraded pronunciation to dictionary MP3 first with smart TTS fallback (`0.9` rate). |
| **Phase 6** | Testing and Polish | **Complete (Verified)** | Expanded Vitest suite including full 10-round live Neon lifecycle run, `shared_winner` tie-breaker, `/api/pronunciation`, Word Bank `401` gating, TV & 375px mobile admin polish, and release docs. |
| **Gameplay Polish Update** | TV Definitions/Masked Examples, Tipsy Mode, Manual Steals | **Complete (Verified)** | Restored `definition` & server-masked `exampleSentence` on TV; added Tipsy Mode (`shots`/`sips`/`off`, `0.5` increments, `drink_events` migration, `assign_steal_drink`, undo rollbacks, `Most Tipsy` callout); replaced 10s steal countdown with untimed pulsing-red **STEAL OPEN!** workflow. |
| **UI Polish Pass** | Setup Grid & Unified TV Word Card | **Complete (Verified)** | Removed the `"Steal Window"` card from `/setup` Game Rules & Timers and balanced the grid (`sm:grid-cols-6`); consolidated the TV Word Card with a single fixed-width Deep Navy bar (`bg-tb-navy`), integrated Definition & Masked Example Sentence inside the same card container, and moved `"Timer will start when the host is ready."` below the pronunciation audio indicator. |
| **Landing & Branding Polish** | Party Copy, Tipsy Rules Card & App Icons | **Complete (Verified)** | Polished `app/page.tsx` and `PublicShell` with party-game copy, removed Phase 1 / Design System artifacts, added the Tipsy Mode Rules card beside Scoring Rules, and created `app/icon.svg` + `app/apple-icon.tsx` (`180x180`). |

---

## Gameplay Polish Deliverables Checklist

- [x] **TV Definition & Server-Masked Example Sentences (`lib/game-engine/masking.ts`, `lib/game-engine/serializer.ts`, `components/tv-display/tv-stage.tsx`):**
  - Restored `definition` and `exampleSentence` in `PublicTurnState` and TV rendering across active turn, miss, steal, and reveal states.
  - Strictly server-masked occurrences and common English inflections of `spelling` inside `exampleSentence` with `______` while `isWordRevealed === false`, unmasking only after explicit `revealWord`, while keeping a single fixed-width Deep Navy bar (`bg-tb-navy`) inside the unified Word Card container alongside Definition & Example Sentence (and `"Timer will start when the host is ready."` positioned below the pronunciation indicator).
- [x] **Tipsy Mode & Half-Unit Tracking (`lib/tipsy/index.ts`, `lib/db/schema.ts`, `drizzle/0001_ambiguous_inertia.sql`, `lib/game-engine/engine.ts`):**
  - Added PostgreSQL `numeric(6,1)` `game_players.drinks_assigned`, `steal_attempts.drink_assigned_to_player_id` / `drink_assignment_skipped`, and auditable `drink_events` (`turn_miss`, `steal_failed`, `steal_assigned`, `undo_reversal`) applied to Neon via `npm run db:migrate`.
  - Configurable `tipsy_mode` in `/setup` and `/admin/[code]/settings` (`shots`, `sips`, `off`; defaults `easyMiss: 2`, `mediumMiss: 1`, `hardMiss: 0.5`, `failedSteal: 1`, `successfulStealAssign: 1`), cleanly formatted (`½ Shot`, `1 Shot`, `1½ Shots`, `2 Shots`).
  - Automatic miss & failed steal callouts on TV/Admin, `assignStealDrink` / `assign_steal_drink` letting successful stealers assign a drink to any active player (or skip), `undoLastAction` drink rollbacks, Admin Leaderboard drink totals, and `"Most Tipsy"` podium/results highlight.
- [x] **Untimed Host-Paced Pulsing-Red Steal Window (`lib/timer/index.ts`, `lib/game-engine/expiry.ts`, `lib/game-engine/engine.ts`, `app/globals.css`, `components/tv-display/*`, `components/admin/game-control-panel.tsx`):**
  - Removed the 10-second volunteer auto-countdown; misses/timeouts hold cleanly in `turn_judged` with drink penalty callouts until the host taps **Open Steal** (`open_steal_window`) or **No Steal** (`skip_steal`).
  - Added `.tb-steal-pulse-card` and pulsing red TV alert (**STEAL OPEN!**) in `steal_window` with no timer, clearing cleanly when the host assigns a volunteer or clicks **No One Took It**.

---

## Latest Verification Results

| Check | Command | Result |
| :--- | :--- | :--- |
| Zero Supabase Check | `Select-String -Path package.json -Pattern "supabase" -SimpleMatch` | **Passed** (0 matches) |
| TypeScript | `npm run typecheck` (`tsc --noEmit`) | **Passed** (exit 0) |
| ESLint | `npm run lint` (`eslint .`) | **Passed** (exit 0, 0 errors/warnings) |
| Neon Schema Migration | `npm run db:migrate` | **Passed** (`0001_ambiguous_inertia.sql` applied cleanly) |
| Automated Tests | `npm test` (`vitest run`) | **Passed** — **14 test files, 45 tests passed** (including `tests/landing-page.test.tsx`, `tests/tipsy-and-steal-polish.test.tsx`, `tests/phase6-e2e-v1.test.tsx`, and all Neon integration & DOM suites) |
| Production Build | `npm run build` (`next build`) | **Passed** (exit 0) |

---

## Known Limitations

- **HTTP Polling Cadence (~1s):** Both `/room/[code]` and `/admin/[code]` synchronize via ~1-second visibility-aware HTTP polling with `state_version` fast-paths rather than persistent WebSockets (intentional v1 architecture for serverless Vercel + Neon compatibility).
- **Third-Party Dictionary Audio Availability:** Human-recorded MP3 lookup depends on the availability and coverage of `https://api.dictionaryapi.dev`. Words without an upstream MP3 automatically and silently fall back to browser `SpeechSynthesis`.
- **Browser & OS SpeechSynthesis Voice Differences:** When TTS fallback is used, available natural voices (e.g., Google US English, Natural, Samantha) vary by browser vendor and operating system.
- **Per-Browser TV Audio Unlock:** Due to browser autoplay restrictions, someone must click **"Click to Enable Audio / Ready TV"** once per TV browser session/reload before automatic remote pronunciation begins.
